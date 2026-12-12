'use client';

import React, { useEffect, useMemo, useState } from 'react';
import { AppLink as Link } from '@/components/ui/AppLink';
import { useRouter } from 'next/navigation';
import * as DropdownMenu from '@radix-ui/react-dropdown-menu';
import {
  ArrowLeftRight,
  Building2,
  Download,
  ExternalLink,
  Hand,
  Kanban,
  List,
  LogOut,
  MoreHorizontal,
  Plus,
  Search,
} from 'lucide-react';
import { Button } from '@/components/ui/Button';
import { PriorityIndicator, StatusBadge } from '@/components/ui/Badge';
import { Input } from '@/components/ui/FormControls';
import { PageHeader } from '@/components/ui/PageHeader';
import { SortableTableHeader } from '@/components/ui/SortableTableHeader';
import { useToast } from '@/components/ui/Toast';
import { QuickServiceOption, TaskQuickModals } from './TaskQuickModals';
import { TaskBoardView } from './TaskBoardView';
import {
  DUE_URGENCY_BADGE_CLASSES,
  TaskSortDirection,
  TaskSortOption,
  TaskViewMode,
  TaskWorkspaceInitialFilters,
  getDefaultTaskSortDirection,
  getDueUrgency,
  getIstTodayKey,
  parseTaskSort,
  parseTaskViewMode,
  sortTasks,
  toIstDateKey,
} from '@/lib/tasks/task-workspace-helpers';
import { fetchJson } from '@/lib/fetch-json';
import {
  cn,
  formatDate,
  getInitials,
  handleRowKeyDown,
  triggerCsvDownload,
} from '@/lib/utils';
import { formatTasksCsv } from '@/lib/utils/task-csv';
import { TASK_STATUS_LABELS, TaskPriority, TaskStatus } from '@/models/constants';

export interface TaskRowDTO {
  id: string;
  code: string;
  clientId: string;
  clientName: string;
  serviceCategoryId?: string;
  serviceName: string;
  ownerId: string | null;
  ownerName: string | null;
  status: TaskStatus;
  priority: TaskPriority;
  progressPercent: number;
  dueDate: string;
  lastUpdatedAt: string;
  latestHandoverNote: {
    authorName: string;
    note: string;
    releasedAt: string;
  } | null;
}

const TASKS_VIEW_STORAGE_KEY = 'ngo_tasks_view_mode';

const INLINE_STATUS_CLASSES: Record<TaskStatus, string> = {
  AVAILABLE: 'bg-success-container text-on-success-container border-transparent',
  IN_PROGRESS: 'bg-info-container text-on-info-container border-transparent',
  AWAITING_CLIENT: 'bg-warning-container text-on-warning-container border-transparent',
  RELEASED: 'bg-warning-container text-on-warning-container border-outline-variant',
  PENDING_APPROVAL: 'bg-primary-container text-on-primary-container border-transparent',
  COMPLETED: 'bg-tertiary-container text-on-tertiary-container border-transparent',
  ARCHIVED: 'bg-surface-container text-on-surface-variant border-outline-variant',
};

export function TaskWorkspaceView({
  mode,
  initialTasks,
  clients,
  services,
  teammates,
  currentUser,
  requireHandoverNote,
  initialScope,
  initialFilters,
  hiddenCompletedCount: initialHiddenCompletedCount = 0,
  includeOlderCompleted: initialIncludeOlderCompleted = false,
}: {
  mode: 'admin' | 'employee';
  initialTasks: TaskRowDTO[];
  clients: Array<{ id: string; name: string }>;
  services: QuickServiceOption[];
  teammates: Array<{ id: string; name: string }>;
  currentUser: { id: string; name: string };
  requireHandoverNote: boolean;
  initialScope?: string;
  initialFilters?: TaskWorkspaceInitialFilters;
  hiddenCompletedCount?: number;
  includeOlderCompleted?: boolean;
}) {
  const router = useRouter();
  const { showToast } = useToast();

  const [tasks, setTasks] = useState<TaskRowDTO[]>(initialTasks);
  useEffect(() => {
    setTasks(initialTasks);
  }, [initialTasks]);

  const [showOlderCompleted, setShowOlderCompleted] = useState<boolean>(
    initialIncludeOlderCompleted
  );
  const [hiddenCompletedCount, setHiddenCompletedCount] = useState<number>(
    initialHiddenCompletedCount
  );
  useEffect(() => {
    setShowOlderCompleted(initialIncludeOlderCompleted);
    setHiddenCompletedCount(initialHiddenCompletedCount);
  }, [initialIncludeOlderCompleted, initialHiddenCompletedCount]);

  const [scope, setScope] = useState<string>(initialFilters?.scope || initialScope || 'all');
  const [search, setSearch] = useState(initialFilters?.q || '');
  const [ownerFilter, setOwnerFilter] = useState<string>(initialFilters?.owner || 'all');
  const [serviceFilter, setServiceFilter] = useState<string>(initialFilters?.service || 'all');
  const initialSort = parseTaskSort(initialFilters?.sort);
  const [sortBy, setSortBy] = useState<TaskSortOption>(initialSort);
  const [sortDir, setSortDir] = useState<TaskSortDirection>(() =>
    getDefaultTaskSortDirection(initialSort)
  );
  const [viewMode, setViewMode] = useState<TaskViewMode>(
    () => parseTaskViewMode(initialFilters?.view) || 'list'
  );
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (parseTaskViewMode(initialFilters?.view)) return;
    try {
      const saved = window.localStorage.getItem(TASKS_VIEW_STORAGE_KEY);
      if (saved === 'list' || saved === 'board') {
        setViewMode(saved);
      }
    } catch {
      // Ignore storage access restrictions.
    }
  }, [initialFilters?.view]);

  function handleViewModeChange(next: TaskViewMode) {
    setViewMode(next);
    try {
      window.localStorage.setItem(TASKS_VIEW_STORAGE_KEY, next);
    } catch {
      // Ignore storage access restrictions.
    }
  }

  useEffect(() => {
    setScope(initialFilters?.scope || initialScope || 'all');
    setSearch(initialFilters?.q || '');
    setOwnerFilter(initialFilters?.owner || 'all');
    setServiceFilter(initialFilters?.service || 'all');
    setSortBy(parseTaskSort(initialFilters?.sort));
  }, [
    initialScope,
    initialFilters?.scope,
    initialFilters?.q,
    initialFilters?.owner,
    initialFilters?.service,
    initialFilters?.sort,
  ]);

  useEffect(() => {
    const params = new URLSearchParams();
    if (scope && scope !== 'all') params.set('scope', scope);
    if (viewMode !== 'list') params.set('view', viewMode);
    if (sortBy !== 'due_asc') params.set('sort', sortBy);
    if (ownerFilter !== 'all') params.set('owner', ownerFilter);
    if (serviceFilter !== 'all') params.set('service', serviceFilter);
    if (search.trim()) params.set('q', search.trim());
    if (showOlderCompleted) params.set('completed', 'all');
    const qs = params.toString();
    const nextUrl = qs ? `${window.location.pathname}?${qs}` : window.location.pathname;
    const currentUrl = window.location.pathname + window.location.search;
    if (nextUrl !== currentUrl) {
      window.history.replaceState(null, '', nextUrl);
    }
  }, [scope, viewMode, sortBy, ownerFilter, serviceFilter, search, showOlderCompleted]);

  useEffect(() => {
    setSelectedIds([]);
  }, [scope, ownerFilter, serviceFilter, search, viewMode]);

  // Release modal
  const [releaseTaskId, setReleaseTaskId] = useState<string | null>(null);
  const [handoverNote, setHandoverNote] = useState('');
  const [handoverErr, setHandoverErr] = useState('');

  useEffect(() => {
    if (releaseTaskId) {
      setHandoverNote('');
      setHandoverErr('');
    }
  }, [releaseTaskId]);

  const [nowMs, setNowMs] = useState<number>(() => Date.now());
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

  const counts = useMemo(() => {
    const mine = tasks.filter((t) => t.ownerId === currentUser.id).length;
    const pool = tasks.filter(
      (t) => !t.ownerId && (t.status === 'AVAILABLE' || t.status === 'RELEASED')
    ).length;
    const released = tasks.filter((t) => t.status === 'RELEASED').length;
    const available = tasks.filter((t) => t.status === 'AVAILABLE').length;
    const inProgress = tasks.filter((t) => t.status === 'IN_PROGRESS').length;
    const awaitingClient = tasks.filter((t) => t.status === 'AWAITING_CLIENT').length;
    const overdue = tasks.filter(
      (t) => getDueUrgency(t.dueDate, t.status, nowMs).tone === 'overdue'
    ).length;
    const actionable = tasks.filter(
      (t) =>
        (t.ownerId === currentUser.id && t.status !== 'COMPLETED') ||
        (!t.ownerId && (t.status === 'AVAILABLE' || t.status === 'RELEASED'))
    ).length;
    return {
      all: tasks.length,
      mine,
      pool,
      released,
      available,
      inProgress,
      awaitingClient,
      overdue,
      actionable,
    };
  }, [tasks, currentUser.id, nowMs]);

  const filteredTasks = useMemo(() => {
    const q = search.trim().toLowerCase();
    const list = tasks.filter((t) => {
      if (scope === 'mine' && t.ownerId !== currentUser.id) return false;
      if (scope === 'pool' && (t.ownerId || !['AVAILABLE', 'RELEASED'].includes(t.status))) {
        return false;
      }
      if (scope === 'released' && t.status !== 'RELEASED') return false;
      if (scope === 'available' && t.status !== 'AVAILABLE') return false;
      if (scope === 'in-progress' && t.status !== 'IN_PROGRESS') return false;
      if (scope === 'awaiting-client' && t.status !== 'AWAITING_CLIENT') return false;
      if (
        scope === 'overdue' &&
        getDueUrgency(t.dueDate, t.status, nowMs).tone !== 'overdue'
      ) {
        return false;
      }
      if (
        scope === 'due-today' &&
        (t.ownerId !== currentUser.id || toIstDateKey(t.dueDate) !== todayKey)
      ) {
        return false;
      }
      if (ownerFilter === 'pool' && t.ownerId !== null) return false;
      if (ownerFilter !== 'all' && ownerFilter !== 'pool' && t.ownerId !== ownerFilter) {
        return false;
      }
      if (serviceFilter !== 'all') {
        const selectedSvc = services.find((s) => s.id === serviceFilter);
        const matchesId = t.serviceCategoryId === serviceFilter;
        const matchesName = selectedSvc ? t.serviceName === selectedSvc.name : false;
        if (!matchesId && !matchesName) return false;
      }
      if (q) {
        const hay =
          `${t.code} ${t.clientName} ${t.serviceName} ${t.ownerName || ''}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });

    return sortTasks(list, sortBy, sortDir);
  }, [
    tasks,
    scope,
    search,
    ownerFilter,
    serviceFilter,
    services,
    sortBy,
    sortDir,
    currentUser.id,
    nowMs,
    todayKey,
  ]);

  function handleColumnSort(col: TaskSortOption) {
    if (sortBy === col) {
      setSortDir((prev) => (prev === 'asc' ? 'desc' : 'asc'));
    } else {
      setSortBy(col);
      setSortDir(getDefaultTaskSortDirection(col));
    }
  }

  const hasActiveFilters =
    scope !== 'all' || search.trim() !== '' || ownerFilter !== 'all' || serviceFilter !== 'all';

  function clearAllFilters() {
    setScope('all');
    setSearch('');
    setOwnerFilter('all');
    setServiceFilter('all');
  }

  function openFullTask(taskId: string) {
    router.push(`/tasks/${taskId}`);
  }

  function handleExportCsv() {
    const csv = formatTasksCsv(
      filteredTasks.map((t) => ({
        code: t.code,
        clientName: t.clientName,
        serviceName: t.serviceName,
        ownerName: t.ownerName || 'Open Pool',
        status: t.status,
        priority: t.priority,
        progressPercent: t.progressPercent,
        dueDate: t.dueDate,
        latestHandoverNote: t.latestHandoverNote
          ? `${t.latestHandoverNote.authorName}: ${t.latestHandoverNote.note}`
          : '',
      }))
    );
    triggerCsvDownload(csv, 'ngo-workspace-tasks.csv');
    showToast(
      `Exported ${filteredTasks.length} task${filteredTasks.length === 1 ? '' : 's'} to CSV.`
    );
  }

  async function refreshTasks(includeAllCompleted = showOlderCompleted) {
    const url = includeAllCompleted ? '/api/tasks?completed=all' : '/api/tasks';
    const data = await fetchJson<{ items?: TaskRowDTO[]; hiddenCompletedCount?: number }>(
      url,
      undefined,
      'Unable to load tasks.'
    );
    setTasks(data.items || []);
    if (typeof data.hiddenCompletedCount === 'number') {
      setHiddenCompletedCount(data.hiddenCompletedCount);
    }
    router.refresh();
  }

  async function toggleOlderCompleted() {
    const next = !showOlderCompleted;
    setBusy(true);
    try {
      await refreshTasks(next);
      setShowOlderCompleted(next);
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Unable to load completed tasks.', 'error');
    } finally {
      setBusy(false);
    }
  }

  async function handlePickUp(taskId: string) {
    const previousTasks = tasks;
    const pickedCode = tasks.find((t) => t.id === taskId)?.code || 'Task';
    setTasks((prev) =>
      prev.map((t) =>
        t.id === taskId
          ? {
              ...t,
              ownerId: currentUser.id,
              ownerName: currentUser.name,
              status: 'IN_PROGRESS',
              lastUpdatedAt: new Date().toISOString(),
            }
          : t
      )
    );
    setBusy(true);
    try {
      const res = await fetch(`/api/tasks/${taskId}/pickup`, { method: 'POST' });
      const data = await res.json();
      if (!res.ok) {
        setTasks(previousTasks);
        showToast(data.error?.message || 'Unable to pick up task.', 'error');
        return;
      }
      showToast(`Picked up ${data.task?.code || pickedCode}`);
      router.refresh();
    } catch {
      setTasks(previousTasks);
      showToast('Network error while picking up task.', 'error');
    } finally {
      setBusy(false);
    }
  }

  async function handleReleaseSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!releaseTaskId) return;
    if (requireHandoverNote && !handoverNote.trim()) {
      setHandoverErr('A handover note is required before releasing this task.');
      return;
    }
    setHandoverErr('');
    setBusy(true);
    try {
      await fetchJson(
        `/api/tasks/${releaseTaskId}/release`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ handoverNote: handoverNote.trim() }),
        },
        'Unable to release task.'
      );
      setReleaseTaskId(null);
      setHandoverNote('');
      showToast('Task released to Open Pool with handover note.');
      await refreshTasks();
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Unable to release task.', 'error');
    } finally {
      setBusy(false);
    }
  }

  async function handleInlineStatus(taskId: string, status: TaskStatus) {
    const previousTasks = tasks;
    setTasks((prev) =>
      prev.map((t) =>
        t.id === taskId
          ? { ...t, status, lastUpdatedAt: new Date().toISOString() }
          : t
      )
    );
    setBusy(true);
    try {
      const res = await fetch(`/api/tasks/${taskId}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ status }),
      });
      const data = await res.json();
      if (!res.ok) {
        setTasks(previousTasks);
        showToast(data.error?.message || 'Status update failed.', 'error');
        return;
      }
      if (data.task?.status && data.task.status !== status) {
        setTasks((prev) =>
          prev.map((t) => (t.id === taskId ? { ...t, status: data.task.status } : t))
        );
      }
      showToast(
        data.task?.status === 'PENDING_APPROVAL'
          ? 'Submitted for admin approval.'
          : 'Status updated.'
      );
      router.refresh();
    } catch {
      setTasks(previousTasks);
      showToast('Network error while updating status.', 'error');
    } finally {
      setBusy(false);
    }
  }

  async function handleBulkAction(
    action: 'REASSIGN' | 'UPDATE_STATUS' | 'RELEASE_TO_POOL',
    payload: { ownerId?: string; status?: TaskStatus }
  ) {
    if (selectedIds.length === 0) return;
    setBusy(true);
    try {
      const data = await fetchJson<{ succeeded: number; failed?: unknown[] }>(
        '/api/tasks/bulk',
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ taskIds: selectedIds, action, ...payload }),
        },
        'Bulk action failed.'
      );
      const failedCount = data.failed?.length || 0;
      showToast(
        failedCount > 0
          ? `Updated ${data.succeeded} task(s); ${failedCount} skipped (check checklist gate).`
          : `Updated ${data.succeeded} task(s).`,
        failedCount > 0 ? 'info' : 'success'
      );
      setSelectedIds([]);
      await refreshTasks();
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Bulk action failed.', 'error');
    } finally {
      setBusy(false);
    }
  }

  const tabs = [
    { key: 'all', label: `All (${counts.all})` },
    { key: 'released', label: `Released (${counts.released})`, dot: 'bg-warning' },
    { key: 'available', label: `Available (${counts.available})` },
    { key: 'mine', label: `My Tasks (${counts.mine})`, dot: 'bg-primary' },
    { key: 'in-progress', label: `In Progress (${counts.inProgress})` },
    { key: 'awaiting-client', label: `Awaiting Client (${counts.awaitingClient})` },
    { key: 'overdue', label: `Overdue (${counts.overdue})`, dot: 'bg-error' },
    ...(scope === 'pool'
      ? [{ key: 'pool', label: `Open Pool (${counts.pool})`, dot: 'bg-warning' }]
      : []),
    ...(scope === 'due-today' ? [{ key: 'due-today', label: 'Due Today', dot: 'bg-error' }] : []),
  ];

  return (
    <>
      <div className="flex flex-col lg:shrink-0 lg:h-screen lg:max-h-screen lg:overflow-hidden">
        <PageHeader
          title="Tasks"
          subtitle={
            <span className="tabular-nums">
              {mode === 'employee'
                ? `${filteredTasks.length} of ${counts.all} deliverables · ${counts.actionable} yours + pool`
                : `${filteredTasks.length} of ${counts.all} deliverable${counts.all === 1 ? '' : 's'}`}
            </span>
          }
          actions={
            <>
              <Button
                type="button"
                variant="secondary"
                onClick={handleExportCsv}
                disabled={filteredTasks.length === 0}
                className="hidden sm:inline-flex"
              >
                <Download className="w-4 h-4 text-on-surface-variant" aria-hidden="true" />
                <span>Export CSV</span>
              </Button>

              <Link
                href="/tasks/new"
                className="inline-flex items-center justify-center gap-gutter-xs rounded font-label whitespace-nowrap px-gutter-md py-1.5 text-label-lg bg-primary text-on-primary border border-primary hover:opacity-90 transition-colors"
              >
                <Plus className="w-4 h-4" aria-hidden="true" />
                <span>Create Task</span>
              </Link>
            </>
          }
        />

        {/* Scope Tabs + List/Board Toggle */}
        <div className="px-gutter-lg lg:px-gutter-xl py-2 border-b border-outline-variant bg-surface-container-low flex flex-wrap items-center justify-between gap-gutter-sm shrink-0">
          <div className="flex items-center gap-gutter-xs overflow-x-auto max-w-full" role="tablist">
            {tabs.map((tab) => (
              <button
                key={tab.key}
                type="button"
                role="tab"
                aria-selected={scope === tab.key}
                onClick={() => setScope(tab.key)}
                className={cn(
                  'shrink-0 whitespace-nowrap px-gutter-sm py-1 rounded font-label text-label-md inline-flex items-center gap-gutter-xs transition-colors',
                  scope === tab.key
                    ? 'bg-surface text-on-surface border border-outline-variant'
                    : 'text-on-surface-variant hover:bg-surface-container'
                )}
              >
                {tab.dot && <span className={cn('w-1.5 h-1.5 rounded-full', tab.dot)} />}
                <span>{tab.label}</span>
              </button>
            ))}
          </div>

          <div
            className="inline-flex rounded border border-outline-variant bg-surface p-0.5 shrink-0"
            role="group"
            aria-label="Tasks view mode"
          >
            <button
              type="button"
              aria-pressed={viewMode === 'list'}
              onClick={() => handleViewModeChange('list')}
              className={cn(
                'inline-flex items-center gap-1 px-2.5 py-1 rounded-sm font-label text-label-md transition-colors',
                viewMode === 'list'
                  ? 'bg-primary text-on-primary'
                  : 'text-on-surface-variant hover:text-on-surface'
              )}
            >
              <List className="w-3.5 h-3.5" aria-hidden="true" />
              <span>List</span>
            </button>
            <button
              type="button"
              aria-pressed={viewMode === 'board'}
              onClick={() => handleViewModeChange('board')}
              className={cn(
                'inline-flex items-center gap-1 px-2.5 py-1 rounded-sm font-label text-label-md transition-colors',
                viewMode === 'board'
                  ? 'bg-primary text-on-primary'
                  : 'text-on-surface-variant hover:text-on-surface'
              )}
            >
              <Kanban className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Board</span>
            </button>
          </div>
        </div>

        {/* Search, Owner, Service & Sort Toolbar */}
        <div className="px-gutter-lg lg:px-gutter-xl py-2 border-b border-outline-variant bg-surface flex flex-wrap items-center justify-between gap-gutter-sm shrink-0">
          <div className="relative w-full sm:w-72 lg:w-80">
            <Search className="w-4 h-4 text-outline absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
            <Input
              type="search"
              controlSize="sm"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search code, task, client, service, owner..."
              aria-label="Search tasks"
              className="pl-8 pr-gutter-sm text-body-md"
            />
          </div>

          <div className="flex flex-wrap items-center gap-gutter-sm">
            <select
              aria-label="Filter by owner"
              value={ownerFilter}
              onChange={(e) => setOwnerFilter(e.target.value)}
              className="pl-gutter-sm pr-7 py-1.5 rounded border border-outline-variant bg-surface text-on-surface font-label text-label-md focus:border-primary focus:ring-1 focus:ring-primary"
            >
              <option value="all">All Owners</option>
              <option value="pool">Open Pool (Unassigned)</option>
              {teammates.map((tm) => (
                <option key={tm.id} value={tm.id}>
                  {tm.id === currentUser.id ? `${tm.name} (Me)` : tm.name}
                </option>
              ))}
            </select>

            <select
              aria-label="Filter by service"
              value={serviceFilter}
              onChange={(e) => setServiceFilter(e.target.value)}
              className="pl-gutter-sm pr-7 py-1.5 rounded border border-outline-variant bg-surface text-on-surface font-label text-label-md focus:border-primary focus:ring-1 focus:ring-primary"
            >
              <option value="all">All Services</option>
              {services.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.name}
                </option>
              ))}
            </select>

            <select
              aria-label="Sort tasks"
              value={sortBy}
              onChange={(e) => {
                const next = e.target.value as TaskSortOption;
                setSortBy(next);
                setSortDir(getDefaultTaskSortDirection(next));
              }}
              className="pl-gutter-sm pr-7 py-1.5 rounded border border-outline-variant bg-surface text-on-surface font-label text-label-md focus:border-primary focus:ring-1 focus:ring-primary"
            >
              <option value="due_asc">Sort: Due Date</option>
              <option value="priority_desc">Sort: Priority</option>
              <option value="service">Sort: Service Type</option>
              <option value="client">Sort: Client</option>
              <option value="owner">Sort: Owner</option>
              <option value="status">Sort: Status</option>
              <option value="progress_asc">Sort: Progress</option>
              <option value="updated_desc">Sort: Recently Updated</option>
            </select>

            {hasActiveFilters && (
              <button
                type="button"
                onClick={clearAllFilters}
                className="font-label text-label-md text-primary hover:underline px-1"
              >
                Clear
              </button>
            )}

            {(hiddenCompletedCount > 0 || showOlderCompleted) && (
              <button
                type="button"
                disabled={busy}
                onClick={toggleOlderCompleted}
                className="px-2 py-1 rounded border border-outline-variant bg-surface-container-low hover:bg-surface-container font-label text-label-sm text-on-surface-variant disabled:opacity-50"
              >
                {showOlderCompleted
                  ? 'Hide older completed (>30d)'
                  : `+${hiddenCompletedCount} older completed`}
              </button>
            )}
          </div>
        </div>

        {/* Bulk Actions Bar */}
        {selectedIds.length > 0 && viewMode === 'list' && (
          <div className="px-gutter-lg lg:px-gutter-xl py-gutter-xs border-b border-outline-variant bg-primary-container/35 flex flex-wrap items-center justify-between gap-gutter-sm shrink-0">
            <div className="flex items-center gap-gutter-sm">
              <span className="font-label text-label-md text-primary tabular-nums">
                {selectedIds.length} selected
              </span>
              <button
                type="button"
                onClick={() => setSelectedIds([])}
                className="font-label text-label-md text-on-surface-variant hover:text-on-surface underline"
              >
                Clear
              </button>
            </div>
            <div className="flex flex-wrap items-center gap-gutter-sm">
              <select
                value=""
                disabled={busy}
                onChange={(e) => {
                  if (e.target.value) handleBulkAction('REASSIGN', { ownerId: e.target.value });
                }}
                className="px-gutter-sm py-1 rounded border border-outline-variant bg-surface text-on-surface font-label text-label-md"
              >
                <option value="" disabled>
                  Reassign owner...
                </option>
                {teammates.map((tm) => (
                  <option key={tm.id} value={tm.id}>
                    {tm.name}
                  </option>
                ))}
              </select>

              <select
                value=""
                disabled={busy}
                onChange={(e) => {
                  if (e.target.value) {
                    handleBulkAction('UPDATE_STATUS', { status: e.target.value as TaskStatus });
                  }
                }}
                className="px-gutter-sm py-1 rounded border border-outline-variant bg-surface text-on-surface font-label text-label-md"
              >
                <option value="" disabled>
                  Update status...
                </option>
                <option value="IN_PROGRESS">In Progress</option>
                <option value="AWAITING_CLIENT">Awaiting Client</option>
                <option value="COMPLETED">Completed</option>
              </select>

              <Button
                variant="secondary"
                size="sm"
                disabled={busy}
                onClick={() => handleBulkAction('RELEASE_TO_POOL', {})}
              >
                <ArrowLeftRight className="w-3.5 h-3.5" />
                <span>Release to Pool</span>
              </Button>
            </div>
          </div>
        )}

        {/* Full-Width Scrollable List or Kanban Board */}
        <main className="flex-1 min-h-0 min-w-0 overflow-auto bg-surface">
          {filteredTasks.length === 0 ? (
            <div className="p-section text-center space-y-gutter-md max-w-md mx-auto">
              <p className="font-headline text-headline-sm text-on-surface">
                No tasks match these filters
              </p>
              <p className="font-body text-body-md text-on-surface-variant">
                Clear filters or create a new deliverable to get started.
              </p>
              <div className="flex justify-center gap-gutter-sm">
                <Button variant="secondary" onClick={clearAllFilters}>
                  Clear filters
                </Button>
                {clients.length > 0 && (
                  <Link
                    href="/tasks/new"
                    className="inline-flex items-center justify-center gap-gutter-xs rounded font-label whitespace-nowrap px-gutter-md py-1.5 text-label-lg bg-primary text-on-primary border border-primary hover:opacity-90 transition-colors"
                  >
                    <Plus className="w-4 h-4" aria-hidden="true" />
                    <span>Create Task</span>
                  </Link>
                )}
              </div>
            </div>
          ) : viewMode === 'board' ? (
            <TaskBoardView
              tasks={filteredTasks}
              mode={mode}
              currentUserId={currentUser.id}
              busy={busy}
              nowMs={nowMs}
              onOpenTask={openFullTask}
              onPickUp={handlePickUp}
            />
          ) : (
            <table className="w-full border-collapse text-left">
              <thead className="bg-surface-container-low border-b border-outline-variant sticky top-0 z-10">
                <tr>
                  <th className="w-9 pl-gutter-md pr-1 py-2.5">
                    <input
                      type="checkbox"
                      aria-label="Select all visible tasks"
                      checked={
                        filteredTasks.length > 0 &&
                        filteredTasks.every((t) => selectedIds.includes(t.id))
                      }
                      onChange={(e) =>
                        setSelectedIds(e.target.checked ? filteredTasks.map((t) => t.id) : [])
                      }
                      className="w-4 h-4 rounded border-outline bg-surface text-primary focus:ring-primary"
                    />
                  </th>
                  <SortableTableHeader
                    label="Service Type"
                    sortKey="service"
                    activeSortKey={sortBy}
                    sortDir={sortDir}
                    onSort={handleColumnSort}
                    className="min-w-[200px] px-gutter-sm py-2.5 font-label text-label-md text-on-surface-variant"
                  />
                  <SortableTableHeader
                    label="Client"
                    sortKey="client"
                    activeSortKey={sortBy}
                    sortDir={sortDir}
                    onSort={handleColumnSort}
                    className="px-gutter-sm py-2.5 font-label text-label-md text-on-surface-variant hidden md:table-cell"
                  />
                  <SortableTableHeader
                    label="Owner"
                    sortKey="owner"
                    activeSortKey={sortBy}
                    sortDir={sortDir}
                    onSort={handleColumnSort}
                    className="px-gutter-sm py-2.5 font-label text-label-md text-on-surface-variant hidden sm:table-cell"
                  />
                  <SortableTableHeader
                    label="Progress"
                    sortKey="progress_asc"
                    activeSortKey={sortBy}
                    sortDir={sortDir}
                    onSort={handleColumnSort}
                    className="px-gutter-sm py-2.5 font-label text-label-md text-on-surface-variant hidden xl:table-cell"
                  />
                  <SortableTableHeader
                    label="Status"
                    sortKey="status"
                    activeSortKey={sortBy}
                    sortDir={sortDir}
                    onSort={handleColumnSort}
                    className="px-gutter-sm py-2.5 font-label text-label-md text-on-surface-variant"
                  />
                  <SortableTableHeader
                    label="Priority"
                    sortKey="priority_desc"
                    activeSortKey={sortBy}
                    sortDir={sortDir}
                    onSort={handleColumnSort}
                    className="px-gutter-sm py-2.5 font-label text-label-md text-on-surface-variant hidden xl:table-cell"
                  />
                  <SortableTableHeader
                    label="Due Date"
                    sortKey="due_asc"
                    activeSortKey={sortBy}
                    sortDir={sortDir}
                    onSort={handleColumnSort}
                    className="px-gutter-sm py-2.5 font-label text-label-md text-on-surface-variant hidden sm:table-cell"
                  />
                  <th className="px-gutter-xs py-2.5 text-right w-9">
                    <span className="sr-only">Actions</span>
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-outline-variant">
                {filteredTasks.map((t) => {
                  const urgency = getDueUrgency(t.dueDate, t.status, nowMs);
                  const isUnassignedPool =
                    !t.ownerId && (t.status === 'AVAILABLE' || t.status === 'RELEASED');
                  const clientHref =
                    mode === 'admin'
                      ? `/admin/clients/${t.clientId}`
                      : `/workspace/clients/${t.clientId}`;

                  return (
                    <tr
                      key={t.id}
                      tabIndex={0}
                      onClick={() => openFullTask(t.id)}
                      onKeyDown={(e) => handleRowKeyDown(e, () => openFullTask(t.id))}
                      className={cn(
                        'cursor-pointer transition-colors duration-state-change hover:bg-surface-container-low focus-visible:outline-none focus-visible:bg-surface-container-low',
                        urgency.tone === 'overdue' &&
                          'border-l-2 border-l-error bg-error-container/10 hover:bg-error-container/20'
                      )}
                    >
                      <td
                        className="pl-gutter-md pr-1 py-2.5"
                        onClick={(e) => e.stopPropagation()}
                      >
                        <input
                          type="checkbox"
                          checked={selectedIds.includes(t.id)}
                          onChange={(e) =>
                            setSelectedIds((prev) =>
                              e.target.checked
                                ? [...prev, t.id]
                                : prev.filter((id) => id !== t.id)
                            )
                          }
                          className="w-4 h-4 rounded border-outline bg-surface text-primary focus:ring-primary"
                        />
                      </td>
                      <td className="px-gutter-sm py-2.5 max-w-[300px] xl:max-w-[380px]">
                        <div className="space-y-0.5 min-w-0">
                          <div className="flex items-center gap-1.5 min-w-0">
                            <span className="font-mono text-mono-sm text-outline shrink-0">
                              {t.code}
                            </span>
                            <span className="font-label text-label-lg text-on-surface truncate">
                              {t.serviceName}
                            </span>
                          </div>
                          <div className="flex flex-wrap items-center gap-1.5 font-body text-body-sm text-outline">
                            <span className="md:hidden truncate">
                              {t.clientName}
                            </span>
                            {t.latestHandoverNote && (
                              <span
                                title={`Handover note from ${t.latestHandoverNote.authorName}: ${t.latestHandoverNote.note}`}
                                className="inline-flex items-center px-1.5 py-0.5 rounded bg-warning-container/60 text-on-warning-container font-label text-label-sm"
                              >
                                Handover: {t.latestHandoverNote.authorName}
                              </span>
                            )}
                          </div>
                        </div>
                      </td>
                      <td
                        className="px-gutter-sm py-2.5 hidden md:table-cell max-w-[200px]"
                        onClick={(e) => e.stopPropagation()}
                      >
                        <Link
                          href={clientHref}
                          className="font-body text-body-md text-on-surface hover:text-primary hover:underline block truncate"
                        >
                          {t.clientName}
                        </Link>
                      </td>
                      <td
                        className="px-gutter-sm py-2.5 whitespace-nowrap hidden sm:table-cell"
                        onClick={(e) => e.stopPropagation()}
                      >
                        {t.ownerName ? (
                          <div className="flex items-center gap-1.5">
                            <span className="w-5 h-5 rounded-full bg-primary-container text-on-primary-container inline-flex items-center justify-center font-label text-label-sm shrink-0">
                              {getInitials(t.ownerName)}
                            </span>
                            <span className="font-body text-body-md text-on-surface truncate max-w-[140px]">
                              {t.ownerId === currentUser.id ? `${t.ownerName} (You)` : t.ownerName}
                            </span>
                          </div>
                        ) : isUnassignedPool ? (
                          <div className="flex items-center gap-1.5">
                            {t.status === 'RELEASED' && (
                              <span className="font-label text-label-sm text-warning">
                                Handover
                              </span>
                            )}
                            <button
                              type="button"
                              disabled={busy}
                              onClick={() => handlePickUp(t.id)}
                              className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded border border-primary/40 bg-primary-container/40 text-primary hover:bg-primary hover:text-on-primary font-label text-label-sm transition-colors disabled:opacity-50"
                            >
                              <Hand className="w-3 h-3" aria-hidden="true" />
                              <span>Pick Up</span>
                            </button>
                          </div>
                        ) : (
                          <span className="font-label text-label-sm text-on-surface-variant">
                            Unassigned
                          </span>
                        )}
                      </td>
                      <td className="px-gutter-sm py-2.5 whitespace-nowrap hidden xl:table-cell">
                        <div className="flex items-center gap-1.5">
                          <div className="w-12 h-1.5 rounded-full bg-surface-container-high overflow-hidden">
                            <div
                              className={cn(
                                'h-full rounded-full transition-all',
                                t.progressPercent >= 100 ? 'bg-success' : 'bg-primary'
                              )}
                              style={{ width: `${Math.min(100, Math.max(0, t.progressPercent))}%` }}
                            />
                          </div>
                          <span className="font-label text-label-sm text-on-surface-variant tabular-nums">
                            {t.progressPercent}%
                          </span>
                        </div>
                      </td>
                      <td
                        className="px-gutter-sm py-2.5 whitespace-nowrap"
                        onClick={(e) => e.stopPropagation()}
                      >
                        {isUnassignedPool || t.status === 'ARCHIVED' ? (
                          <StatusBadge status={t.status} />
                        ) : (
                          <select
                            aria-label={`Change status for ${t.code}`}
                            disabled={busy}
                            value={t.status}
                            onChange={(e) => handleInlineStatus(t.id, e.target.value as TaskStatus)}
                            className={cn(
                              'rounded-full pl-2.5 pr-6 py-0.5 border font-label text-label-sm cursor-pointer focus:outline-none focus:ring-1 focus:ring-primary disabled:opacity-60',
                              INLINE_STATUS_CLASSES[t.status]
                            )}
                          >
                            {t.status === 'PENDING_APPROVAL' && (
                              <option value="PENDING_APPROVAL">
                                {TASK_STATUS_LABELS.PENDING_APPROVAL}
                              </option>
                            )}
                            <option value="IN_PROGRESS">{TASK_STATUS_LABELS.IN_PROGRESS}</option>
                            <option value="AWAITING_CLIENT">
                              {TASK_STATUS_LABELS.AWAITING_CLIENT}
                            </option>
                            <option value="COMPLETED">{TASK_STATUS_LABELS.COMPLETED}</option>
                          </select>
                        )}
                      </td>
                      <td className="px-gutter-sm py-2.5 whitespace-nowrap hidden xl:table-cell">
                        <PriorityIndicator priority={t.priority} />
                      </td>
                      <td className="px-gutter-sm py-2.5 whitespace-nowrap tabular-nums hidden sm:table-cell">
                        <div className="flex flex-col items-start gap-0.5">
                          <span className="font-body text-body-sm text-on-surface">
                            {formatDate(t.dueDate)}
                          </span>
                          <span
                            className={cn(
                              'px-1.5 py-0.5 rounded font-label text-label-sm leading-none',
                              DUE_URGENCY_BADGE_CLASSES[urgency.tone]
                            )}
                          >
                            {urgency.label}
                          </span>
                        </div>
                      </td>
                      <td
                        className="px-gutter-xs py-2.5 text-right"
                        onClick={(e) => e.stopPropagation()}
                      >
                        <DropdownMenu.Root>
                          <DropdownMenu.Trigger asChild>
                            <button
                              type="button"
                              aria-label={`Actions for ${t.code}`}
                              className="inline-flex items-center justify-center w-7 h-7 rounded text-on-surface-variant hover:bg-surface-container"
                            >
                              <MoreHorizontal className="w-4 h-4" />
                            </button>
                          </DropdownMenu.Trigger>
                          <DropdownMenu.Portal>
                            <DropdownMenu.Content
                              align="end"
                              className="z-50 w-52 rounded-md bg-surface border border-outline-variant shadow-overlay py-1"
                            >
                              <DropdownMenu.Item asChild>
                                <Link
                                  href={`/tasks/${t.id}`}
                                  className="flex items-center gap-1.5 px-gutter-md py-1.5 font-body text-body-md text-primary hover:bg-surface-container-low outline-none"
                                >
                                  <ExternalLink className="w-3.5 h-3.5" aria-hidden="true" />
                                  <span>Open Full Task</span>
                                </Link>
                              </DropdownMenu.Item>
                              {isUnassignedPool && (
                                <DropdownMenu.Item
                                  onSelect={() => handlePickUp(t.id)}
                                  className="flex items-center gap-1.5 px-gutter-md py-1.5 font-body text-body-md text-on-surface hover:bg-surface-container-low cursor-pointer outline-none"
                                >
                                  <Hand className="w-3.5 h-3.5" aria-hidden="true" />
                                  <span>Pick Up Task</span>
                                </DropdownMenu.Item>
                              )}
                              {t.status !== 'COMPLETED' && (
                                <>
                                  <DropdownMenu.Separator className="my-1 border-t border-outline-variant" />
                                  {t.status !== 'IN_PROGRESS' && (
                                    <DropdownMenu.Item
                                      onSelect={() => handleInlineStatus(t.id, 'IN_PROGRESS')}
                                      className="px-gutter-md py-1.5 font-body text-body-md text-on-surface hover:bg-surface-container-low cursor-pointer outline-none"
                                    >
                                      Mark In Progress
                                    </DropdownMenu.Item>
                                  )}
                                  {t.status !== 'AWAITING_CLIENT' && (
                                    <DropdownMenu.Item
                                      onSelect={() => handleInlineStatus(t.id, 'AWAITING_CLIENT')}
                                      className="px-gutter-md py-1.5 font-body text-body-md text-on-surface hover:bg-surface-container-low cursor-pointer outline-none"
                                    >
                                      Mark Awaiting Client
                                    </DropdownMenu.Item>
                                  )}
                                  <DropdownMenu.Item
                                    onSelect={() => handleInlineStatus(t.id, 'COMPLETED')}
                                    className="px-gutter-md py-1.5 font-body text-body-md text-success hover:bg-success-container/30 cursor-pointer outline-none"
                                  >
                                    Mark Completed
                                  </DropdownMenu.Item>
                                  {t.ownerId && (
                                    <DropdownMenu.Item
                                      onSelect={() => setReleaseTaskId(t.id)}
                                      className="flex items-center gap-1.5 px-gutter-md py-1.5 font-body text-body-md text-warning hover:bg-warning-container/30 cursor-pointer outline-none"
                                    >
                                      <LogOut className="w-3.5 h-3.5" aria-hidden="true" />
                                      <span>Release with Handover</span>
                                    </DropdownMenu.Item>
                                  )}
                                </>
                              )}
                              <DropdownMenu.Separator className="my-1 border-t border-outline-variant" />
                              <DropdownMenu.Item asChild>
                                <Link
                                  href={clientHref}
                                  className="flex items-center gap-1.5 px-gutter-md py-1.5 font-body text-body-md text-on-surface hover:bg-surface-container-low outline-none"
                                >
                                  <Building2 className="w-3.5 h-3.5" aria-hidden="true" />
                                  <span>View Client Profile</span>
                                </Link>
                              </DropdownMenu.Item>
                            </DropdownMenu.Content>
                          </DropdownMenu.Portal>
                        </DropdownMenu.Root>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          )}
        </main>
      </div>

      <TaskQuickModals
        releaseOpen={Boolean(releaseTaskId)}
        onCloseRelease={() => setReleaseTaskId(null)}
        handoverNote={handoverNote}
        onHandoverNoteChange={setHandoverNote}
        handoverErr={handoverErr}
        requireHandoverNote={requireHandoverNote}
        onReleaseSubmit={handleReleaseSubmit}
        busy={busy}
      />
    </>
  );
}
