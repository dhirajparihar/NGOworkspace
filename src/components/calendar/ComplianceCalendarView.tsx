'use client';

import React, { useEffect, useMemo, useState } from 'react';
import { AppLink as Link } from '@/components/ui/AppLink';
import { useRouter } from 'next/navigation';
import {
  CalendarDays,
  ChevronLeft,
  ChevronRight,
  Clock,
  ExternalLink,
  List,
  Pencil,
  Play,
  Plus,
  Sparkles,
  Trash2,
} from 'lucide-react';
import { Button } from '@/components/ui/Button';
import { DraftBanner } from '@/components/ui/DraftBanner';
import { Modal } from '@/components/ui/Modal';
import { PageHeader } from '@/components/ui/PageHeader';
import { useToast } from '@/components/ui/Toast';
import { useAutoSaveDraft } from '@/lib/use-auto-save-draft';
import { QuickAddClientModal } from '@/components/clients/QuickAddClientModal';
import { CreatedClientDTO } from '@/components/clients/ClientCreateForm';
import { cn, formatDate } from '@/lib/utils';
import { fetchJson } from '@/lib/fetch-json';
import {
  getDueUrgency,
  getIstTodayKey,
  toIstDateKey,
} from '@/lib/tasks/task-workspace-helpers';
import {
  NGO_COMPLIANCE_PRESETS,
  NgoCompliancePreset,
  addCalendarDaysIso,
  suggestSpawnDateFromAnnualDue,
} from '@/lib/calendar/compliance-presets';
import { RecurrenceCadence, TaskPriority, TaskStatus } from '@/models/constants';

export interface CalendarTaskDTO {
  id: string;
  code: string;
  clientId: string | null;
  clientName: string;
  serviceCategoryId: string | null;
  serviceName: string;
  ownerId: string | null;
  ownerName: string;
  status: TaskStatus;
  priority: TaskPriority;
  dueDate: string;
}

export interface RecurringRuleDTO {
  id: string;
  name: string;
  clientId: string | null;
  clientName: string;
  serviceCategoryId: string;
  serviceName: string;
  cadence: RecurrenceCadence;
  leadTimeDays: number;
  defaultOwnerId: string | null;
  defaultOwnerName: string;
  priority: TaskPriority;
  checklistTemplate: string[];
  nextSpawnAt: string;
  isActive: boolean;
}

interface ForecastRuleEventDTO {
  id: string;
  ruleId: string;
  name: string;
  clientId: string | null;
  clientName: string;
  serviceCategoryId: string;
  serviceName: string;
  cadence: RecurrenceCadence;
  dueDateKey: string;
  spawnDateKey: string;
}

function getTaskPillStyle(status: TaskStatus, isOverdue: boolean): string {
  if (isOverdue) return 'bg-error-container text-on-error-container';
  if (status === 'COMPLETED' || status === 'PENDING_APPROVAL') {
    return 'bg-success-container text-on-success-container';
  }
  if (status === 'RELEASED' || status === 'AWAITING_CLIENT') {
    return 'bg-warning-container text-on-warning-container';
  }
  if (status === 'AVAILABLE') {
    return 'bg-surface-container text-on-surface-variant';
  }
  return 'bg-info-container text-on-info-container';
}

function formatReadableStatus(status: TaskStatus): string {
  return status.replace(/_/g, ' ');
}

export function ComplianceCalendarView({
  tasks,
  initialRules,
  clients,
  services,
  teammates,
  currentUserId,
  isAdmin,
}: {
  tasks: CalendarTaskDTO[];
  initialRules: RecurringRuleDTO[];
  clients: Array<{ id: string; name: string }>;
  services: Array<{ id: string; name: string; defaultChecklistSteps: string[] }>;
  teammates: Array<{ id: string; name: string }>;
  currentUserId: string;
  isAdmin: boolean;
}) {
  const router = useRouter();
  const { showToast } = useToast();

  const [cursor, setCursor] = useState(() => {
    const now = new Date();
    return new Date(now.getFullYear(), now.getMonth(), 1);
  });
  const [viewMode, setViewMode] = useState<'month' | 'agenda'>('month');
  const [scope, setScope] = useState<'all' | 'mine' | 'pool'>('all');
  const [clientFilter, setClientFilter] = useState('');
  const [serviceFilter, setServiceFilter] = useState('');
  const [hideCompleted, setHideCompleted] = useState(false);
  const [showScheduledRules, setShowScheduledRules] = useState(true);

  const [selectedDayKey, setSelectedDayKey] = useState<string | null>(null);

  const [rules, setRules] = useState<RecurringRuleDTO[]>(initialRules);
  useEffect(() => {
    setRules(initialRules);
  }, [initialRules]);

  const [clientOptions, setClientOptions] = useState(clients);
  const [addClientOpen, setAddClientOpen] = useState(false);
  const [modalOpen, setModalOpen] = useState(false);
  const [editingRuleId, setEditingRuleId] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [pendingRuleId, setPendingRuleId] = useState<string | null>(null);

  const [form, setForm] = useState(() => ({
    name: '',
    clientId: '',
    serviceCategoryId: services[0]?.id || '',
    cadence: 'QUARTERLY' as RecurrenceCadence,
    leadTimeDays: 14,
    defaultOwnerId: '',
    priority: 'HIGH' as TaskPriority,
    nextSpawnAt: getIstTodayKey(),
    checklistText: '',
  }));

  const ruleDraftKey = editingRuleId
    ? `ngo_draft:compliance:edit:${editingRuleId}`
    : 'ngo_draft:compliance:create';

  const {
    restoredFromDraft: ruleDraftRestored,
    draftSavedAt: ruleDraftSavedAt,
    discardDraft: discardRuleDraft,
    clearSavedDraft: clearRuleDraft,
  } = useAutoSaveDraft({
    enabled: modalOpen,
    draftKey: ruleDraftKey,
    value: form,
    hasUnsavedInput: (val) =>
      editingRuleId !== null ||
      val.name.trim() !== '' ||
      val.clientId !== '' ||
      val.defaultOwnerId !== '' ||
      val.checklistText.trim() !== '',
    onRestore: (saved) => setForm(saved),
  });

  const [nowMs, setNowMs] = useState(() => Date.now());
  useEffect(() => {
    const updateNow = () => setNowMs(Date.now());
    const timer = window.setInterval(updateNow, 60_000);
    const onVisibility = () => {
      if (document.visibilityState === 'visible') updateNow();
    };
    document.addEventListener('visibilitychange', onVisibility);
    return () => {
      window.clearInterval(timer);
      document.removeEventListener('visibilitychange', onVisibility);
    };
  }, []);
  const todayKey = useMemo(() => getIstTodayKey(nowMs), [nowMs]);

  function openCreateModal() {
    setEditingRuleId(null);
    const firstSvc = services[0];
    setForm({
      name: '',
      clientId: '',
      serviceCategoryId: firstSvc?.id || '',
      cadence: 'QUARTERLY',
      leadTimeDays: 14,
      defaultOwnerId: '',
      priority: 'HIGH',
      nextSpawnAt: todayKey,
      checklistText: (firstSvc?.defaultChecklistSteps || []).join('\n'),
    });
    setModalOpen(true);
  }

  function openEditModal(rule: RecurringRuleDTO) {
    setEditingRuleId(rule.id);
    setForm({
      name: rule.name,
      clientId: rule.clientId || '',
      serviceCategoryId: rule.serviceCategoryId || services[0]?.id || '',
      cadence: rule.cadence,
      leadTimeDays: rule.leadTimeDays,
      defaultOwnerId: rule.defaultOwnerId || '',
      priority: rule.priority,
      nextSpawnAt: toIstDateKey(rule.nextSpawnAt),
      checklistText: (rule.checklistTemplate || []).join('\n'),
    });
    setModalOpen(true);
  }

  function applyPreset(preset: NgoCompliancePreset) {
    const matchedService = services.find((s) =>
      preset.serviceHints.some((hint) => s.name.toLowerCase().includes(hint))
    );
    const nextSpawnAt = preset.nextDueMonthDay
      ? suggestSpawnDateFromAnnualDue(
          preset.nextDueMonthDay.month,
          preset.nextDueMonthDay.day,
          preset.leadTimeDays,
          new Date(nowMs)
        )
      : todayKey;

    setForm((prev) => ({
      ...prev,
      name: preset.name,
      serviceCategoryId: matchedService?.id || prev.serviceCategoryId,
      cadence: preset.cadence,
      leadTimeDays: preset.leadTimeDays,
      priority: preset.priority,
      nextSpawnAt,
      checklistText: preset.checklistTemplate.join('\n'),
    }));
  }

  function fillChecklistFromService() {
    const svc = services.find((s) => s.id === form.serviceCategoryId);
    if (!svc || svc.defaultChecklistSteps.length === 0) {
      showToast('Selected service has no default checklist steps.', 'error');
      return;
    }
    setForm((prev) => ({
      ...prev,
      checklistText: svc.defaultChecklistSteps.join('\n'),
    }));
  }

  function handleClientCreated(created: CreatedClientDTO) {
    if (created.clientType === 'LEAD') {
      showToast(`${created.name} saved as Lead (only Clients appear in recurring rule selection).`);
      router.refresh();
      return;
    }
    setClientOptions((prev) => {
      if (prev.some((c) => c.id === created.id)) return prev;
      return [...prev, { id: created.id, name: created.name }].sort((a, b) =>
        a.name.localeCompare(b.name)
      );
    });
    setForm((prev) => ({ ...prev, clientId: created.id }));
    router.refresh();
  }

  const filteredTasks = useMemo(() => {
    return tasks.filter((t) => {
      if (scope === 'mine' && t.ownerId !== currentUserId) return false;
      if (scope === 'pool' && (t.ownerId || !['AVAILABLE', 'RELEASED'].includes(t.status))) {
        return false;
      }
      if (clientFilter && t.clientId !== clientFilter) return false;
      if (serviceFilter && t.serviceCategoryId !== serviceFilter) return false;
      if (hideCompleted && t.status === 'COMPLETED') return false;
      return true;
    });
  }, [tasks, scope, currentUserId, clientFilter, serviceFilter, hideCompleted]);

  const tasksByDay = useMemo(() => {
    const map = new Map<string, CalendarTaskDTO[]>();
    for (const t of filteredTasks) {
      const key = toIstDateKey(t.dueDate);
      const list = map.get(key) || [];
      list.push(t);
      map.set(key, list);
    }
    return map;
  }, [filteredTasks]);

  const forecastedByDay = useMemo(() => {
    const map = new Map<string, ForecastRuleEventDTO[]>();
    if (!showScheduledRules || scope === 'mine') return map;

    for (const r of rules) {
      if (!r.isActive) continue;
      if (scope === 'pool' && r.defaultOwnerId) continue;
      if (clientFilter && r.clientId && r.clientId !== clientFilter) continue;
      if (serviceFilter && r.serviceCategoryId !== serviceFilter) continue;

      const spawnDateKey = toIstDateKey(r.nextSpawnAt);
      const dueDateKey = addCalendarDaysIso(spawnDateKey, r.leadTimeDays);
      const list = map.get(dueDateKey) || [];
      list.push({
        id: `forecast-${r.id}`,
        ruleId: r.id,
        name: r.name,
        clientId: r.clientId,
        clientName: r.clientName,
        serviceCategoryId: r.serviceCategoryId,
        serviceName: r.serviceName,
        cadence: r.cadence,
        dueDateKey,
        spawnDateKey,
      });
      map.set(dueDateKey, list);
    }
    return map;
  }, [rules, showScheduledRules, scope, clientFilter, serviceFilter]);

  const dueRulesCount = useMemo(() => {
    return rules.filter((r) => r.isActive && toIstDateKey(r.nextSpawnAt) <= todayKey).length;
  }, [rules, todayKey]);

  const calendarDays = useMemo(() => {
    const year = cursor.getFullYear();
    const month = cursor.getMonth();
    const firstDow = new Date(year, month, 1).getDay();
    const daysInMonth = new Date(year, month + 1, 0).getDate();
    const cells: Array<{ date: Date; key: string; inMonth: boolean }> = [];

    const toLocalKey = (d: Date) =>
      `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;

    for (let i = firstDow - 1; i >= 0; i--) {
      const date = new Date(year, month, -i);
      cells.push({ date, key: toLocalKey(date), inMonth: false });
    }
    for (let d = 1; d <= daysInMonth; d++) {
      const date = new Date(year, month, d);
      cells.push({ date, key: toLocalKey(date), inMonth: true });
    }
    while (cells.length % 7 !== 0) {
      const nextIdx = cells.length - firstDow - daysInMonth + 1;
      const date = new Date(year, month + 1, nextIdx);
      cells.push({ date, key: toLocalKey(date), inMonth: false });
    }
    return cells;
  }, [cursor]);

  const monthPrefix = `${cursor.getFullYear()}-${String(cursor.getMonth() + 1).padStart(2, '0')}`;

  const agendaGroups = useMemo(() => {
    const dayKeys = new Set<string>();
    for (const k of tasksByDay.keys()) {
      if (k.startsWith(monthPrefix)) dayKeys.add(k);
    }
    for (const k of forecastedByDay.keys()) {
      if (k.startsWith(monthPrefix)) dayKeys.add(k);
    }
    return Array.from(dayKeys)
      .sort()
      .map((key) => ({
        key,
        tasks: tasksByDay.get(key) || [],
        forecasts: forecastedByDay.get(key) || [],
      }));
  }, [tasksByDay, forecastedByDay, monthPrefix]);

  const monthTaskCount = useMemo(() => {
    let count = 0;
    for (const [k, list] of tasksByDay.entries()) {
      if (k.startsWith(monthPrefix)) count += list.length;
    }
    return count;
  }, [tasksByDay, monthPrefix]);

  const monthLabel = new Intl.DateTimeFormat('en-US', {
    month: 'long',
    year: 'numeric',
  }).format(cursor);

  const selectedDayTasks = selectedDayKey ? tasksByDay.get(selectedDayKey) || [] : [];
  const selectedDayForecasts = selectedDayKey ? forecastedByDay.get(selectedDayKey) || [] : [];

  const computedPreviewDue = addCalendarDaysIso(form.nextSpawnAt || todayKey, form.leadTimeDays || 14);

  async function handleSaveRule(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    try {
      const checklistTemplate = form.checklistText
        .split('\n')
        .map((line) => line.trim())
        .filter(Boolean);

      const payload = {
        name: form.name,
        clientId: form.clientId || null,
        serviceCategoryId: form.serviceCategoryId,
        cadence: form.cadence,
        leadTimeDays: Number(form.leadTimeDays),
        defaultOwnerId: form.defaultOwnerId || null,
        priority: form.priority,
        checklistTemplate,
        nextSpawnAt: form.nextSpawnAt,
      };

      if (editingRuleId) {
        await fetchJson(
          `/api/recurring-rules/${editingRuleId}`,
          {
            method: 'PATCH',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(payload),
          },
          'Unable to update rule.'
        );
      } else {
        await fetchJson(
          '/api/recurring-rules',
          {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(payload),
          },
          'Unable to save rule.'
        );
      }

      const listData = await fetchJson<{ items?: RecurringRuleDTO[] }>(
        '/api/recurring-rules',
        undefined,
        'Unable to refresh rules.'
      );
      setRules(listData.items || []);
      clearRuleDraft();
      setModalOpen(false);
      setEditingRuleId(null);
      showToast(editingRuleId ? 'Recurring rule updated.' : 'Recurring compliance rule saved.');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Unable to save rule.', 'error');
    } finally {
      setBusy(false);
    }
  }

  async function toggleRule(rule: RecurringRuleDTO) {
    if (!isAdmin || pendingRuleId === rule.id) return;
    const next = !rule.isActive;
    setPendingRuleId(rule.id);
    try {
      await fetchJson(
        `/api/recurring-rules/${rule.id}`,
        {
          method: 'PATCH',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ isActive: next }),
        },
        'Unable to update rule.'
      );
      setRules((prev) => prev.map((r) => (r.id === rule.id ? { ...r, isActive: next } : r)));
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Unable to update rule.', 'error');
    } finally {
      setPendingRuleId(null);
    }
  }

  async function deleteRule(id: string) {
    if (pendingRuleId === id) return;
    setPendingRuleId(id);
    try {
      await fetchJson(`/api/recurring-rules/${id}`, { method: 'DELETE' }, 'Unable to delete rule.');
      setRules((prev) => prev.filter((r) => r.id !== id));
      showToast('Recurring rule deleted.');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Unable to delete rule.', 'error');
    } finally {
      setPendingRuleId(null);
    }
  }

  async function runDueRulesNow() {
    setBusy(true);
    try {
      const data = await fetchJson<{ spawnedCount: number }>(
        '/api/cron/recurring',
        { method: 'POST' },
        'Failed to run recurring rules.'
      );
      const rulesData = await fetchJson<{ items?: RecurringRuleDTO[] }>(
        '/api/recurring-rules',
        undefined,
        'Unable to refresh rules.'
      );
      if (Array.isArray(rulesData.items)) {
        setRules(rulesData.items);
      }
      showToast(`Spawned ${data.spawnedCount} due task(s).`);
      router.refresh();
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Failed to run recurring rules.', 'error');
    } finally {
      setBusy(false);
    }
  }

  return (
    <>
      <PageHeader
        title="Compliance Calendar"
        badge={
          <span className="inline-flex items-center px-2 py-0.5 rounded-full bg-surface-container text-on-surface-variant font-label text-label-sm tabular-nums">
            {monthTaskCount} deadline{monthTaskCount === 1 ? '' : 's'} this month
          </span>
        }
        actions={
          <>
            <div className="inline-flex items-center gap-1">
              <button
                type="button"
                aria-label="Previous month"
                onClick={() => setCursor(new Date(cursor.getFullYear(), cursor.getMonth() - 1, 1))}
                className="inline-flex items-center justify-center w-8 h-8 rounded border border-outline-variant bg-surface hover:bg-surface-container"
              >
                <ChevronLeft className="w-4 h-4" />
              </button>
              <button
                type="button"
                onClick={() => {
                  const now = new Date();
                  setCursor(new Date(now.getFullYear(), now.getMonth(), 1));
                }}
                className="px-2.5 h-8 rounded border border-outline-variant bg-surface hover:bg-surface-container font-label text-label-md text-on-surface"
              >
                Today
              </button>
              <span className="font-label text-label-lg text-on-surface px-gutter-sm tabular-nums min-w-[132px] text-center">
                {monthLabel}
              </span>
              <button
                type="button"
                aria-label="Next month"
                onClick={() => setCursor(new Date(cursor.getFullYear(), cursor.getMonth() + 1, 1))}
                className="inline-flex items-center justify-center w-8 h-8 rounded border border-outline-variant bg-surface hover:bg-surface-container"
              >
                <ChevronRight className="w-4 h-4" />
              </button>
            </div>

            <div className="inline-flex rounded border border-outline-variant bg-surface p-0.5">
              <button
                type="button"
                onClick={() => setViewMode('month')}
                className={cn(
                  'inline-flex items-center gap-1 px-2.5 py-1 rounded-sm font-label text-label-md transition-colors',
                  viewMode === 'month'
                    ? 'bg-primary text-on-primary'
                    : 'text-on-surface-variant hover:text-on-surface'
                )}
              >
                <CalendarDays className="w-3.5 h-3.5" />
                <span>Month</span>
              </button>
              <button
                type="button"
                onClick={() => setViewMode('agenda')}
                className={cn(
                  'inline-flex items-center gap-1 px-2.5 py-1 rounded-sm font-label text-label-md transition-colors',
                  viewMode === 'agenda'
                    ? 'bg-primary text-on-primary'
                    : 'text-on-surface-variant hover:text-on-surface'
                )}
              >
                <List className="w-3.5 h-3.5" />
                <span>Agenda</span>
              </button>
            </div>

            <Link
              href="/tasks/new"
              className="inline-flex items-center gap-gutter-xs px-gutter-md py-1.5 rounded bg-primary text-on-primary font-label text-label-lg hover:opacity-90"
            >
              <Plus className="w-4 h-4" />
              <span>Create Task</span>
            </Link>
          </>
        }
      />

      <main className="flex-1 bg-background p-gutter-lg lg:p-gutter-xl space-y-gutter-lg overflow-y-auto">
        {/* Filter Bar */}
        <section className="rounded-lg border border-outline-variant bg-surface px-gutter-md py-gutter-sm flex flex-wrap items-center justify-between gap-gutter-sm">
          <div className="flex flex-wrap items-center gap-gutter-sm">
            <select
              aria-label="Filter calendar tasks"
              value={scope}
              onChange={(e) => setScope(e.target.value as 'all' | 'mine' | 'pool')}
              className="px-gutter-sm py-1.5 rounded border border-outline-variant bg-surface text-on-surface font-label text-label-md"
            >
              <option value="all">All Workspace Deadlines</option>
              <option value="mine">My Assigned Tasks</option>
              <option value="pool">Unassigned Pool Only</option>
            </select>

            <select
              aria-label="Filter by NGO client"
              value={clientFilter}
              onChange={(e) => setClientFilter(e.target.value)}
              className="px-gutter-sm py-1.5 rounded border border-outline-variant bg-surface text-on-surface font-label text-label-md max-w-[200px]"
            >
              <option value="">All NGO Clients</option>
              {clientOptions.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}
                </option>
              ))}
            </select>

            <select
              aria-label="Filter by service category"
              value={serviceFilter}
              onChange={(e) => setServiceFilter(e.target.value)}
              className="px-gutter-sm py-1.5 rounded border border-outline-variant bg-surface text-on-surface font-label text-label-md max-w-[200px]"
            >
              <option value="">All Services</option>
              {services.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.name}
                </option>
              ))}
            </select>
          </div>

          <div className="flex flex-wrap items-center gap-gutter-md">
            <label className="inline-flex items-center gap-1.5 font-label text-label-md text-on-surface-variant cursor-pointer">
              <input
                type="checkbox"
                checked={hideCompleted}
                onChange={(e) => setHideCompleted(e.target.checked)}
                className="w-4 h-4 rounded border-outline-variant text-primary"
              />
              <span>Hide completed</span>
            </label>
            <label className="inline-flex items-center gap-1.5 font-label text-label-md text-on-surface-variant cursor-pointer">
              <input
                type="checkbox"
                checked={showScheduledRules}
                onChange={(e) => setShowScheduledRules(e.target.checked)}
                className="w-4 h-4 rounded border-outline-variant text-primary"
              />
              <span>Forecasted rules</span>
            </label>
          </div>
        </section>

        {/* Calendar Grid or Agenda List */}
        {viewMode === 'month' ? (
          <div className="rounded-lg border border-outline-variant bg-surface overflow-x-auto">
            <div className="min-w-[760px]">
              <div className="grid grid-cols-7 bg-surface-container-low border-b border-outline-variant text-center">
                {['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'].map((d) => (
                  <div
                    key={d}
                    className="py-gutter-sm font-label text-label-md text-on-surface-variant"
                  >
                    {d}
                  </div>
                ))}
              </div>

              <div className="grid grid-cols-7 divide-x divide-y divide-outline-variant">
                {calendarDays.map(({ date, key, inMonth }) => {
                  const dayTasks = tasksByDay.get(key) || [];
                  const dayForecasts = forecastedByDay.get(key) || [];
                  const totalItems = dayTasks.length + dayForecasts.length;
                  const isToday = key === todayKey;

                  const visibleTasks = dayTasks.slice(0, 3);
                  const remainingSlots = Math.max(0, 3 - visibleTasks.length);
                  const visibleForecasts = dayForecasts.slice(0, remainingSlots);
                  const hiddenCount = totalItems - (visibleTasks.length + visibleForecasts.length);

                  return (
                    <div
                      key={key}
                      className={cn(
                        'min-h-[104px] p-gutter-sm space-y-1 transition-colors',
                        !inMonth && 'bg-surface-container-low/50',
                        isToday && 'bg-primary-container/20'
                      )}
                    >
                      <div className="flex items-center justify-between gap-1">
                        <button
                          type="button"
                          onClick={() => setSelectedDayKey(key)}
                          title="View all deadlines on this day"
                          className={cn(
                            'inline-flex items-center justify-center w-6 h-6 rounded-full font-body text-body-sm tabular-nums hover:ring-1 hover:ring-primary/50',
                            isToday
                              ? 'bg-primary text-on-primary font-label'
                              : inMonth
                                ? 'text-on-surface'
                                : 'text-outline'
                          )}
                        >
                          {date.getDate()}
                        </button>
                        {totalItems > 0 && (
                          <button
                            type="button"
                            onClick={() => setSelectedDayKey(key)}
                            className="font-label text-[10px] text-outline hover:text-primary tabular-nums"
                          >
                            {totalItems}
                          </button>
                        )}
                      </div>

                      <div className="space-y-1">
                        {visibleTasks.map((t) => {
                          const overdue = getDueUrgency(t.dueDate, t.status, nowMs).tone === 'overdue';
                          return (
                            <Link
                              key={t.id}
                              href={`/tasks/${t.id}`}
                              className={cn(
                                'block px-1.5 py-0.5 rounded font-label text-label-sm truncate hover:opacity-85',
                                getTaskPillStyle(t.status, overdue)
                              )}
                              title={`${t.code} — ${t.serviceName} (${t.clientName})`}
                            >
                              {t.code} {t.serviceName}
                            </Link>
                          );
                        })}

                        {visibleForecasts.map((f) => (
                          <button
                            key={f.id}
                            type="button"
                            onClick={() => setSelectedDayKey(key)}
                            title={`Scheduled ${f.cadence} rule: ${f.name} (${f.clientName})`}
                            className="w-full text-left block px-1.5 py-0.5 rounded border border-dashed border-primary/50 bg-primary-container/20 text-primary font-label text-label-sm truncate hover:bg-primary-container/35"
                          >
                            ⏱ {f.name}
                          </button>
                        ))}

                        {hiddenCount > 0 && (
                          <button
                            type="button"
                            onClick={() => setSelectedDayKey(key)}
                            className="w-full text-left font-label text-label-sm text-primary hover:underline px-1 tabular-nums"
                          >
                            +{hiddenCount} more
                          </button>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          </div>
        ) : (
          <div className="rounded-lg border border-outline-variant bg-surface overflow-hidden">
            {agendaGroups.length === 0 ? (
              <div className="p-gutter-xl text-center space-y-2">
                <p className="font-headline text-headline-sm text-on-surface">
                  No compliance deadlines in {monthLabel}
                </p>
                <p className="font-body text-body-md text-on-surface-variant">
                  Adjust the filters above or switch months to inspect other statutory dates.
                </p>
              </div>
            ) : (
              <div className="divide-y divide-outline-variant">
                {agendaGroups.map((group) => {
                  const isToday = group.key === todayKey;
                  return (
                    <div key={group.key} className="p-gutter-md lg:p-gutter-lg space-y-2">
                      <div className="flex items-center justify-between gap-2">
                        <div className="flex items-center gap-2">
                          <span className="font-headline text-headline-sm text-on-surface tabular-nums">
                            {formatDate(`${group.key}T00:00:00.000Z`)}
                          </span>
                          {isToday && (
                            <span className="px-2 py-0.5 rounded-full bg-primary-container text-primary font-label text-label-sm">
                              Today
                            </span>
                          )}
                        </div>
                        <span className="font-label text-label-sm text-on-surface-variant tabular-nums">
                          {group.tasks.length} task{group.tasks.length === 1 ? '' : 's'}
                          {group.forecasts.length > 0
                            ? ` · ${group.forecasts.length} scheduled`
                            : ''}
                        </span>
                      </div>

                      <div className="grid grid-cols-1 md:grid-cols-2 gap-gutter-sm">
                        {group.tasks.map((t) => {
                          const overdue = getDueUrgency(t.dueDate, t.status, nowMs).tone === 'overdue';
                          return (
                            <Link
                              key={t.id}
                              href={`/tasks/${t.id}`}
                              className="flex items-center justify-between gap-2 rounded-md border border-outline-variant bg-surface-container-low/40 px-gutter-md py-gutter-sm hover:border-primary/40 hover:bg-surface-container-low"
                            >
                              <div className="min-w-0">
                                <div className="font-label text-label-lg text-on-surface truncate">
                                  {t.code} · {t.serviceName}
                                </div>
                                <div className="font-body text-body-sm text-on-surface-variant truncate">
                                  {t.clientName} · {t.ownerName}
                                </div>
                              </div>
                              <span
                                className={cn(
                                  'shrink-0 px-2 py-0.5 rounded-full font-label text-label-sm',
                                  getTaskPillStyle(t.status, overdue)
                                )}
                              >
                                {overdue ? 'OVERDUE' : formatReadableStatus(t.status)}
                              </span>
                            </Link>
                          );
                        })}

                        {group.forecasts.map((f) => (
                          <div
                            key={f.id}
                            className="flex items-center justify-between gap-2 rounded-md border border-dashed border-primary/40 bg-primary-container/15 px-gutter-md py-gutter-sm"
                          >
                            <div className="min-w-0">
                              <div className="font-label text-label-lg text-primary truncate">
                                ⏱ {f.name}
                              </div>
                              <div className="font-body text-body-sm text-on-surface-variant truncate">
                                {f.clientName} · {f.serviceName} · Spawns{' '}
                                {formatDate(`${f.spawnDateKey}T00:00:00.000Z`)}
                              </div>
                            </div>
                            <span className="shrink-0 px-2 py-0.5 rounded-full bg-surface text-primary border border-primary/30 font-label text-label-sm">
                              {f.cadence}
                            </span>
                          </div>
                        ))}
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        )}

        {/* Recurring Compliance Rules */}
        <section className="rounded-lg border border-outline-variant bg-surface overflow-hidden">
          <header className="px-gutter-lg py-gutter-md border-b border-outline-variant flex flex-wrap items-center justify-between gap-gutter-sm">
            <div>
              <h2 className="font-headline text-headline-sm text-on-surface">
                Recurring Compliance Rules
              </h2>
              <p className="font-body text-body-sm text-on-surface-variant">
                Automated schedules that create statutory NGO filings ahead of due dates.
              </p>
            </div>
            {isAdmin && (
              <div className="flex flex-wrap items-center gap-gutter-sm">
                {dueRulesCount > 0 && (
                  <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-warning-container text-on-warning-container font-label text-label-sm tabular-nums">
                    <Clock className="w-3.5 h-3.5" />
                    {dueRulesCount} due to spawn
                  </span>
                )}
                <Button variant="secondary" size="sm" loading={busy} onClick={runDueRulesNow}>
                  <Play className="w-3.5 h-3.5" />
                  <span>Spawn Due Tasks</span>
                </Button>
                <Button size="sm" onClick={openCreateModal}>
                  <Plus className="w-3.5 h-3.5" />
                  <span>Add Recurring Rule</span>
                </Button>
              </div>
            )}
          </header>

          {rules.length === 0 ? (
            <div className="p-gutter-xl text-center space-y-2">
              <p className="font-body text-body-md text-on-surface-variant">
                No recurring compliance rules configured yet.
              </p>
              {isAdmin && (
                <Button size="sm" variant="secondary" onClick={openCreateModal}>
                  <Sparkles className="w-3.5 h-3.5" />
                  <span>Create from NGO Statutory Presets</span>
                </Button>
              )}
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full border-collapse text-left">
                <thead className="bg-surface-container-low border-b border-outline-variant">
                  <tr>
                    <th className="px-gutter-md py-gutter-sm font-label text-label-md text-on-surface-variant">
                      Compliance Rule
                    </th>
                    <th className="px-gutter-md py-gutter-sm font-label text-label-md text-on-surface-variant">
                      Cadence
                    </th>
                    <th className="px-gutter-md py-gutter-sm font-label text-label-md text-on-surface-variant">
                      Default Assignee
                    </th>
                    <th className="px-gutter-md py-gutter-sm font-label text-label-md text-on-surface-variant">
                      Next Spawn & Due
                    </th>
                    <th className="px-gutter-md py-gutter-sm font-label text-label-md text-on-surface-variant text-center">
                      Active
                    </th>
                    {isAdmin && <th className="px-gutter-sm py-gutter-sm w-20 text-right" />}
                  </tr>
                </thead>
                <tbody className="divide-y divide-outline-variant">
                  {rules.map((r) => {
                    const spawnKey = toIstDateKey(r.nextSpawnAt);
                    const dueKey = addCalendarDaysIso(spawnKey, r.leadTimeDays);
                    const isDueNow = r.isActive && spawnKey <= todayKey;

                    return (
                      <tr key={r.id} className="hover:bg-surface-container-low">
                        <td className="px-gutter-md py-gutter-sm">
                          <div className="flex flex-wrap items-center gap-1.5">
                            <span className="font-label text-label-lg text-on-surface">{r.name}</span>
                            {r.checklistTemplate.length > 0 && (
                              <span className="px-1.5 py-0.5 rounded bg-surface-container text-on-surface-variant font-label text-[10px] tabular-nums">
                                {r.checklistTemplate.length} steps
                              </span>
                            )}
                          </div>
                          <div className="font-body text-body-sm text-on-surface-variant">
                            <span className={!r.clientId ? 'text-primary font-medium' : undefined}>
                              {r.clientName}
                            </span>{' '}
                            · {r.serviceName} · {r.leadTimeDays}d lead · {r.priority}
                          </div>
                        </td>
                        <td className="px-gutter-md py-gutter-sm font-label text-label-md text-on-surface-variant">
                          {r.cadence}
                        </td>
                        <td className="px-gutter-md py-gutter-sm font-body text-body-md text-on-surface">
                          {r.defaultOwnerName}
                        </td>
                        <td className="px-gutter-md py-gutter-sm font-body text-body-md tabular-nums">
                          <div className={cn(isDueNow && 'text-warning font-medium')}>
                            {formatDate(r.nextSpawnAt)}
                            {isDueNow && ' (Due)'}
                          </div>
                          <div className="font-body text-body-sm text-on-surface-variant">
                            Target due: {formatDate(`${dueKey}T00:00:00.000Z`)}
                          </div>
                        </td>
                        <td className="px-gutter-md py-gutter-sm text-center">
                          <input
                            type="checkbox"
                            checked={r.isActive}
                            disabled={!isAdmin}
                            aria-label={`Toggle ${r.name}`}
                            onChange={() => toggleRule(r)}
                            className="w-4 h-4 rounded border-outline-variant text-primary"
                          />
                        </td>
                        {isAdmin && (
                          <td className="px-gutter-sm py-gutter-sm text-right">
                            <div className="inline-flex items-center justify-end gap-1">
                              <button
                                type="button"
                                onClick={() => openEditModal(r)}
                                aria-label={`Edit ${r.name}`}
                                className="inline-flex items-center justify-center w-7 h-7 rounded text-on-surface-variant hover:bg-surface-container hover:text-primary"
                              >
                                <Pencil className="w-3.5 h-3.5" />
                              </button>
                              <button
                                type="button"
                                onClick={() => deleteRule(r.id)}
                                aria-label={`Delete ${r.name}`}
                                className="inline-flex items-center justify-center w-7 h-7 rounded text-on-surface-variant hover:bg-error-container/50 hover:text-error"
                              >
                                <Trash2 className="w-4 h-4" />
                              </button>
                            </div>
                          </td>
                        )}
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </section>
      </main>

      {/* Day Deadlines Drawer / Modal (resolves hidden +N more tasks) */}
      <Modal
        open={Boolean(selectedDayKey)}
        onOpenChange={(open) => {
          if (!open) setSelectedDayKey(null);
        }}
        title={
          selectedDayKey
            ? `Deadlines for ${formatDate(`${selectedDayKey}T00:00:00.000Z`)}`
            : 'Day Deadlines'
        }
      >
        <div className="space-y-gutter-md">
          {selectedDayTasks.length === 0 && selectedDayForecasts.length === 0 ? (
            <p className="font-body text-body-md text-on-surface-variant py-gutter-md text-center">
              No compliance tasks or scheduled filings due on this date.
            </p>
          ) : (
            <div className="space-y-2 max-h-[380px] overflow-y-auto pr-1">
              {selectedDayTasks.map((t) => {
                const overdue = getDueUrgency(t.dueDate, t.status, nowMs).tone === 'overdue';
                return (
                  <Link
                    key={t.id}
                    href={`/tasks/${t.id}`}
                    className="flex items-center justify-between gap-2 rounded-md border border-outline-variant p-gutter-sm hover:border-primary/40 hover:bg-surface-container-low"
                  >
                    <div className="min-w-0">
                      <div className="font-label text-label-lg text-on-surface truncate">
                        {t.code} · {t.serviceName}
                      </div>
                      <div className="font-body text-body-sm text-on-surface-variant truncate">
                        {t.clientName} · {t.ownerName}
                      </div>
                    </div>
                    <div className="flex items-center gap-2 shrink-0">
                      <span
                        className={cn(
                          'px-2 py-0.5 rounded-full font-label text-label-sm',
                          getTaskPillStyle(t.status, overdue)
                        )}
                      >
                        {overdue ? 'OVERDUE' : formatReadableStatus(t.status)}
                      </span>
                      <ExternalLink className="w-3.5 h-3.5 text-outline" />
                    </div>
                  </Link>
                );
              })}

              {selectedDayForecasts.map((f) => (
                <div
                  key={f.id}
                  className="flex items-center justify-between gap-2 rounded-md border border-dashed border-primary/40 bg-primary-container/15 p-gutter-sm"
                >
                  <div className="min-w-0">
                    <div className="font-label text-label-lg text-primary truncate">
                      ⏱ {f.name}
                    </div>
                    <div className="font-body text-body-sm text-on-surface-variant truncate">
                      {f.clientName} · {f.serviceName} · Spawns{' '}
                      {formatDate(`${f.spawnDateKey}T00:00:00.000Z`)}
                    </div>
                  </div>
                  <span className="shrink-0 px-2 py-0.5 rounded-full bg-surface text-primary border border-primary/30 font-label text-label-sm">
                    Scheduled
                  </span>
                </div>
              ))}
            </div>
          )}

          <div className="flex items-center justify-between pt-gutter-sm border-t border-outline-variant">
            <Link
              href="/tasks/new"
              className="inline-flex items-center gap-1 font-label text-label-md text-primary hover:underline"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>Create New Task</span>
            </Link>
            <Button type="button" variant="secondary" size="sm" onClick={() => setSelectedDayKey(null)}>
              Close
            </Button>
          </div>
        </div>
      </Modal>

      {/* Add / Edit Recurring Compliance Rule Modal */}
      <Modal
        open={modalOpen}
        onOpenChange={(open) => {
          setModalOpen(open);
          if (!open) setEditingRuleId(null);
        }}
        title={editingRuleId ? 'Edit Recurring Compliance Rule' : 'Add Recurring Compliance Rule'}
      >
        <form onSubmit={handleSaveRule} className="space-y-gutter-md">
          <DraftBanner
            restoredFromDraft={ruleDraftRestored}
            savedAt={ruleDraftSavedAt}
            onDiscard={() =>
              discardRuleDraft(() => {
                if (editingRuleId) {
                  const target = rules.find((r) => r.id === editingRuleId);
                  if (target) {
                    setForm({
                      name: target.name,
                      clientId: target.clientId || '',
                      serviceCategoryId: target.serviceCategoryId || services[0]?.id || '',
                      cadence: target.cadence,
                      leadTimeDays: target.leadTimeDays,
                      defaultOwnerId: target.defaultOwnerId || '',
                      priority: target.priority,
                      nextSpawnAt: toIstDateKey(target.nextSpawnAt),
                      checklistText: (target.checklistTemplate || []).join('\n'),
                    });
                  }
                } else {
                  const firstSvc = services[0];
                  setForm({
                    name: '',
                    clientId: '',
                    serviceCategoryId: firstSvc?.id || '',
                    cadence: 'QUARTERLY',
                    leadTimeDays: 14,
                    defaultOwnerId: '',
                    priority: 'HIGH',
                    nextSpawnAt: todayKey,
                    checklistText: (firstSvc?.defaultChecklistSteps || []).join('\n'),
                  });
                }
              })
            }
          />
          {!editingRuleId && (
            <div className="space-y-1.5">
              <div className="flex items-center gap-1 font-label text-label-sm text-on-surface-variant">
                <Sparkles className="w-3.5 h-3.5 text-primary" />
                <span>Quick NGO Statutory Presets</span>
              </div>
              <div className="flex flex-wrap gap-1.5">
                {NGO_COMPLIANCE_PRESETS.map((preset) => (
                  <button
                    key={preset.id}
                    type="button"
                    onClick={() => applyPreset(preset)}
                    className="px-2 py-1 rounded-md border border-outline-variant bg-surface-container-low hover:border-primary hover:bg-primary-container/20 font-label text-label-sm text-on-surface transition-colors"
                  >
                    {preset.label}
                  </button>
                ))}
              </div>
            </div>
          )}

          <div className="space-y-1">
            <label className="block font-label text-label-md text-on-surface">Rule Name</label>
            <input
              type="text"
              required
              value={form.name}
              onChange={(e) => setForm({ ...form, name: e.target.value })}
              placeholder="e.g. FCRA Quarterly Foreign Receipt Intimation"
              className="w-full rounded border border-outline-variant bg-surface text-on-surface placeholder:text-outline px-gutter-md py-1.5 font-body text-body-md"
            />
          </div>

          <div className="grid grid-cols-2 gap-gutter-md">
            <div className="space-y-1">
              <div className="flex items-center justify-between gap-1">
                <label className="block font-label text-label-md text-on-surface">Client Scope</label>
                <button
                  type="button"
                  onClick={() => setAddClientOpen(true)}
                  className="inline-flex items-center gap-0.5 font-label text-label-md text-primary hover:underline"
                >
                  <Plus className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>New Client</span>
                </button>
              </div>
              <select
                value={form.clientId}
                onChange={(e) => setForm({ ...form, clientId: e.target.value })}
                className="w-full rounded border border-outline-variant bg-surface text-on-surface px-gutter-sm py-1.5 font-body text-body-md"
              >
                <option value="">All Active Clients (Bulk Rule)</option>
                {clientOptions.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name}
                  </option>
                ))}
              </select>
            </div>
            <div className="space-y-1">
              <label className="block font-label text-label-md text-on-surface">Service</label>
              <select
                required
                value={form.serviceCategoryId}
                onChange={(e) => setForm({ ...form, serviceCategoryId: e.target.value })}
                className="w-full rounded border border-outline-variant bg-surface px-gutter-sm py-1.5 font-body text-body-md text-on-surface"
              >
                {services.length === 0 && <option value="">No active services</option>}
                {services.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.name}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="grid grid-cols-3 gap-gutter-sm">
            <div className="space-y-1">
              <label className="block font-label text-label-md text-on-surface">Cadence</label>
              <select
                value={form.cadence}
                onChange={(e) => setForm({ ...form, cadence: e.target.value as RecurrenceCadence })}
                className="w-full rounded border border-outline-variant bg-surface text-on-surface px-gutter-sm py-1.5 font-body text-body-md"
              >
                <option value="MONTHLY">Monthly</option>
                <option value="QUARTERLY">Quarterly</option>
                <option value="ANNUAL">Annual</option>
              </select>
            </div>
            <div className="space-y-1">
              <label className="block font-label text-label-md text-on-surface">
                Lead Time (Days)
              </label>
              <input
                type="number"
                min={1}
                max={90}
                value={form.leadTimeDays}
                onChange={(e) => setForm({ ...form, leadTimeDays: Number(e.target.value) })}
                className="w-full rounded border border-outline-variant bg-surface text-on-surface px-gutter-sm py-1.5 font-body text-body-md tabular-nums"
              />
            </div>
            <div className="space-y-1">
              <label className="block font-label text-label-md text-on-surface">Priority</label>
              <select
                value={form.priority}
                onChange={(e) => setForm({ ...form, priority: e.target.value as TaskPriority })}
                className="w-full rounded border border-outline-variant bg-surface text-on-surface px-gutter-sm py-1.5 font-body text-body-md"
              >
                <option value="LOW">Low</option>
                <option value="MEDIUM">Medium</option>
                <option value="HIGH">High</option>
                <option value="URGENT">Urgent</option>
              </select>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-gutter-md">
            <div className="space-y-1">
              <label className="block font-label text-label-md text-on-surface">
                Default Assignee
              </label>
              <select
                value={form.defaultOwnerId}
                onChange={(e) => setForm({ ...form, defaultOwnerId: e.target.value })}
                className="w-full rounded border border-outline-variant bg-surface text-on-surface px-gutter-sm py-1.5 font-body text-body-md"
              >
                <option value="">Open Pool (Unassigned)</option>
                {teammates.map((t) => (
                  <option key={t.id} value={t.id}>
                    {t.name}
                  </option>
                ))}
              </select>
            </div>
            <div className="space-y-1">
              <label className="block font-label text-label-md text-on-surface">
                Next Spawn Date
              </label>
              <input
                type="date"
                required
                value={form.nextSpawnAt}
                onChange={(e) => setForm({ ...form, nextSpawnAt: e.target.value })}
                className="w-full rounded border border-outline-variant bg-surface text-on-surface px-gutter-sm py-1.5 font-body text-body-md tabular-nums"
              />
            </div>
          </div>

          <p className="font-body text-body-sm text-on-surface-variant bg-surface-container-low rounded px-gutter-sm py-1.5 tabular-nums">
            Target task due date: <strong className="text-on-surface">{formatDate(`${computedPreviewDue}T00:00:00.000Z`)}</strong>{' '}
            (created {form.leadTimeDays} day{form.leadTimeDays === 1 ? '' : 's'} prior)
          </p>

          <div className="space-y-1">
            <div className="flex items-center justify-between gap-2">
              <label className="block font-label text-label-md text-on-surface">
                Task Checklist Steps (one per line)
              </label>
              <button
                type="button"
                onClick={fillChecklistFromService}
                className="font-label text-label-sm text-primary hover:underline"
              >
                Fill from service defaults
              </button>
            </div>
            <textarea
              rows={3}
              value={form.checklistText}
              onChange={(e) => setForm({ ...form, checklistText: e.target.value })}
              placeholder="Optional checklist steps auto-attached when each recurring task spawns..."
              className="w-full rounded border border-outline-variant bg-surface text-on-surface placeholder:text-outline px-gutter-sm py-1.5 font-body text-body-sm"
            />
          </div>

          <div className="flex justify-end gap-gutter-sm pt-gutter-sm">
            <Button type="button" variant="secondary" onClick={() => setModalOpen(false)}>
              Cancel
            </Button>
            <Button type="submit" loading={busy} disabled={services.length === 0}>
              {editingRuleId ? 'Update Rule' : 'Save Rule'}
            </Button>
          </div>
        </form>
      </Modal>

      <QuickAddClientModal
        open={addClientOpen}
        onOpenChange={setAddClientOpen}
        onCreated={handleClientCreated}
        isAdmin={isAdmin}
      />
    </>
  );
}
