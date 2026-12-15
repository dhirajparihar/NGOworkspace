'use client';

import React, { useEffect, useMemo, useState } from 'react';
import { AppLink as Link } from '@/components/ui/AppLink';
import { CalendarClock, History, ListTodo, Plus, Search } from 'lucide-react';
import { Button } from '@/components/ui/Button';
import { Input } from '@/components/ui/FormControls';
import { PageHeader } from '@/components/ui/PageHeader';
import { PaginationControls } from '@/components/ui/PaginationControls';
import { useToast } from '@/components/ui/Toast';
import {
  getFollowUpState,
  getTodayIstDayString,
} from '@/lib/clients/client-directory-helpers';
import type {
  GlobalFollowUpDeskData,
  GlobalFollowUpLeadDTO,
  GlobalFollowUpLogDTO,
  GlobalLeadTodoDTO,
} from '@/lib/services/lead-followup-service';
import { cn } from '@/lib/utils';
import {
  FOLLOWUP_OUTCOME_LABELS,
  FOLLOWUP_OUTCOMES,
  FollowUpChannel,
  FollowUpOutcome,
  LEAD_STAGE_LABELS,
  LEAD_STAGES,
  LeadStage,
} from '@/models/constants';
import { FollowUpLogsTab } from './follow-ups/FollowUpLogsTab';
import { FollowUpQueueTab } from './follow-ups/FollowUpQueueTab';
import { FollowUpTodosTab } from './follow-ups/FollowUpTodosTab';
import { SelectedLeadOption } from './follow-ups/LeadSearchPicker';

type DeskTab = 'queue' | 'todos' | 'logs';
type UrgencyFilter = 'all' | 'overdue' | 'today' | 'upcoming';

const PAGE_SIZE = 50;
const SCOPE_STORAGE_KEY = 'ngo_followup_scope_mine';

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

  const [busyLeadId, setBusyLeadId] = useState<string | null>(null);
  const [addingTodo, setAddingTodo] = useState(false);
  const [busyTodoId, setBusyTodoId] = useState<string | null>(null);
  const [deletingLogId, setDeletingLogId] = useState<string | null>(null);

  useEffect(() => {
    try {
      if (window.localStorage.getItem(SCOPE_STORAGE_KEY) === '1') {
        setScopeMine(true);
      }
    } catch {
      // Ignore storage access errors.
    }
  }, []);

  function updateScopeMine(next: boolean) {
    setScopeMine(next);
    setPage(1);
    try {
      window.localStorage.setItem(SCOPE_STORAGE_KEY, next ? '1' : '0');
    } catch {
      // Ignore storage access errors.
    }
  }

  const localLeadOptions = useMemo<SelectedLeadOption[]>(
    () =>
      leads.slice(0, 12).map((l) => ({
        id: l.id,
        label:
          l.name && l.contactPerson
            ? `${l.name} (${l.contactPerson})`
            : l.name || l.contactPerson || l.phone || 'Lead',
        clientType: 'LEAD',
      })),
    [leads]
  );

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
    return { overdue, today, upcoming, openTodosCount: openTodos.length, urgentTodos };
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
        if (getFollowUpState(l.leadFollowUpDate, todayIst) !== urgencyFilter) return false;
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
        if (getFollowUpState(t.dueDate, todayIst) !== urgencyFilter) return false;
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

  async function handlePatchLead(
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

  async function handleSubmitCallLog(
    lead: GlobalFollowUpLeadDTO,
    input: {
      channel: FollowUpChannel;
      outcome: FollowUpOutcome;
      leadStage?: LeadStage;
      nextFollowUpDate?: string | null;
      note: string;
    }
  ): Promise<boolean> {
    setBusyLeadId(lead.id);
    try {
      const payload: Record<string, unknown> = {
        channel: input.channel,
        outcome: input.outcome,
        note: input.note.trim(),
      };
      if (input.nextFollowUpDate !== undefined && input.nextFollowUpDate !== null) {
        payload.nextFollowUpDate = input.nextFollowUpDate;
      }
      if (input.leadStage) payload.leadStage = input.leadStage;

      const res = await fetch(`/api/clients/${lead.id}/follow-ups`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });
      const data = await res.json();
      if (!res.ok) {
        showToast(data.error?.message || 'Unable to log call.', 'error');
        return false;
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
                  input.nextFollowUpDate !== undefined && data.leadFollowUpDate
                    ? data.leadFollowUpDate
                    : l.leadFollowUpDate,
                latestLog: {
                  channel: data.log.channel,
                  outcome: data.log.outcome,
                  note: data.log.note,
                  loggedByName: data.log.loggedByName,
                  createdAt: data.log.createdAt,
                },
              }
            : l
        )
      );
      showToast(`Logged follow-up for ${nextDisplay}.`);
      return true;
    } catch {
      showToast('Network error logging follow-up.', 'error');
      return false;
    } finally {
      setBusyLeadId(null);
    }
  }

  async function handleAddTodo(params: {
    clientId: string;
    clientLabel: string;
    clientType: 'CLIENT' | 'LEAD';
    title: string;
    dueDate: string;
    assignedToId: string;
    onDone: () => void;
  }) {
    const cleanTitle = params.title.trim();
    if (!params.clientId) {
      showToast('Please search and select a lead.', 'error');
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
      const leadMatch = leads.find((l) => l.id === params.clientId);
      setTodos((prev) => [
        {
          ...data.todo,
          clientName: leadMatch?.name || leadMatch?.contactPerson || params.clientLabel,
          clientType: params.clientType,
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
      setTodos((prev) => prev.map((t) => (t.id === todo.id ? { ...t, ...data.todo } : t)));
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
            <Button size="sm" onClick={() => switchTab('todos')}>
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

        {/* Urgent Due To-Dos Strip */}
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

        {/* Main Workspace Card */}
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
                onClick={() => updateScopeMine(false)}
                className={cn(
                  'px-2.5 py-0.5 rounded font-label text-label-sm transition-colors',
                  !scopeMine ? 'bg-primary text-on-primary' : 'text-on-surface-variant'
                )}
              >
                All Team
              </button>
              <button
                type="button"
                onClick={() => updateScopeMine(true)}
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

          {activeTab === 'queue' && (
            <FollowUpQueueTab
              leads={pagedLeads}
              todayIst={todayIst}
              baseClientsPath={baseClientsPath}
              currentUserId={currentUserId}
              employees={initialData.employees}
              busyLeadId={busyLeadId}
              addingTodo={addingTodo}
              onPatchLead={handlePatchLead}
              onSubmitCallLog={handleSubmitCallLog}
              onAddTodo={handleAddTodo}
            />
          )}

          {activeTab === 'todos' && (
            <FollowUpTodosTab
              todos={pagedTodos}
              todayIst={todayIst}
              baseClientsPath={baseClientsPath}
              currentUserId={currentUserId}
              employees={initialData.employees}
              localLeadOptions={localLeadOptions}
              addingTodo={addingTodo}
              busyTodoId={busyTodoId}
              onAddTodo={handleAddTodo}
              onToggleTodo={handleToggleTodo}
              onDeleteTodo={handleDeleteTodo}
            />
          )}

          {activeTab === 'logs' && (
            <FollowUpLogsTab
              logs={pagedLogs}
              baseClientsPath={baseClientsPath}
              deletingLogId={deletingLogId}
              onDeleteLog={handleDeleteLog}
            />
          )}

          <PaginationControls
            pagination={{
              page: safePage,
              limit: PAGE_SIZE,
              totalItems: activeListLength,
              totalPages,
            }}
            itemLabel={
              activeTab === 'queue' ? 'leads' : activeTab === 'todos' ? 'to-dos' : 'logs'
            }
            onPageChange={setPage}
          />
        </section>
      </main>
    </div>
  );
}
