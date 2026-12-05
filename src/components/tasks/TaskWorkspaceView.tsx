'use client';

import React, { useEffect, useMemo, useState } from 'react';
import { useRouter } from 'next/navigation';
import {
  ArrowLeftRight,
  Download,
  ListChecks,
  Plus,
  Search,
} from 'lucide-react';
import { Button } from '@/components/ui/Button';
import { PriorityIndicator, StatusBadge } from '@/components/ui/Badge';
import { Input } from '@/components/ui/FormControls';
import { PageHeader } from '@/components/ui/PageHeader';
import { useToast } from '@/components/ui/Toast';
import { CreatedClientDTO } from '@/components/clients/ClientCreateForm';
import { TaskInspectionDrawer, DrawerActivityDTO } from './TaskInspectionDrawer';
import { TaskQuickModals } from './TaskQuickModals';
import { cn, formatDate, getInitials } from '@/lib/utils';
import { TaskPriority, TaskStatus } from '@/models/constants';

export interface TaskRowDTO {
  id: string;
  code: string;
  title: string;
  clientId: string;
  clientName: string;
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

export function TaskWorkspaceView({
  mode,
  initialTasks,
  clients,
  services,
  teammates,
  currentUser,
  requireHandoverNote,
  initialScope,
}: {
  mode: 'admin' | 'employee';
  initialTasks: TaskRowDTO[];
  clients: Array<{ id: string; name: string }>;
  services: Array<{ id: string; name: string }>;
  teammates: Array<{ id: string; name: string }>;
  currentUser: { id: string; name: string };
  requireHandoverNote: boolean;
  initialScope?: string;
}) {
  const router = useRouter();
  const { showToast } = useToast();

  const [tasks, setTasks] = useState<TaskRowDTO[]>(initialTasks);
  const [scope, setScope] = useState<string>(initialScope || 'all');
  const [search, setSearch] = useState('');
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [activeTaskId, setActiveTaskId] = useState<string | null>(initialTasks[0]?.id || null);
  const [mobileDrawerOpen, setMobileDrawerOpen] = useState(false);

  // Drawer inline states
  const [drawerActivities, setDrawerActivities] = useState<DrawerActivityDTO[]>([]);
  const [remarkInput, setRemarkInput] = useState('');
  const [busy, setBusy] = useState(false);

  // Release modal
  const [releaseTaskId, setReleaseTaskId] = useState<string | null>(null);
  const [handoverNote, setHandoverNote] = useState('');
  const [handoverErr, setHandoverErr] = useState('');

  // Quick Create Modal (available in both modes for fast internal speed)
  const [clientOptions, setClientOptions] = useState(clients);
  const [addClientOpen, setAddClientOpen] = useState(false);
  const [createOpen, setCreateOpen] = useState(false);
  const [quickForm, setQuickForm] = useState({
    title: '',
    clientId: clients[0]?.id || '',
    serviceCategoryId: services[0]?.id || '',
    initialOwnerId: mode === 'employee' ? currentUser.id : '',
    dueDate: new Date(Date.now() + 7 * 86400_000).toISOString().slice(0, 10),
  });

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
    setQuickForm((prev) => ({ ...prev, clientId: created.id }));
    router.refresh();
  }

  const nowMs = Date.now();
  const todayKey = useMemo(() => {
    const d = new Date();
    const y = d.getFullYear();
    const m = String(d.getMonth() + 1).padStart(2, '0');
    const day = String(d.getDate()).padStart(2, '0');
    return `${y}-${m}-${day}`;
  }, []);

  useEffect(() => {
    if (!initialTasks[0]?.id) return;
    let active = true;
    fetch(`/api/tasks/${initialTasks[0].id}`)
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (active && data?.activities) {
          setDrawerActivities(data.activities);
        }
      })
      .catch(() => {});
    return () => {
      active = false;
    };
    // Run once for the initially selected desktop drawer item
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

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
      (t) => t.status !== 'COMPLETED' && new Date(t.dueDate).getTime() < nowMs
    ).length;
    return { all: tasks.length, mine, pool, released, available, inProgress, awaitingClient, overdue };
  }, [tasks, currentUser.id, nowMs]);

  const filteredTasks = useMemo(() => {
    const q = search.trim().toLowerCase();
    return tasks.filter((t) => {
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
        (t.status === 'COMPLETED' || new Date(t.dueDate).getTime() >= nowMs)
      ) {
        return false;
      }
      if (
        scope === 'due-today' &&
        (t.ownerId !== currentUser.id || t.dueDate.slice(0, 10) !== todayKey)
      ) {
        return false;
      }
      if (q) {
        const hay = `${t.code} ${t.title} ${t.clientName} ${t.serviceName} ${t.ownerName || ''}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [tasks, scope, search, currentUser.id, nowMs, todayKey]);

  const activeTask = useMemo(
    () => tasks.find((t) => t.id === activeTaskId) || null,
    [tasks, activeTaskId]
  );

  async function selectTask(taskId: string) {
    setActiveTaskId(taskId);
    const res = await fetch(`/api/tasks/${taskId}`);
    if (res.ok) {
      const data = await res.json();
      setDrawerActivities(data.activities || []);
    }
  }

  async function refreshTasks() {
    const res = await fetch('/api/tasks');
    if (res.ok) {
      const data = await res.json();
      setTasks(data.items || []);
    }
    router.refresh();
  }

  async function handlePickUp(taskId: string) {
    setBusy(true);
    try {
      const res = await fetch(`/api/tasks/${taskId}/pickup`, { method: 'POST' });
      const data = await res.json();
      if (!res.ok) {
        showToast(data.error?.message || 'Unable to pick up task.', 'error');
        return;
      }
      showToast(`Picked up ${data.task.code}`);
      await refreshTasks();
      await selectTask(taskId);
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
      const res = await fetch(`/api/tasks/${releaseTaskId}/release`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ handoverNote: handoverNote.trim() }),
      });
      const data = await res.json();
      if (!res.ok) {
        showToast(data.error?.message || 'Unable to release task.', 'error');
        return;
      }
      const releasedId = releaseTaskId;
      setReleaseTaskId(null);
      setHandoverNote('');
      showToast('Task released to Open Pool with handover note.');
      await refreshTasks();
      await selectTask(releasedId);
    } finally {
      setBusy(false);
    }
  }

  async function handleInlineStatus(taskId: string, status: TaskStatus) {
    setBusy(true);
    try {
      const res = await fetch(`/api/tasks/${taskId}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ status }),
      });
      const data = await res.json();
      if (!res.ok) {
        showToast(data.error?.message || 'Status update failed.', 'error');
        return;
      }
      showToast(
        data.task?.status === 'PENDING_APPROVAL'
          ? 'Submitted for admin approval.'
          : 'Status updated.'
      );
      await refreshTasks();
      await selectTask(taskId);
    } finally {
      setBusy(false);
    }
  }

  async function handleInlineReassign(taskId: string, ownerId: string) {
    setBusy(true);
    try {
      const res = await fetch(`/api/tasks/${taskId}/reassign`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ ownerId: ownerId || null, note: '' }),
      });
      const data = await res.json();
      if (!res.ok) {
        showToast(data.error?.message || 'Unable to reassign task.', 'error');
        return;
      }
      showToast('Task ownership updated.');
      await refreshTasks();
      await selectTask(taskId);
    } finally {
      setBusy(false);
    }
  }

  async function handleAddRemark(e: React.FormEvent) {
    e.preventDefault();
    if (!activeTask || !remarkInput.trim()) return;
    setBusy(true);
    try {
      const res = await fetch(`/api/tasks/${activeTask.id}/remarks`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ note: remarkInput.trim() }),
      });
      if (!res.ok) {
        const data = await res.json().catch(() => ({}));
        showToast(data.error?.message || 'Unable to post remark.', 'error');
        return;
      }
      setRemarkInput('');
      showToast('Remark posted.');
      await selectTask(activeTask.id);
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
      const res = await fetch('/api/tasks/bulk', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ taskIds: selectedIds, action, ...payload }),
      });
      const data = await res.json();
      if (!res.ok) {
        showToast(data.error?.message || 'Bulk action failed.', 'error');
        return;
      }
      const failedCount = data.failed?.length || 0;
      showToast(
        failedCount > 0
          ? `Updated ${data.succeeded} task(s); ${failedCount} skipped (check checklist gate).`
          : `Updated ${data.succeeded} task(s).`,
        failedCount > 0 ? 'info' : 'success'
      );
      setSelectedIds([]);
      await refreshTasks();
    } finally {
      setBusy(false);
    }
  }

  async function handleQuickCreate(e: React.FormEvent) {
    e.preventDefault();
    if (!quickForm.clientId || !quickForm.serviceCategoryId) {
      showToast('Please select an NGO client and service category.', 'error');
      return;
    }
    setBusy(true);
    try {
      const res = await fetch('/api/tasks', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          title: quickForm.title.trim(),
          clientId: quickForm.clientId,
          serviceCategoryId: quickForm.serviceCategoryId,
          initialOwnerId: quickForm.initialOwnerId || null,
          dueDate: quickForm.dueDate,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        showToast(data.error?.message || 'Unable to create task.', 'error');
        return;
      }
      setCreateOpen(false);
      setQuickForm((prev) => ({ ...prev, title: '' }));
      showToast(`Created ${data.task.code}`);
      await refreshTasks();
      await selectTask(data.task.id);
    } finally {
      setBusy(false);
    }
  }

  const tabs =
    mode === 'admin'
      ? [
          { key: 'all', label: `All (${counts.all})` },
          { key: 'released', label: `Released (${counts.released})`, dot: 'bg-warning' },
          { key: 'available', label: `Available (${counts.available})` },
          { key: 'mine', label: `My Tasks (${counts.mine})`, dot: 'bg-primary' },
          { key: 'in-progress', label: `In Progress (${counts.inProgress})` },
          { key: 'awaiting-client', label: `Awaiting Client (${counts.awaitingClient})` },
          { key: 'overdue', label: `Overdue (${counts.overdue})`, dot: 'bg-error' },
        ]
      : [
          { key: 'all', label: `All Relevant (${counts.all})` },
          { key: 'mine', label: `My Tasks (${counts.mine})` },
          { key: 'pool', label: `Open Pool (${counts.pool})`, dot: 'bg-warning' },
          ...(scope === 'due-today' ? [{ key: 'due-today', label: 'Due Today', dot: 'bg-error' }] : []),
        ];

  return (
    <>
      <PageHeader
        title="Tasks"
        subtitle={
          <span className="tabular-nums">
            {mode === 'admin'
              ? `${counts.all} active deliverables`
              : `${counts.mine} assigned to you · ${counts.pool} open in pool`}
          </span>
        }
        actions={
          <>
            {mode === 'admin' ? (
              <a
                href="/api/tasks?format=csv"
                download="ngo-workspace-tasks.csv"
                className="hidden sm:inline-flex items-center gap-gutter-xs px-gutter-md py-1.5 rounded bg-surface text-on-surface border border-outline-variant hover:bg-surface-container-low font-label text-label-lg"
              >
                <Download className="w-4 h-4 text-on-surface-variant" />
                <span>Export CSV</span>
              </a>
            ) : (
              <Button
                variant="secondary"
                onClick={() => setScope('pool')}
                className="hidden sm:inline-flex"
              >
                <ListChecks className="w-4 h-4 text-on-surface-variant" />
                <span>Pick Available Task</span>
              </Button>
            )}

            <Button onClick={() => setCreateOpen(true)}>
              <Plus className="w-4 h-4" />
              <span>Create Task</span>
            </Button>
          </>
        }
      />

      {/* Filter Toolbar */}
      <div className="px-gutter-lg lg:px-gutter-xl py-gutter-sm border-b border-outline-variant bg-surface-container-low flex flex-wrap items-center justify-between gap-gutter-sm shrink-0">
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

        <div className="relative w-full sm:w-64">
          <Search className="w-4 h-4 text-outline absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
          <Input
            type="search"
            controlSize="sm"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder={
              mode === 'admin' ? 'Search client, task, or owner...' : 'Search client or task...'
            }
            className="pl-8 pr-gutter-sm text-body-md"
          />
        </div>
      </div>

      {/* Bulk Actions Bar (Admin) */}
      {mode === 'admin' && selectedIds.length > 0 && (
        <div className="px-gutter-lg lg:px-gutter-xl py-gutter-xs border-b border-outline-variant bg-primary-container/35 flex flex-wrap items-center justify-between gap-gutter-sm">
          <div className="flex items-center gap-gutter-sm">
            <span className="font-label text-label-md text-primary tabular-nums">
              {selectedIds.length} selected
            </span>
            <button
              type="button"
              onClick={() => setSelectedIds([])}
              className="font-label text-label-sm text-on-surface-variant hover:text-on-surface underline"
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
              {teammates.map((t) => (
                <option key={t.id} value={t.id}>
                  {t.name}
                </option>
              ))}
            </select>

            <select
              value=""
              disabled={busy}
              onChange={(e) => {
                if (e.target.value)
                  handleBulkAction('UPDATE_STATUS', { status: e.target.value as TaskStatus });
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

      {/* Split View: Table + Right Inspection Drawer */}
      <main className="flex-1 min-w-0 flex relative lg:h-[calc(100vh-110px)]">
        <div className="flex-1 min-w-0 overflow-auto bg-surface">
          {filteredTasks.length === 0 ? (
            <div className="p-section text-center space-y-gutter-md max-w-md mx-auto">
              <p className="font-headline text-headline-sm text-on-surface">
                No tasks match these filters
              </p>
              <p className="font-body text-body-md text-on-surface-variant">
                Clear filters or create a new deliverable to get started.
              </p>
              <div className="flex justify-center gap-gutter-sm">
                <Button
                  variant="secondary"
                  onClick={() => {
                    setScope('all');
                    setSearch('');
                  }}
                >
                  Clear filters
                </Button>
                {clients.length > 0 && (
                  <Button onClick={() => setCreateOpen(true)}>
                    <Plus className="w-4 h-4" />
                    <span>Create Task</span>
                  </Button>
                )}
              </div>
            </div>
          ) : (
            <table className="w-full border-collapse text-left">
              <thead className="bg-surface-container-low border-b border-outline-variant sticky top-0 z-10">
                <tr>
                  {mode === 'admin' && (
                    <th className="w-10 pl-gutter-md pr-gutter-xs py-gutter-sm">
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
                        className="w-4 h-4 rounded border-outline-variant text-primary"
                      />
                    </th>
                  )}
                  <th className="min-w-[220px] px-gutter-md py-2.5 font-label text-label-md text-on-surface-variant">
                    Task
                  </th>
                  <th className="px-gutter-md py-2.5 font-label text-label-md text-on-surface-variant hidden sm:table-cell">
                    Client
                  </th>
                  <th className="px-gutter-md py-2.5 font-label text-label-md text-on-surface-variant hidden md:table-cell">
                    Service Type
                  </th>
                  <th className="px-gutter-md py-2.5 font-label text-label-md text-on-surface-variant hidden sm:table-cell">
                    Current Owner
                  </th>
                  <th className="px-gutter-md py-2.5 font-label text-label-md text-on-surface-variant">
                    Status
                  </th>
                  <th className="px-gutter-md py-2.5 font-label text-label-md text-on-surface-variant hidden xl:table-cell">
                    Priority
                  </th>
                  <th className="px-gutter-md py-2.5 font-label text-label-md text-on-surface-variant hidden sm:table-cell">
                    Due Date
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-outline-variant">
                {filteredTasks.map((t) => {
                  const selected = t.id === activeTaskId;
                  const overdue =
                    t.status !== 'COMPLETED' && new Date(t.dueDate).getTime() < nowMs;
                  return (
                    <tr
                      key={t.id}
                      onClick={() => {
                        setMobileDrawerOpen(true);
                        selectTask(t.id);
                      }}
                      className={cn(
                        'cursor-pointer transition-colors duration-state-change',
                        selected ? 'bg-primary-container/35' : 'hover:bg-surface-container-low'
                      )}
                    >
                      {mode === 'admin' && (
                        <td
                          className="pl-gutter-md pr-gutter-xs py-2.5"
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
                            className="w-4 h-4 rounded border-outline-variant text-primary"
                          />
                        </td>
                      )}
                      <td className="px-gutter-md py-2.5">
                        <div className="flex items-center gap-gutter-sm">
                          <span className="font-mono text-mono-sm text-outline shrink-0">
                            {t.code}
                          </span>
                          <span className="font-label text-label-lg text-on-surface truncate">
                            {t.title}
                          </span>
                        </div>
                      </td>
                      <td className="px-gutter-md py-2.5 whitespace-nowrap hidden sm:table-cell font-body text-body-md text-on-surface-variant">
                        {t.clientName}
                      </td>
                      <td className="px-gutter-md py-2.5 whitespace-nowrap hidden md:table-cell font-body text-body-md text-on-surface-variant">
                        {t.serviceName}
                      </td>
                      <td className="px-gutter-md py-2.5 whitespace-nowrap hidden sm:table-cell">
                        {t.ownerName ? (
                          <div className="flex items-center gap-gutter-xs">
                            <span className="w-5 h-5 rounded-full bg-primary-container text-on-primary-container inline-flex items-center justify-center font-label text-label-sm">
                              {getInitials(t.ownerName)}
                            </span>
                            <span className="font-body text-body-md text-on-surface">
                              {t.ownerId === currentUser.id ? `${t.ownerName} (You)` : t.ownerName}
                            </span>
                          </div>
                        ) : (
                          <span className="font-label text-label-md text-warning">Open Pool</span>
                        )}
                      </td>
                      <td className="px-gutter-md py-2.5 whitespace-nowrap">
                        <StatusBadge status={t.status} isOverdue={overdue} />
                      </td>
                      <td className="px-gutter-md py-2.5 whitespace-nowrap hidden xl:table-cell">
                        <PriorityIndicator priority={t.priority} />
                      </td>
                      <td className="px-gutter-md py-2.5 whitespace-nowrap tabular-nums hidden sm:table-cell font-body text-body-md text-on-surface">
                        {formatDate(t.dueDate)}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          )}
        </div>

        <TaskInspectionDrawer
          mode={mode}
          task={activeTask}
          activities={drawerActivities}
          teammates={teammates}
          currentUserId={currentUser.id}
          mobileOpen={mobileDrawerOpen}
          busy={busy}
          nowMs={nowMs}
          remarkInput={remarkInput}
          onRemarkChange={setRemarkInput}
          onAddRemark={handleAddRemark}
          onPickUp={handlePickUp}
          onStatusChange={handleInlineStatus}
          onReassign={handleInlineReassign}
          onOpenRelease={setReleaseTaskId}
          onCloseMobile={() => setMobileDrawerOpen(false)}
          onCloseAll={() => {
            setMobileDrawerOpen(false);
            setActiveTaskId(null);
          }}
        />
      </main>

      <TaskQuickModals
        releaseOpen={Boolean(releaseTaskId)}
        onCloseRelease={() => setReleaseTaskId(null)}
        handoverNote={handoverNote}
        onHandoverNoteChange={setHandoverNote}
        handoverErr={handoverErr}
        requireHandoverNote={requireHandoverNote}
        onReleaseSubmit={handleReleaseSubmit}
        createOpen={createOpen}
        onCreateOpenChange={setCreateOpen}
        quickForm={quickForm}
        onQuickFormChange={setQuickForm}
        onQuickCreateSubmit={handleQuickCreate}
        clientOptions={clientOptions}
        services={services}
        teammates={teammates}
        currentUserId={currentUser.id}
        addClientOpen={addClientOpen}
        onAddClientOpenChange={setAddClientOpen}
        onClientCreated={handleClientCreated}
        isAdmin={mode === 'admin'}
        busy={busy}
      />
    </>
  );
}
