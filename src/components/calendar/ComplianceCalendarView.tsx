'use client';

import React, { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { ChevronLeft, ChevronRight, Play, Plus, Trash2 } from 'lucide-react';
import { Button } from '@/components/ui/Button';
import { Modal } from '@/components/ui/Modal';
import { useToast } from '@/components/ui/Toast';
import { QuickAddClientModal } from '@/components/clients/QuickAddClientModal';
import { CreatedClientDTO } from '@/components/clients/ClientCreateForm';
import { cn, formatDate } from '@/lib/utils';
import { fetchJson } from '@/lib/fetch-json';
import {
  getDueUrgency,
  getIstTodayKey,
  toIstDateKey,
} from '@/lib/tasks/task-workspace-helpers';
import { RecurrenceCadence, TaskPriority, TaskStatus } from '@/models/constants';

export interface CalendarTaskDTO {
  id: string;
  code: string;
  title: string;
  ownerId: string | null;
  status: TaskStatus;
  dueDate: string;
}

export interface RecurringRuleDTO {
  id: string;
  name: string;
  clientName: string;
  serviceName: string;
  cadence: RecurrenceCadence;
  leadTimeDays: number;
  defaultOwnerName: string;
  priority: TaskPriority;
  nextSpawnAt: string;
  isActive: boolean;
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
  services: Array<{ id: string; name: string }>;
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
  const [scope, setScope] = useState<'all' | 'mine' | 'pool'>('all');
  const [rules, setRules] = useState<RecurringRuleDTO[]>(initialRules);
  useEffect(() => {
    setRules(initialRules);
  }, [initialRules]);
  const [clientOptions, setClientOptions] = useState(clients);
  const [addClientOpen, setAddClientOpen] = useState(false);
  const [modalOpen, setModalOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [pendingRuleId, setPendingRuleId] = useState<string | null>(null);

  const [form, setForm] = useState(() => ({
    name: '',
    clientId: clients[0]?.id || '',
    serviceCategoryId: services[0]?.id || '',
    cadence: 'QUARTERLY' as RecurrenceCadence,
    leadTimeDays: 14,
    defaultOwnerId: '',
    nextSpawnAt: getIstTodayKey(),
  }));

  function handleClientCreated(created: CreatedClientDTO) {
    if (created.clientType === 'LEAD') {
      showToast(`${created.name} saved as Lead (only Clients appear in task selection).`);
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
      return true;
    });
  }, [tasks, scope, currentUserId]);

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

  const calendarDays = useMemo(() => {
    const year = cursor.getFullYear();
    const month = cursor.getMonth();
    const firstDow = new Date(year, month, 1).getDay();
    const daysInMonth = new Date(year, month + 1, 0).getDate();
    const cells: Array<{ date: Date; inMonth: boolean }> = [];

    for (let i = firstDow - 1; i >= 0; i--) {
      cells.push({ date: new Date(year, month, -i), inMonth: false });
    }
    for (let d = 1; d <= daysInMonth; d++) {
      cells.push({ date: new Date(year, month, d), inMonth: true });
    }
    while (cells.length % 7 !== 0) {
      const nextIdx = cells.length - firstDow - daysInMonth + 1;
      cells.push({ date: new Date(year, month + 1, nextIdx), inMonth: false });
    }
    return cells;
  }, [cursor]);

  const monthLabel = new Intl.DateTimeFormat('en-US', {
    month: 'long',
    year: 'numeric',
  }).format(cursor);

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

  async function handleCreateRule(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    try {
      await fetchJson(
        '/api/recurring-rules',
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            ...form,
            clientId: form.clientId || null,
            defaultOwnerId: form.defaultOwnerId || null,
          }),
        },
        'Unable to save rule.'
      );
      const listData = await fetchJson<{ items?: RecurringRuleDTO[] }>(
        '/api/recurring-rules',
        undefined,
        'Unable to refresh rules.'
      );
      setRules(listData.items || []);
      setModalOpen(false);
      setForm((prev) => ({ ...prev, name: '' }));
      showToast('Recurring compliance rule saved.');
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
      <header className="sticky top-0 z-20 min-h-[52px] px-gutter-lg lg:px-gutter-xl py-gutter-sm border-b border-outline-variant bg-surface flex flex-wrap items-center justify-between gap-gutter-md shrink-0">
        <div className="flex items-center gap-gutter-md">
          <h1 className="font-headline text-headline-md text-on-surface">Compliance Calendar</h1>
          <div className="flex items-center gap-1">
            <button
              type="button"
              aria-label="Previous month"
              onClick={() => setCursor(new Date(cursor.getFullYear(), cursor.getMonth() - 1, 1))}
              className="inline-flex items-center justify-center w-7 h-7 rounded border border-outline-variant hover:bg-surface-container"
            >
              <ChevronLeft className="w-4 h-4" />
            </button>
            <span className="font-label text-label-lg text-on-surface-variant px-gutter-sm tabular-nums min-w-[130px] text-center">
              {monthLabel}
            </span>
            <button
              type="button"
              aria-label="Next month"
              onClick={() => setCursor(new Date(cursor.getFullYear(), cursor.getMonth() + 1, 1))}
              className="inline-flex items-center justify-center w-7 h-7 rounded border border-outline-variant hover:bg-surface-container"
            >
              <ChevronRight className="w-4 h-4" />
            </button>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-gutter-sm">
          <select
            aria-label="Filter calendar tasks"
            value={scope}
            onChange={(e) => setScope(e.target.value as 'all' | 'mine' | 'pool')}
            className="px-gutter-md py-1.5 rounded border border-outline-variant bg-surface text-on-surface font-label text-label-md"
          >
            <option value="all">All Workspace Deadlines</option>
            <option value="mine">My Assigned Tasks</option>
            <option value="pool">Unassigned Pool Only</option>
          </select>

          <Link
            href="/tasks/new"
            className="inline-flex items-center gap-gutter-xs px-gutter-md py-1.5 rounded bg-primary text-on-primary font-label text-label-lg hover:opacity-90"
          >
            <Plus className="w-4 h-4" />
            <span>Create Task</span>
          </Link>
        </div>
      </header>

      <main className="flex-1 p-gutter-lg lg:p-gutter-xl space-y-gutter-lg overflow-y-auto">
        {/* Calendar Grid */}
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
              {calendarDays.map(({ date, inMonth }) => {
                const key = `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
                const dayTasks = tasksByDay.get(key) || [];
                const isToday = key === todayKey;

                return (
                  <div
                    key={key}
                    className={cn(
                      'min-h-[96px] p-gutter-sm space-y-1',
                      !inMonth && 'bg-surface-container-low/50',
                      isToday && 'bg-primary-container/20'
                    )}
                  >
                    <span
                      className={cn(
                        'inline-flex items-center justify-center w-6 h-6 rounded-full font-body text-body-sm tabular-nums',
                        isToday
                          ? 'bg-primary text-on-primary font-label'
                          : inMonth
                            ? 'text-on-surface'
                            : 'text-outline'
                      )}
                    >
                      {date.getDate()}
                    </span>

                    <div className="space-y-1">
                      {dayTasks.slice(0, 3).map((t) => {
                        const overdue = getDueUrgency(t.dueDate, t.status, nowMs).tone === 'overdue';
                        const pillClass = overdue
                          ? 'bg-error-container text-on-error-container'
                          : t.status === 'COMPLETED'
                            ? 'bg-success-container text-on-success-container'
                            : t.status === 'RELEASED' || t.status === 'AWAITING_CLIENT'
                              ? 'bg-warning-container text-on-warning-container'
                              : t.status === 'AVAILABLE'
                                ? 'bg-surface-container text-on-surface-variant'
                                : 'bg-info-container text-on-info-container';

                        return (
                          <Link
                            key={t.id}
                            href={`/tasks/${t.id}`}
                            className={cn(
                              'block px-1.5 py-0.5 rounded font-label text-label-sm truncate hover:opacity-85',
                              pillClass
                            )}
                            title={`${t.code} — ${t.title}`}
                          >
                            {t.code} {t.title}
                          </Link>
                        );
                      })}
                      {dayTasks.length > 3 && (
                        <span className="block font-label text-label-sm text-outline px-1">
                          +{dayTasks.length - 3} more
                        </span>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        </div>

        {/* Recurring Compliance Rules */}
        <section className="rounded-lg border border-outline-variant bg-surface overflow-hidden">
          <header className="px-gutter-lg py-gutter-md border-b border-outline-variant flex flex-wrap items-center justify-between gap-gutter-sm">
            <div>
              <h2 className="font-headline text-headline-sm text-on-surface">
                Recurring Compliance Rules
              </h2>
              <p className="font-body text-body-sm text-on-surface-variant">
                Automated schedules that spawn statutory deliverables before due dates.
              </p>
            </div>
            {isAdmin && (
              <div className="flex items-center gap-gutter-sm">
                <Button variant="secondary" size="sm" loading={busy} onClick={runDueRulesNow}>
                  <Play className="w-3.5 h-3.5" />
                  <span>Spawn Due Tasks</span>
                </Button>
                <Button size="sm" onClick={() => setModalOpen(true)}>
                  <Plus className="w-3.5 h-3.5" />
                  <span>Add Recurring Rule</span>
                </Button>
              </div>
            )}
          </header>

          {rules.length === 0 ? (
            <div className="p-gutter-xl text-center font-body text-body-md text-on-surface-variant">
              No recurring compliance rules configured yet.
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
                      Next Spawn
                    </th>
                    <th className="px-gutter-md py-gutter-sm font-label text-label-md text-on-surface-variant text-center">
                      Active
                    </th>
                    {isAdmin && <th className="px-gutter-sm py-gutter-sm w-10" />}
                  </tr>
                </thead>
                <tbody className="divide-y divide-outline-variant">
                  {rules.map((r) => (
                    <tr key={r.id} className="hover:bg-surface-container-low">
                      <td className="px-gutter-md py-gutter-sm">
                        <div className="font-label text-label-lg text-on-surface">{r.name}</div>
                        <div className="font-body text-body-sm text-on-surface-variant">
                          {r.clientName} · {r.serviceName} · {r.leadTimeDays}d prior
                        </div>
                      </td>
                      <td className="px-gutter-md py-gutter-sm font-label text-label-md text-on-surface-variant">
                        {r.cadence}
                      </td>
                      <td className="px-gutter-md py-gutter-sm font-body text-body-md text-on-surface">
                        {r.defaultOwnerName}
                      </td>
                      <td className="px-gutter-md py-gutter-sm font-body text-body-md tabular-nums">
                        {formatDate(r.nextSpawnAt)}
                      </td>
                      <td className="px-gutter-md py-gutter-sm text-center">
                        <input
                          type="checkbox"
                          checked={r.isActive}
                          disabled={!isAdmin}
                          onChange={() => toggleRule(r)}
                          className="w-4 h-4 rounded border-outline-variant text-primary"
                        />
                      </td>
                      {isAdmin && (
                        <td className="px-gutter-sm py-gutter-sm text-right">
                          <button
                            type="button"
                            onClick={() => deleteRule(r.id)}
                            aria-label={`Delete ${r.name}`}
                            className="inline-flex items-center justify-center w-7 h-7 rounded text-on-surface-variant hover:bg-error-container/50 hover:text-error"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        </td>
                      )}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>
      </main>

      <Modal open={modalOpen} onOpenChange={setModalOpen} title="Add Recurring Compliance Rule">
        <form onSubmit={handleCreateRule} className="space-y-gutter-md">
          <div className="space-y-1">
            <label className="block font-label text-label-md text-on-surface">Rule Name</label>
            <input
              type="text"
              required
              value={form.name}
              onChange={(e) => setForm({ ...form, name: e.target.value })}
              placeholder="e.g. FCRA Quarterly Receipt Return"
              className="w-full rounded border border-outline-variant bg-surface text-on-surface placeholder:text-outline px-gutter-md py-1.5 font-body text-body-md"
            />
          </div>

          <div className="grid grid-cols-2 gap-gutter-md">
            <div className="space-y-1">
              <div className="flex items-center justify-between gap-1">
                <label className="block font-label text-label-md text-on-surface">Client</label>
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
                {clientOptions.length === 0 && <option value="">No active clients yet</option>}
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

          <div className="grid grid-cols-2 gap-gutter-md">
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

          <div className="flex justify-end gap-gutter-sm pt-gutter-sm">
            <Button type="button" variant="secondary" onClick={() => setModalOpen(false)}>
              Cancel
            </Button>
            <Button type="submit" loading={busy} disabled={services.length === 0}>
              Save Rule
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
