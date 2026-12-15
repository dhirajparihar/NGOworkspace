'use client';

import React, { useMemo, useState } from 'react';
import { AppLink as Link } from '@/components/ui/AppLink';
import {
  CalendarClock,
  CheckCircle2,
  Circle,
  History,
  ListTodo,
  Phone,
  PhoneCall,
  Plus,
  Search,
  Trash2,
  UserCheck,
} from 'lucide-react';
import { Button } from '@/components/ui/Button';
import { Input, Select } from '@/components/ui/FormControls';
import { PageHeader } from '@/components/ui/PageHeader';
import { PaginationControls } from '@/components/ui/PaginationControls';
import { useToast } from '@/components/ui/Toast';
import { WhatsAppIcon } from '@/components/ui/WhatsAppIcon';
import { useWhatsAppSender } from '@/components/ui/WhatsAppPicker';
import {
  getFollowUpState,
  getTodayIstDayString,
} from '@/lib/clients/client-directory-helpers';
import { getWhatsAppRecipients } from '@/lib/clients/contact-helpers';
import type {
  GlobalFollowUpDeskData,
  GlobalFollowUpLeadDTO,
  GlobalFollowUpLogDTO,
  GlobalLeadTodoDTO,
} from '@/lib/services/lead-followup-service';
import { cn, formatRelativeTime, formatUtcDate } from '@/lib/utils';
import {
  FOLLOWUP_CHANNEL_LABELS,
  FOLLOWUP_CHANNELS,
  FOLLOWUP_OUTCOME_LABELS,
  FOLLOWUP_OUTCOMES,
  FollowUpChannel,
  FollowUpOutcome,
  LEAD_STAGE_LABELS,
  LEAD_STAGES,
  LeadStage,
} from '@/models/constants';

type DeskTab = 'queue' | 'todos' | 'logs';
type UrgencyFilter = 'all' | 'overdue' | 'today' | 'upcoming';

const PAGE_SIZE = 50;

const OUTCOME_BADGE: Record<FollowUpOutcome, string> = {
  CONNECTED: 'bg-success-container text-on-success-container border-success/30',
  CALL_BACK: 'bg-warning-container text-on-warning-container border-warning/30',
  NO_RESPONSE: 'bg-surface-container text-on-surface-variant border-outline-variant',
  PHONE_OFF: 'bg-surface-container text-outline border-outline-variant',
  QUOTED: 'bg-primary-container text-on-primary-container border-primary/30',
  NOT_INTERESTED: 'bg-error-container text-on-error-container border-error/30',
};

export function FollowUpDeskView({
  initialData,
  currentUserId,
  baseClientsPath,
}: {
  initialData: GlobalFollowUpDeskData;
  currentUserId: string;
  baseClientsPath: '/admin/clients' | '/workspace/clients';
}) {
  const { showToast } = useToast();
  const { openWhatsAppWithPicker } = useWhatsAppSender();
  const todayIst = useMemo(() => getTodayIstDayString(), []);

  const [leads, setLeads] = useState<GlobalFollowUpLeadDTO[]>(initialData.leads);
  const [todos, setTodos] = useState<GlobalLeadTodoDTO[]>(initialData.todos);
  const [logs, setLogs] = useState<GlobalFollowUpLogDTO[]>(initialData.logs);

  const [activeTab, setActiveTab] = useState<DeskTab>('queue');
  const [scopeMine, setScopeMine] = useState(false);
  const [search, setSearch] = useState('');
  const [callerFilter, setCallerFilter] = useState('all');
  const [stageFilter, setStageFilter] = useState<'all' | LeadStage>('all');
  const [urgencyFilter, setUrgencyFilter] = useState<UrgencyFilter>('all');
  const [todoStatusFilter, setTodoStatusFilter] = useState<'open' | 'done' | 'all'>('open');
  const [logOutcomeFilter, setLogOutcomeFilter] = useState<'all' | FollowUpOutcome>('all');
  const [page, setPage] = useState(1);

  // Inline Call Logging state (on Follow-Up Queue rows)
  const [loggingLeadId, setLoggingLeadId] = useState<string | null>(null);
  const [logChannel, setLogChannel] = useState<FollowUpChannel>('CALL');
  const [logOutcome, setLogOutcome] = useState<FollowUpOutcome>('CONNECTED');
  const [logStage, setLogStage] = useState<LeadStage | ''>('');
  const [logNextDate, setLogNextDate] = useState('');
  const [logNote, setLogNote] = useState('');
  const [busyLeadId, setBusyLeadId] = useState<string | null>(null);

  // Quick Add TODO-### form (in To-Dos tab)
  const [newTodoClientId, setNewTodoClientId] = useState('');
  const [newTodoTitle, setNewTodoTitle] = useState('');
  const [newTodoDueDate, setNewTodoDueDate] = useState('');
  const [newTodoAssignee, setNewTodoAssignee] = useState(currentUserId);
  const [addingTodo, setAddingTodo] = useState(false);

  // Quick inline +To-Do on a Lead row
  const [inlineTodoLeadId, setInlineTodoLeadId] = useState<string | null>(null);
  const [inlineTodoTitle, setInlineTodoTitle] = useState('');
  const [inlineTodoDueDate, setInlineTodoDueDate] = useState('');

  // Confirm delete state
  const [busyTodoId, setBusyTodoId] = useState<string | null>(null);
  const [confirmDeleteTodoId, setConfirmDeleteTodoId] = useState<string | null>(null);
  const [confirmDeleteLogId, setConfirmDeleteLogId] = useState<string | null>(null);
  const [deletingLogId, setDeletingLogId] = useState<string | null>(null);

  // KPI Metrics across active non-cold leads & open todos
  const kpis = useMemo(() => {
    let overdue = 0;
    let today = 0;
    let upcoming = 0;
    for (const l of leads) {
      if (l.leadStage === 'COLD') continue;
      if (scopeMine && l.leadOwnerId !== currentUserId) continue;
      const st = getFollowUpState(l.leadFollowUpDate, todayIst);
      if (st === 'overdue') overdue++;
      else if (st === 'today') today++;
      else if (st === 'upcoming') upcoming++;
    }
    const openTodos = todos.filter(
      (t) => !t.isDone && (!scopeMine || t.assignedToId === currentUserId)
    );
    const urgentTodos = openTodos.filter((t) => {
      const st = getFollowUpState(t.dueDate, todayIst);
      return st === 'overdue' || st === 'today';
    });
    return {
      overdue,
      today,
      upcoming,
      openTodosCount: openTodos.length,
      urgentTodos,
    };
  }, [leads, todos, scopeMine, currentUserId, todayIst]);

  const effectiveCaller = scopeMine ? currentUserId : callerFilter;

  const filteredLeads = useMemo(() => {
    const q = search.trim().toLowerCase();
    return leads.filter((l) => {
      if (stageFilter !== 'all') {
        if (l.leadStage !== stageFilter) return false;
      } else if (l.leadStage === 'COLD' && urgencyFilter === 'all' && !q) {
        return false;
      }

      if (effectiveCaller === 'unassigned') {
        if (l.leadOwnerId) return false;
      } else if (effectiveCaller !== 'all' && l.leadOwnerId !== effectiveCaller) {
        return false;
      }

      if (urgencyFilter !== 'all') {
        const st = getFollowUpState(l.leadFollowUpDate, todayIst);
        if (st !== urgencyFilter) return false;
      }

      if (q) {
        const hay = `${l.name} ${l.contactPerson} ${l.phone} ${l.city} ${
          l.leadOwnerName || ''
        }`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [leads, stageFilter, effectiveCaller, urgencyFilter, search, todayIst]);

  const filteredTodos = useMemo(() => {
    const q = search.trim().toLowerCase();
    return todos.filter((t) => {
      if (todoStatusFilter === 'open' && t.isDone) return false;
      if (todoStatusFilter === 'done' && !t.isDone) return false;

      if (effectiveCaller === 'unassigned') {
        if (t.assignedToId) return false;
      } else if (effectiveCaller !== 'all' && t.assignedToId !== effectiveCaller) {
        return false;
      }

      if (stageFilter !== 'all' && t.leadStage !== stageFilter) return false;

      if (urgencyFilter !== 'all') {
        const st = getFollowUpState(t.dueDate, todayIst);
        if (st !== urgencyFilter) return false;
      }

      if (q) {
        const hay = `${t.code} ${t.title} ${t.clientName} ${t.assignedToName || ''}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [todos, todoStatusFilter, effectiveCaller, stageFilter, urgencyFilter, search, todayIst]);

  const filteredLogs = useMemo(() => {
    const q = search.trim().toLowerCase();
    return logs.filter((l) => {
      if (effectiveCaller !== 'all' && effectiveCaller !== 'unassigned') {
        if (l.loggedById !== effectiveCaller) return false;
      }
      if (stageFilter !== 'all' && l.leadStage !== stageFilter) return false;
      if (logOutcomeFilter !== 'all' && l.outcome !== logOutcomeFilter) return false;
      if (q) {
        const hay = `${l.clientName} ${l.note} ${l.loggedByName} ${
          FOLLOWUP_OUTCOME_LABELS[l.outcome]
        }`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [logs, effectiveCaller, stageFilter, logOutcomeFilter, search]);

  const activeListLength =
    activeTab === 'queue'
      ? filteredLeads.length
      : activeTab === 'todos'
        ? filteredTodos.length
        : filteredLogs.length;

  const totalPages = Math.max(1, Math.ceil(activeListLength / PAGE_SIZE));
  const safePage = Math.min(page, totalPages);

  const pagedLeads = useMemo(
    () => filteredLeads.slice((safePage - 1) * PAGE_SIZE, safePage * PAGE_SIZE),
    [filteredLeads, safePage]
  );
  const pagedTodos = useMemo(
    () => filteredTodos.slice((safePage - 1) * PAGE_SIZE, safePage * PAGE_SIZE),
    [filteredTodos, safePage]
  );
  const pagedLogs = useMemo(
    () => filteredLogs.slice((safePage - 1) * PAGE_SIZE, safePage * PAGE_SIZE),
    [filteredLogs, safePage]
  );

  function switchTab(tab: DeskTab) {
    setActiveTab(tab);
    setPage(1);
  }

  async function patchLead(
    leadId: string,
    patch: Record<string, unknown>,
    successMsg: string
  ) {
    setBusyLeadId(leadId);
    try {
      const res = await fetch(`/api/clients/${leadId}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(patch),
      });
      const data = await res.json();
      if (!res.ok) {
        showToast(data.error?.message || 'Unable to update lead.', 'error');
        return;
      }
      setLeads((prev) =>
        prev.map((l) =>
          l.id === leadId
            ? {
                ...l,
                leadFollowUpDate: data.client.leadFollowUpDate ?? null,
                leadStage: data.client.leadStage || l.leadStage,
                leadOwnerId: data.client.leadOwnerId ?? null,
                leadOwnerName: data.client.leadOwnerName ?? null,
              }
            : l
        )
      );
      showToast(successMsg);
    } catch {
      showToast('Network error updating lead.', 'error');
    } finally {
      setBusyLeadId(null);
    }
  }

  async function submitCallLog(lead: GlobalFollowUpLeadDTO) {
    setBusyLeadId(lead.id);
    try {
      const payload: Record<string, unknown> = {
        channel: logChannel,
        outcome: logOutcome,
        note: logNote.trim(),
      };
      if (logNextDate) payload.nextFollowUpDate = logNextDate;
      if (logStage) payload.leadStage = logStage;

      const res = await fetch(`/api/clients/${lead.id}/follow-ups`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });
      const data = await res.json();
      if (!res.ok) {
        showToast(data.error?.message || 'Unable to log call.', 'error');
        return;
      }
      const nextDisplay = lead.name || lead.contactPerson || lead.phone || 'Lead';
      setLogs((prev) => [
        {
          ...data.log,
          clientName: nextDisplay,
          clientType: 'LEAD',
          leadStage: data.leadStage || lead.leadStage,
        },
        ...prev,
      ]);
      setLeads((prev) =>
        prev.map((l) =>
          l.id === lead.id
            ? {
                ...l,
                leadStage: data.leadStage || l.leadStage,
                leadFollowUpDate:
                  logNextDate && data.leadFollowUpDate ? data.leadFollowUpDate : l.leadFollowUpDate,
              }
            : l
        )
      );
      setLoggingLeadId(null);
      setLogNote('');
      setLogNextDate('');
      showToast(`Logged follow-up for ${nextDisplay}.`);
    } catch {
      showToast('Network error logging follow-up.', 'error');
    } finally {
      setBusyLeadId(null);
    }
  }

  async function submitTodo(params: {
    clientId: string;
    title: string;
    dueDate: string;
    assignedToId: string;
    onDone: () => void;
  }) {
    const cleanTitle = params.title.trim();
    if (!params.clientId) {
      showToast('Please select a lead.', 'error');
      return;
    }
    if (cleanTitle.length < 2) {
      showToast('To-do title must be at least 2 characters.', 'error');
      return;
    }
    setAddingTodo(true);
    try {
      const res = await fetch(`/api/clients/${params.clientId}/todos`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          title: cleanTitle,
          dueDate: params.dueDate || null,
          assignedToId: params.assignedToId || null,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        showToast(data.error?.message || 'Unable to add to-do.', 'error');
        return;
      }
      const pickerMatch = initialData.leadPickerOptions.find((p) => p.id === params.clientId);
      const leadMatch = leads.find((l) => l.id === params.clientId);
      const clientName =
        leadMatch?.name || leadMatch?.contactPerson || pickerMatch?.label || 'Lead';
      setTodos((prev) => [
        {
          ...data.todo,
          clientName,
          clientType: pickerMatch?.clientType || 'LEAD',
          leadStage: leadMatch?.leadStage || 'NEW',
        },
        ...prev,
      ]);
      setLeads((prev) =>
        prev.map((l) =>
          l.id === params.clientId ? { ...l, openTodosCount: l.openTodosCount + 1 } : l
        )
      );
      params.onDone();
      showToast(`Added ${data.todo.code}`);
    } catch {
      showToast('Network error creating to-do.', 'error');
    } finally {
      setAddingTodo(false);
    }
  }

  async function handleToggleTodo(todo: GlobalLeadTodoDTO) {
    setBusyTodoId(todo.id);
    try {
      const res = await fetch(`/api/clients/${todo.clientId}/todos/${todo.id}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ isDone: !todo.isDone }),
      });
      const data = await res.json();
      if (!res.ok) {
        showToast(data.error?.message || 'Unable to update to-do.', 'error');
        return;
      }
      setTodos((prev) =>
        prev.map((t) =>
          t.id === todo.id
            ? {
                ...t,
                ...data.todo,
              }
            : t
        )
      );
      const delta = data.todo.isDone ? -1 : 1;
      setLeads((prev) =>
        prev.map((l) =>
          l.id === todo.clientId
            ? { ...l, openTodosCount: Math.max(0, l.openTodosCount + delta) }
            : l
        )
      );
      showToast(data.todo.isDone ? `Completed ${todo.code}` : `Reopened ${todo.code}`);
    } catch {
      showToast('Network error updating to-do.', 'error');
    } finally {
      setBusyTodoId(null);
    }
  }

  async function handleDeleteTodo(todo: GlobalLeadTodoDTO) {
    setBusyTodoId(todo.id);
    try {
      const res = await fetch(`/api/clients/${todo.clientId}/todos/${todo.id}`, {
        method: 'DELETE',
      });
      if (!res.ok) {
        showToast('Unable to delete to-do.', 'error');
        return;
      }
      setTodos((prev) => prev.filter((t) => t.id !== todo.id));
      if (!todo.isDone) {
        setLeads((prev) =>
          prev.map((l) =>
            l.id === todo.clientId
              ? { ...l, openTodosCount: Math.max(0, l.openTodosCount - 1) }
              : l
          )
        );
      }
      setConfirmDeleteTodoId(null);
      showToast(`Deleted ${todo.code}`);
    } catch {
      showToast('Network error deleting to-do.', 'error');
    } finally {
      setBusyTodoId(null);
    }
  }

  async function handleDeleteLog(log: GlobalFollowUpLogDTO) {
    setDeletingLogId(log.id);
    try {
      const res = await fetch(`/api/clients/${log.clientId}/follow-ups/${log.id}`, {
        method: 'DELETE',
      });
      if (!res.ok) {
        showToast('Unable to delete log.', 'error');
        return;
      }
      setLogs((prev) => prev.filter((l) => l.id !== log.id));
      setConfirmDeleteLogId(null);
      showToast('Follow-up log deleted.');
    } catch {
      showToast('Network error deleting log.', 'error');
    } finally {
      setDeletingLogId(null);
    }
  }

  function clearFilters() {
    setSearch('');
    setCallerFilter('all');
    setStageFilter('all');
    setUrgencyFilter('all');
    setLogOutcomeFilter('all');
    setPage(1);
  }

  return (
    <div className="flex flex-col lg:h-screen lg:max-h-screen lg:overflow-hidden">
      <PageHeader
        title="Follow-Up Desk"
        subtitle="Manage all lead follow-ups, TODO-### action items, and call logs in one place."
        actions={
          <div className="flex items-center gap-gutter-sm">
            <Link
              href={`${baseClientsPath}?clientType=LEAD`}
              className="inline-flex items-center gap-1.5 px-gutter-md py-1.5 rounded border border-outline-variant bg-surface text-on-surface hover:bg-surface-container-low font-label text-label-lg"
            >
              <span>Leads Directory</span>
            </Link>
            <Button
              size="sm"
              onClick={() => {
                switchTab('todos');
              }}
            >
              <Plus className="w-4 h-4" aria-hidden="true" />
              <span>New Lead To-Do</span>
            </Button>
          </div>
        }
      />

      <main className="flex-1 overflow-y-auto p-gutter-lg lg:p-gutter-xl space-y-gutter-lg">
        {/* 4 Clickable KPI Cards */}
        <section className="grid grid-cols-2 lg:grid-cols-4 gap-gutter-md">
          <button
            type="button"
            onClick={() => {
              switchTab('queue');
              setUrgencyFilter((prev) => (prev === 'overdue' ? 'all' : 'overdue'));
            }}
            className={cn(
              'text-left rounded-lg border bg-surface p-gutter-md transition-colors',
              activeTab === 'queue' && urgencyFilter === 'overdue'
                ? 'border-error ring-1 ring-error'
                : 'border-outline-variant hover:border-error/60'
            )}
          >
            <span className="font-label text-label-md text-on-surface-variant">Overdue Leads</span>
            <p
              className={cn(
                'mt-1 font-headline text-headline-lg tabular-nums',
                kpis.overdue > 0 ? 'text-error' : 'text-on-surface'
              )}
            >
              {kpis.overdue}
            </p>
          </button>

          <button
            type="button"
            onClick={() => {
              switchTab('queue');
              setUrgencyFilter((prev) => (prev === 'today' ? 'all' : 'today'));
            }}
            className={cn(
              'text-left rounded-lg border bg-surface p-gutter-md transition-colors',
              activeTab === 'queue' && urgencyFilter === 'today'
                ? 'border-warning ring-1 ring-warning'
                : 'border-outline-variant hover:border-warning/60'
            )}
          >
            <span className="font-label text-label-md text-on-surface-variant">Due Today</span>
            <p className="mt-1 font-headline text-headline-lg tabular-nums text-on-warning-container">
              {kpis.today}
            </p>
          </button>

          <button
            type="button"
            onClick={() => {
              switchTab('queue');
              setUrgencyFilter((prev) => (prev === 'upcoming' ? 'all' : 'upcoming'));
            }}
            className={cn(
              'text-left rounded-lg border bg-surface p-gutter-md transition-colors',
              activeTab === 'queue' && urgencyFilter === 'upcoming'
                ? 'border-primary ring-1 ring-primary'
                : 'border-outline-variant hover:border-primary/60'
            )}
          >
            <span className="font-label text-label-md text-on-surface-variant">Upcoming</span>
            <p className="mt-1 font-headline text-headline-lg tabular-nums text-on-surface">
              {kpis.upcoming}
            </p>
          </button>

          <button
            type="button"
            onClick={() => {
              switchTab('todos');
              setTodoStatusFilter('open');
              setUrgencyFilter('all');
            }}
            className={cn(
              'text-left rounded-lg border bg-surface p-gutter-md transition-colors',
              activeTab === 'todos'
                ? 'border-primary ring-1 ring-primary'
                : 'border-outline-variant hover:border-primary/60'
            )}
          >
            <span className="font-label text-label-md text-on-surface-variant">
              Open Lead To-Dos
            </span>
            <p className="mt-1 font-headline text-headline-lg tabular-nums text-primary">
              {kpis.openTodosCount}
            </p>
          </button>
        </section>

        {/* Urgent Due To-Dos Strip on Queue View */}
        {activeTab === 'queue' && kpis.urgentTodos.length > 0 && (
          <section className="rounded-lg border border-warning/40 bg-warning-container/25 px-gutter-md py-2.5 flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap items-center gap-2 min-w-0">
              <ListTodo className="w-4 h-4 text-on-warning-container shrink-0" aria-hidden="true" />
              <span className="font-label text-label-md text-on-surface">
                {kpis.urgentTodos.length} Lead To-Do
                {kpis.urgentTodos.length === 1 ? '' : 's'} overdue or due today:
              </span>
              <div className="flex flex-wrap items-center gap-1.5">
                {kpis.urgentTodos.slice(0, 3).map((td) => (
                  <Link
                    key={td.id}
                    href={`${baseClientsPath}/${td.clientId}`}
                    className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-surface border border-outline-variant font-body text-body-sm text-on-surface hover:border-primary"
                  >
                    <span className="font-mono text-[11px] text-primary">{td.code}</span>
                    <span className="truncate max-w-[180px]">{td.title}</span>
                  </Link>
                ))}
              </div>
            </div>
            <button
              type="button"
              onClick={() => {
                switchTab('todos');
                setTodoStatusFilter('open');
              }}
              className="font-label text-label-md text-primary hover:underline shrink-0"
            >
              Open All To-Dos →
            </button>
          </section>
        )}

        {/* Main Card: Tabs + Shared Filter Bar + Content */}
        <section className="rounded-lg border border-outline-variant bg-surface overflow-hidden">
          <div className="px-gutter-lg pt-2 border-b border-outline-variant bg-surface-container-low flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-gutter-lg overflow-x-auto">
              {(
                [
                  {
                    key: 'queue' as const,
                    label: 'Follow-Up Queue',
                    count: filteredLeads.length,
                    icon: <CalendarClock className="w-4 h-4" />,
                  },
                  {
                    key: 'todos' as const,
                    label: 'All To-Dos',
                    count: filteredTodos.length,
                    icon: <ListTodo className="w-4 h-4" />,
                  },
                  {
                    key: 'logs' as const,
                    label: 'Call History',
                    count: filteredLogs.length,
                    icon: <History className="w-4 h-4" />,
                  },
                ] satisfies Array<{
                  key: DeskTab;
                  label: string;
                  count: number;
                  icon: React.ReactNode;
                }>
              ).map((tab) => {
                const active = activeTab === tab.key;
                return (
                  <button
                    key={tab.key}
                    type="button"
                    onClick={() => switchTab(tab.key)}
                    className={cn(
                      'py-2.5 border-b-2 inline-flex items-center gap-1.5 font-label text-label-lg whitespace-nowrap transition-colors',
                      active
                        ? 'border-primary text-primary'
                        : 'border-transparent text-on-surface-variant hover:text-on-surface'
                    )}
                  >
                    {tab.icon}
                    <span>{tab.label}</span>
                    <span className="px-1.5 py-0.2 rounded-full bg-surface border border-outline-variant font-label text-label-sm tabular-nums">
                      {tab.count}
                    </span>
                  </button>
                );
              })}
            </div>

            <div className="inline-flex rounded border border-outline-variant bg-surface p-0.5 mb-2 sm:mb-0">
              <button
                type="button"
                onClick={() => {
                  setScopeMine(false);
                  setPage(1);
                }}
                className={cn(
                  'px-2.5 py-0.5 rounded font-label text-label-sm transition-colors',
                  !scopeMine ? 'bg-primary text-on-primary' : 'text-on-surface-variant'
                )}
              >
                All Team
              </button>
              <button
                type="button"
                onClick={() => {
                  setScopeMine(true);
                  setPage(1);
                }}
                className={cn(
                  'px-2.5 py-0.5 rounded font-label text-label-sm transition-colors',
                  scopeMine ? 'bg-primary text-on-primary' : 'text-on-surface-variant'
                )}
              >
                Mine
              </button>
            </div>
          </div>

          {/* Shared Filter Toolbar */}
          <div className="px-gutter-lg py-2.5 border-b border-outline-variant bg-surface-container-low/50 flex flex-wrap items-center gap-2">
            <div className="relative flex-1 min-w-[210px] max-w-sm">
              <Search
                className="w-4 h-4 text-outline absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none"
                aria-hidden="true"
              />
              <Input
                type="search"
                controlSize="sm"
                value={search}
                onChange={(e) => {
                  setSearch(e.target.value);
                  setPage(1);
                }}
                placeholder="Search NGO, contact, mobile, TODO-###..."
                className="pl-8"
              />
            </div>

            {!scopeMine && (
              <select
                aria-label="Filter by caller"
                value={callerFilter}
                onChange={(e) => {
                  setCallerFilter(e.target.value);
                  setPage(1);
                }}
                className="px-2.5 py-1.5 rounded border border-outline-variant bg-surface font-label text-label-md text-on-surface"
              >
                <option value="all">Caller: All</option>
                {activeTab !== 'logs' && <option value="unassigned">Unassigned</option>}
                {initialData.employees.map((emp) => (
                  <option key={emp.id} value={emp.id}>
                    {emp.name}
                  </option>
                ))}
              </select>
            )}

            <select
              aria-label="Filter by lead stage"
              value={stageFilter}
              onChange={(e) => {
                setStageFilter(e.target.value as 'all' | LeadStage);
                setPage(1);
              }}
              className="px-2.5 py-1.5 rounded border border-outline-variant bg-surface font-label text-label-md text-on-surface"
            >
              <option value="all">Stage: All</option>
              {LEAD_STAGES.map((st) => (
                <option key={st} value={st}>
                  {LEAD_STAGE_LABELS[st]}
                </option>
              ))}
            </select>

            {activeTab !== 'logs' && (
              <select
                aria-label="Filter by due window"
                value={urgencyFilter}
                onChange={(e) => {
                  setUrgencyFilter(e.target.value as UrgencyFilter);
                  setPage(1);
                }}
                className="px-2.5 py-1.5 rounded border border-outline-variant bg-surface font-label text-label-md text-on-surface"
              >
                <option value="all">Schedule: All</option>
                <option value="overdue">Overdue</option>
                <option value="today">Due Today</option>
                <option value="upcoming">Upcoming</option>
              </select>
            )}

            {activeTab === 'todos' && (
              <select
                aria-label="Filter to-do status"
                value={todoStatusFilter}
                onChange={(e) => {
                  setTodoStatusFilter(e.target.value as 'open' | 'done' | 'all');
                  setPage(1);
                }}
                className="px-2.5 py-1.5 rounded border border-outline-variant bg-surface font-label text-label-md text-on-surface"
              >
                <option value="open">Open To-Dos</option>
                <option value="done">Completed To-Dos</option>
                <option value="all">All To-Dos</option>
              </select>
            )}

            {activeTab === 'logs' && (
              <select
                aria-label="Filter by call outcome"
                value={logOutcomeFilter}
                onChange={(e) => {
                  setLogOutcomeFilter(e.target.value as 'all' | FollowUpOutcome);
                  setPage(1);
                }}
                className="px-2.5 py-1.5 rounded border border-outline-variant bg-surface font-label text-label-md text-on-surface"
              >
                <option value="all">Outcome: All</option>
                {FOLLOWUP_OUTCOMES.map((out) => (
                  <option key={out} value={out}>
                    {FOLLOWUP_OUTCOME_LABELS[out]}
                  </option>
                ))}
              </select>
            )}

            {(search ||
              callerFilter !== 'all' ||
              stageFilter !== 'all' ||
              urgencyFilter !== 'all' ||
              logOutcomeFilter !== 'all') && (
              <button
                type="button"
                onClick={clearFilters}
                className="font-label text-label-md text-primary hover:underline px-1"
              >
                Clear
              </button>
            )}
          </div>

          {/* TAB 1: Follow-Up Queue */}
          {activeTab === 'queue' && (
            <div>
              {pagedLeads.length === 0 ? (
                <div className="p-gutter-xl text-center space-y-1.5">
                  <p className="font-headline text-headline-sm text-on-surface">
                    No active follow-ups match these filters
                  </p>
                  <p className="font-body text-body-md text-on-surface-variant">
                    Schedule a follow-up date, set a stage, or add a TODO-### on any lead in the{' '}
                    <Link
                      href={`${baseClientsPath}?clientType=LEAD`}
                      className="text-primary hover:underline"
                    >
                      Leads Directory
                    </Link>
                    .
                  </p>
                </div>
              ) : (
                <ul className="divide-y divide-outline-variant">
                  {pagedLeads.map((lead) => {
                    const displayName = lead.name || lead.contactPerson || lead.phone || 'Lead';
                    const st = getFollowUpState(lead.leadFollowUpDate, todayIst);
                    const waRecipients = getWhatsAppRecipients(lead);
                    const waMsg = `Hello ${displayName}, following up from NGOJankari regarding your inquiry.`;
                    const busy = busyLeadId === lead.id;

                    return (
                      <li key={lead.id} className="p-gutter-md lg:px-gutter-lg space-y-2">
                        <div className="flex flex-wrap items-start justify-between gap-2">
                          <div className="min-w-0 space-y-0.5">
                            <div className="flex flex-wrap items-center gap-1.5">
                              <Link
                                href={`${baseClientsPath}/${lead.id}`}
                                className="font-label text-label-lg text-on-surface hover:text-primary"
                              >
                                {displayName}
                              </Link>
                              {st === 'overdue' && (
                                <span className="px-1.5 py-0.2 rounded bg-error-container text-on-error-container font-label text-[11px]">
                                  Overdue
                                </span>
                              )}
                              {st === 'today' && (
                                <span className="px-1.5 py-0.2 rounded bg-warning-container text-on-warning-container font-label text-[11px]">
                                  Today
                                </span>
                              )}
                              {lead.openTodosCount > 0 && (
                                <span className="px-1.5 py-0.2 rounded bg-primary-container text-on-primary-container font-mono text-[11px]">
                                  {lead.openTodosCount} TODO
                                </span>
                              )}
                            </div>

                            <p className="font-body text-body-sm text-on-surface-variant">
                              {[
                                lead.contactPerson && lead.name ? lead.contactPerson : '',
                                lead.phone,
                                lead.city,
                              ]
                                .filter(Boolean)
                                .join(' · ') || 'No contact info'}
                            </p>
                          </div>

                          {/* Inline Controls: Stage, Caller, Next Follow-Up Date */}
                          <div className="flex flex-wrap items-center gap-1.5">
                            <select
                              aria-label={`Stage for ${displayName}`}
                              disabled={busy}
                              value={lead.leadStage}
                              onChange={(e) =>
                                patchLead(
                                  lead.id,
                                  { leadStage: e.target.value },
                                  `Updated stage to ${
                                    LEAD_STAGE_LABELS[e.target.value as LeadStage]
                                  }`
                                )
                              }
                              className="px-2 py-1 rounded border border-outline-variant bg-surface font-label text-label-sm text-on-surface"
                            >
                              {LEAD_STAGES.map((stage) => (
                                <option key={stage} value={stage}>
                                  {LEAD_STAGE_LABELS[stage]}
                                </option>
                              ))}
                            </select>

                            <select
                              aria-label={`Caller for ${displayName}`}
                              disabled={busy}
                              value={lead.leadOwnerId || ''}
                              onChange={(e) =>
                                patchLead(
                                  lead.id,
                                  { leadOwnerId: e.target.value || null },
                                  e.target.value ? 'Caller updated.' : 'Caller unassigned.'
                                )
                              }
                              className="px-2 py-1 rounded border border-outline-variant bg-surface font-label text-label-sm text-on-surface max-w-[140px]"
                            >
                              <option value="">Unassigned</option>
                              {initialData.employees.map((emp) => (
                                <option key={emp.id} value={emp.id}>
                                  {emp.name}
                                </option>
                              ))}
                            </select>

                            <input
                              type="date"
                              aria-label={`Follow-up date for ${displayName}`}
                              disabled={busy}
                              value={
                                lead.leadFollowUpDate ? lead.leadFollowUpDate.slice(0, 10) : ''
                              }
                              onChange={(e) =>
                                patchLead(
                                  lead.id,
                                  { leadFollowUpDate: e.target.value || null },
                                  e.target.value
                                    ? 'Follow-up date updated.'
                                    : 'Follow-up date cleared.'
                                )
                              }
                              className="px-2 py-1 rounded border border-outline-variant bg-surface font-body text-body-sm text-on-surface tabular-nums"
                            />
                          </div>
                        </div>

                        <div className="flex flex-wrap items-center gap-1.5">
                          {lead.phone && (
                            <a
                              href={`tel:${lead.phone.replace(/\s+/g, '')}`}
                              className="inline-flex items-center gap-1 px-2 py-0.5 rounded border border-outline-variant bg-surface hover:border-primary font-label text-label-sm text-on-surface"
                            >
                              <Phone className="w-3 h-3 text-primary" aria-hidden="true" />
                              <span>Call</span>
                            </a>
                          )}
                          {waRecipients.length > 0 && (
                            <button
                              type="button"
                              onClick={() =>
                                openWhatsAppWithPicker({
                                  clientName: displayName,
                                  contacts: lead,
                                  message: waMsg,
                                  title: `WhatsApp · ${displayName}`,
                                })
                              }
                              className="inline-flex items-center gap-1 px-2 py-0.5 rounded border border-success bg-success-container text-on-success-container hover:bg-success hover:text-on-success font-label text-label-sm transition-colors"
                            >
                              <WhatsAppIcon className="w-3 h-3" />
                              <span>WhatsApp</span>
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={() => {
                              setInlineTodoLeadId(null);
                              setLoggingLeadId(loggingLeadId === lead.id ? null : lead.id);
                              setLogChannel('CALL');
                              setLogOutcome('CONNECTED');
                              setLogStage(lead.leadStage);
                              setLogNextDate('');
                              setLogNote('');
                            }}
                            className="inline-flex items-center gap-1 px-2 py-0.5 rounded border border-outline-variant bg-surface hover:border-primary font-label text-label-sm text-on-surface"
                          >
                            <PhoneCall className="w-3 h-3" aria-hidden="true" />
                            <span>Log Call</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              setLoggingLeadId(null);
                              setInlineTodoLeadId(inlineTodoLeadId === lead.id ? null : lead.id);
                              setInlineTodoTitle('');
                              setInlineTodoDueDate('');
                            }}
                            className="inline-flex items-center gap-1 px-2 py-0.5 rounded border border-outline-variant bg-surface hover:border-primary font-label text-label-sm text-on-surface"
                          >
                            <ListTodo className="w-3 h-3" aria-hidden="true" />
                            <span>+ To-Do</span>
                          </button>
                          <Link
                            href={`/tasks/new?clientId=${lead.id}`}
                            className="inline-flex items-center gap-1 px-2 py-0.5 rounded border border-primary/40 bg-primary-container/40 text-primary hover:bg-primary hover:text-on-primary font-label text-label-sm transition-colors"
                          >
                            <Plus className="w-3 h-3" aria-hidden="true" />
                            <span>Create Task</span>
                          </Link>
                        </div>

                        {/* Inline Call Logger */}
                        {loggingLeadId === lead.id && (
                          <div className="rounded border border-outline-variant bg-surface-container-low p-2.5 space-y-2">
                            <div className="grid grid-cols-1 sm:grid-cols-4 gap-2">
                              <select
                                aria-label="Channel"
                                value={logChannel}
                                onChange={(e) => setLogChannel(e.target.value as FollowUpChannel)}
                                className="px-2 py-1 rounded border border-outline-variant bg-surface font-body text-body-sm"
                              >
                                {FOLLOWUP_CHANNELS.map((ch) => (
                                  <option key={ch} value={ch}>
                                    {FOLLOWUP_CHANNEL_LABELS[ch]}
                                  </option>
                                ))}
                              </select>
                              <select
                                aria-label="Outcome"
                                value={logOutcome}
                                onChange={(e) => {
                                  const next = e.target.value as FollowUpOutcome;
                                  setLogOutcome(next);
                                  if (next === 'NOT_INTERESTED') setLogStage('COLD');
                                  else if (next === 'QUOTED') setLogStage('QUOTED');
                                  else if (next === 'CALL_BACK') setLogStage('FOLLOW_UP');
                                }}
                                className="px-2 py-1 rounded border border-outline-variant bg-surface font-body text-body-sm"
                              >
                                {FOLLOWUP_OUTCOMES.map((out) => (
                                  <option key={out} value={out}>
                                    {FOLLOWUP_OUTCOME_LABELS[out]}
                                  </option>
                                ))}
                              </select>
                              <select
                                aria-label="Next Stage"
                                value={logStage}
                                onChange={(e) => setLogStage(e.target.value as LeadStage | '')}
                                className="px-2 py-1 rounded border border-outline-variant bg-surface font-body text-body-sm"
                              >
                                {LEAD_STAGES.map((stOpt) => (
                                  <option key={stOpt} value={stOpt}>
                                    {LEAD_STAGE_LABELS[stOpt]}
                                  </option>
                                ))}
                              </select>
                              <input
                                type="date"
                                aria-label="Next follow-up date"
                                value={logNextDate}
                                onChange={(e) => setLogNextDate(e.target.value)}
                                className="px-2 py-1 rounded border border-outline-variant bg-surface font-body text-body-sm tabular-nums"
                              />
                            </div>
                            <div className="flex gap-2">
                              <input
                                type="text"
                                value={logNote}
                                onChange={(e) => setLogNote(e.target.value)}
                                placeholder="Call notes..."
                                className="flex-1 px-2.5 py-1 rounded border border-outline-variant bg-surface font-body text-body-sm"
                              />
                              <Button
                                type="button"
                                size="sm"
                                loading={busy}
                                onClick={() => submitCallLog(lead)}
                              >
                                Save Log
                              </Button>
                            </div>
                          </div>
                        )}

                        {/* Inline Quick + To-Do */}
                        {inlineTodoLeadId === lead.id && (
                          <div className="rounded border border-outline-variant bg-surface-container-low p-2.5 flex flex-wrap items-center gap-2">
                            <input
                              type="text"
                              value={inlineTodoTitle}
                              onChange={(e) => setInlineTodoTitle(e.target.value)}
                              placeholder="To-do title (e.g. Send 12A fee quote)..."
                              className="flex-1 min-w-[200px] px-2.5 py-1 rounded border border-outline-variant bg-surface font-body text-body-sm"
                            />
                            <input
                              type="date"
                              value={inlineTodoDueDate}
                              onChange={(e) => setInlineTodoDueDate(e.target.value)}
                              className="px-2 py-1 rounded border border-outline-variant bg-surface font-body text-body-sm tabular-nums"
                            />
                            <Button
                              type="button"
                              size="sm"
                              loading={addingTodo}
                              onClick={() =>
                                submitTodo({
                                  clientId: lead.id,
                                  title: inlineTodoTitle,
                                  dueDate: inlineTodoDueDate,
                                  assignedToId: currentUserId,
                                  onDone: () => {
                                    setInlineTodoLeadId(null);
                                    setInlineTodoTitle('');
                                    setInlineTodoDueDate('');
                                  },
                                })
                              }
                            >
                              Add TODO
                            </Button>
                          </div>
                        )}
                      </li>
                    );
                  })}
                </ul>
              )}
            </div>
          )}

          {/* TAB 2: Global All Lead To-Dos (TODO-###) */}
          {activeTab === 'todos' && (
            <div>
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  void submitTodo({
                    clientId: newTodoClientId,
                    title: newTodoTitle,
                    dueDate: newTodoDueDate,
                    assignedToId: newTodoAssignee,
                    onDone: () => {
                      setNewTodoTitle('');
                      setNewTodoDueDate('');
                    },
                  });
                }}
                className="p-gutter-md lg:px-gutter-lg border-b border-outline-variant bg-surface-container-low/40 grid grid-cols-1 sm:grid-cols-12 gap-2 items-center"
              >
                <div className="sm:col-span-3">
                  <Select
                    aria-label="Select lead for to-do"
                    value={newTodoClientId}
                    onChange={(e) => setNewTodoClientId(e.target.value)}
                    className="py-1.5 text-body-sm"
                  >
                    <option value="">Select Lead...</option>
                    {initialData.leadPickerOptions.map((opt) => (
                      <option key={opt.id} value={opt.id}>
                        {opt.label}
                      </option>
                    ))}
                  </Select>
                </div>
                <div className="sm:col-span-4">
                  <Input
                    type="text"
                    value={newTodoTitle}
                    onChange={(e) => setNewTodoTitle(e.target.value)}
                    placeholder="Action item (e.g. Call after 5 PM)..."
                    className="py-1.5 text-body-sm"
                  />
                </div>
                <div className="sm:col-span-2">
                  <Input
                    type="date"
                    aria-label="Due date"
                    value={newTodoDueDate}
                    onChange={(e) => setNewTodoDueDate(e.target.value)}
                    className="py-1.5 text-body-sm"
                  />
                </div>
                <div className="sm:col-span-2">
                  <Select
                    aria-label="Assign to"
                    value={newTodoAssignee}
                    onChange={(e) => setNewTodoAssignee(e.target.value)}
                    className="py-1.5 text-body-sm"
                  >
                    <option value="">Unassigned</option>
                    {initialData.employees.map((emp) => (
                      <option key={emp.id} value={emp.id}>
                        {emp.name}
                      </option>
                    ))}
                  </Select>
                </div>
                <div className="sm:col-span-1">
                  <Button type="submit" size="sm" loading={addingTodo} className="w-full">
                    Add
                  </Button>
                </div>
              </form>

              {pagedTodos.length === 0 ? (
                <p className="p-gutter-xl text-center font-body text-body-md text-on-surface-variant">
                  No lead to-dos match these filters.
                </p>
              ) : (
                <ul className="divide-y divide-outline-variant">
                  {pagedTodos.map((td) => {
                    const st = td.isDone ? 'none' : getFollowUpState(td.dueDate, todayIst);
                    const busy = busyTodoId === td.id;
                    const confirming = confirmDeleteTodoId === td.id;

                    return (
                      <li
                        key={td.id}
                        className="p-gutter-md lg:px-gutter-lg flex items-start justify-between gap-2"
                      >
                        <div className="flex items-start gap-2.5 min-w-0">
                          <button
                            type="button"
                            disabled={busy}
                            onClick={() => handleToggleTodo(td)}
                            aria-label={td.isDone ? `Mark ${td.code} open` : `Complete ${td.code}`}
                            className="mt-0.5 shrink-0"
                          >
                            {td.isDone ? (
                              <CheckCircle2 className="w-4 h-4 text-success" />
                            ) : (
                              <Circle className="w-4 h-4 text-outline hover:text-primary" />
                            )}
                          </button>
                          <div className="min-w-0 space-y-1">
                            <div className="flex flex-wrap items-center gap-1.5">
                              <span className="px-1.5 py-0.2 rounded bg-surface-container border border-outline-variant font-mono text-[11px] text-on-surface-variant">
                                {td.code}
                              </span>
                              <span
                                className={cn(
                                  'font-body text-body-md',
                                  td.isDone ? 'line-through text-outline' : 'text-on-surface'
                                )}
                              >
                                {td.title}
                              </span>
                            </div>
                            <div className="flex flex-wrap items-center gap-2 font-body text-body-sm text-outline">
                              <Link
                                href={`${baseClientsPath}/${td.clientId}`}
                                className="font-label text-primary hover:underline"
                              >
                                {td.clientName}
                              </Link>
                              {td.dueDate && (
                                <span
                                  className={cn(
                                    'px-1.5 py-0.2 rounded font-label text-[11px] tabular-nums',
                                    st === 'overdue'
                                      ? 'bg-error-container text-on-error-container'
                                      : st === 'today'
                                        ? 'bg-warning-container text-on-warning-container'
                                        : 'bg-surface-container text-on-surface-variant'
                                  )}
                                >
                                  {st === 'overdue'
                                    ? `Overdue · ${formatUtcDate(td.dueDate)}`
                                    : st === 'today'
                                      ? 'Due Today'
                                      : `Due ${formatUtcDate(td.dueDate)}`}
                                </span>
                              )}
                              {td.assignedToName && (
                                <span className="inline-flex items-center gap-1">
                                  <UserCheck className="w-3 h-3" aria-hidden="true" />
                                  {td.assignedToName}
                                </span>
                              )}
                              {td.isDone && td.completedByName && (
                                <span>· Done by {td.completedByName}</span>
                              )}
                            </div>
                          </div>
                        </div>

                        <div className="flex items-center gap-1 shrink-0">
                          {confirming ? (
                            <>
                              <button
                                type="button"
                                disabled={busy}
                                onClick={() => handleDeleteTodo(td)}
                                className="px-2 py-0.5 rounded bg-error text-on-error font-label text-[11px]"
                              >
                                Delete
                              </button>
                              <button
                                type="button"
                                disabled={busy}
                                onClick={() => setConfirmDeleteTodoId(null)}
                                className="px-2 py-0.5 rounded border border-outline-variant font-label text-[11px]"
                              >
                                Cancel
                              </button>
                            </>
                          ) : (
                            <button
                              type="button"
                              disabled={busy}
                              onClick={() => setConfirmDeleteTodoId(td.id)}
                              aria-label={`Delete ${td.code}`}
                              className="p-1 rounded text-outline hover:text-error hover:bg-error-container/30"
                            >
                              <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                            </button>
                          )}
                        </div>
                      </li>
                    );
                  })}
                </ul>
              )}
            </div>
          )}

          {/* TAB 3: Call & Follow-Up History */}
          {activeTab === 'logs' && (
            <div>
              {pagedLogs.length === 0 ? (
                <p className="p-gutter-xl text-center font-body text-body-md text-on-surface-variant">
                  No follow-up calls or messages logged yet.
                </p>
              ) : (
                <ul className="divide-y divide-outline-variant">
                  {pagedLogs.map((log) => {
                    const confirming = confirmDeleteLogId === log.id;
                    const deleting = deletingLogId === log.id;
                    return (
                      <li
                        key={log.id}
                        className="p-gutter-md lg:px-gutter-lg flex items-start justify-between gap-2"
                      >
                        <div className="min-w-0 space-y-1">
                          <div className="flex flex-wrap items-center gap-1.5">
                            <Link
                              href={`${baseClientsPath}/${log.clientId}`}
                              className="font-label text-label-md text-primary hover:underline"
                            >
                              {log.clientName}
                            </Link>
                            <span className="px-1.5 py-0.2 rounded bg-surface-container font-label text-[11px] text-on-surface">
                              {FOLLOWUP_CHANNEL_LABELS[log.channel]}
                            </span>
                            <span
                              className={cn(
                                'px-1.5 py-0.2 rounded border font-label text-[11px]',
                                OUTCOME_BADGE[log.outcome]
                              )}
                            >
                              {FOLLOWUP_OUTCOME_LABELS[log.outcome]}
                            </span>
                            <span className="font-label text-label-sm text-on-surface-variant">
                              by {log.loggedByName}
                            </span>
                            <span className="font-body text-body-sm text-outline tabular-nums">
                              · {formatRelativeTime(log.createdAt)}
                            </span>
                          </div>
                          {log.note && (
                            <p className="font-body text-body-sm text-on-surface-variant whitespace-pre-wrap">
                              {log.note}
                            </p>
                          )}
                          {log.nextFollowUpDate && (
                            <p className="inline-flex items-center gap-1 font-body text-body-sm text-primary tabular-nums">
                              <CalendarClock className="w-3 h-3" aria-hidden="true" />
                              <span>Next follow-up: {formatUtcDate(log.nextFollowUpDate)}</span>
                            </p>
                          )}
                        </div>

                        <div className="flex items-center gap-1 shrink-0">
                          {confirming ? (
                            <>
                              <button
                                type="button"
                                disabled={deleting}
                                onClick={() => handleDeleteLog(log)}
                                className="px-2 py-0.5 rounded bg-error text-on-error font-label text-[11px]"
                              >
                                Delete
                              </button>
                              <button
                                type="button"
                                disabled={deleting}
                                onClick={() => setConfirmDeleteLogId(null)}
                                className="px-2 py-0.5 rounded border border-outline-variant font-label text-[11px]"
                              >
                                Cancel
                              </button>
                            </>
                          ) : (
                            <button
                              type="button"
                              disabled={deleting}
                              onClick={() => setConfirmDeleteLogId(log.id)}
                              aria-label="Delete log"
                              className="p-1 rounded text-outline hover:text-error hover:bg-error-container/30"
                            >
                              <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                            </button>
                          )}
                        </div>
                      </li>
                    );
                  })}
                </ul>
              )}
            </div>
          )}

          <PaginationControls
            pagination={{
              page: safePage,
              limit: PAGE_SIZE,
              totalItems: activeListLength,
              totalPages,
            }}
            itemLabel={
              activeTab === 'queue'
                ? 'leads'
                : activeTab === 'todos'
                  ? 'to-dos'
                  : 'logs'
            }
            onPageChange={setPage}
          />
        </section>
      </main>
    </div>
  );
}
