'use client';

import React, { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import * as Tabs from '@radix-ui/react-tabs';
import { ChevronRight, Edit, Plus, Search } from 'lucide-react';
import { Button } from '@/components/ui/Button';
import { AccountStatusBadge, PriorityIndicator, StatusBadge } from '@/components/ui/Badge';
import { Modal } from '@/components/ui/Modal';
import { useToast } from '@/components/ui/Toast';
import { cn, formatDate, formatRelativeTime, getInitials, handleRowKeyDown } from '@/lib/utils';
import { getDueUrgency } from '@/lib/tasks/task-workspace-helpers';
import { AccountStatus, TaskPriority, TaskStatus, UserRole } from '@/models/constants';

export interface EmployeeProfileDTO {
  id: string;
  name: string;
  email: string;
  phone: string;
  title: string;
  role: UserRole;
  status: AccountStatus;
  lastActivityAt: string | null;
}

export interface EmployeeTaskItemDTO {
  id: string;
  code: string;
  title: string;
  clientName: string;
  serviceName: string;
  ownerId: string | null;
  ownerName: string | null;
  status: TaskStatus;
  priority: TaskPriority;
  dueDate: string;
  completedAt: string | null;
  lastUpdatedAt: string;
  latestHandoverNote?: string;
}

export interface EmployeeActivityItemDTO {
  id: string;
  taskId: string;
  taskCode: string;
  actionType: string;
  note: string;
  createdAt: string;
}

export function EmployeeDetailsView({
  initialEmployee,
  tasks,
  activities,
}: {
  initialEmployee: EmployeeProfileDTO;
  tasks: EmployeeTaskItemDTO[];
  activities: EmployeeActivityItemDTO[];
}) {
  const router = useRouter();
  const { showToast } = useToast();

  const [emp, setEmp] = useState<EmployeeProfileDTO>(initialEmployee);
  useEffect(() => {
    setEmp(initialEmployee);
  }, [initialEmployee]);
  const [activeTab, setActiveTab] = useState<'assignments' | 'completed' | 'contributions' | 'activity'>(
    'assignments'
  );
  const [search, setSearch] = useState('');
  const [overdueOnly, setOverdueOnly] = useState(false);

  const [editOpen, setEditOpen] = useState(false);
  const [saving, setSaving] = useState(false);
  const [editForm, setEditForm] = useState({
    name: emp.name,
    phone: emp.phone,
    title: emp.title,
    role: emp.role,
  });

  function openEditModal() {
    setEditForm({
      name: emp.name,
      phone: emp.phone,
      title: emp.title,
      role: emp.role,
    });
    setEditOpen(true);
  }

  const [nowMs, setNowMs] = useState(() => Date.now());
  useEffect(() => {
    const updateNow = () => setNowMs(Date.now());
    const timer = window.setInterval(updateNow, 60_000);
    return () => window.clearInterval(timer);
  }, []);

  const currentAssignments = useMemo(
    () =>
      tasks.filter(
        (t) =>
          t.ownerId === emp.id && t.status !== 'COMPLETED' && t.status !== 'ARCHIVED'
      ),
    [tasks, emp.id]
  );

  const completedTasks = useMemo(
    () => tasks.filter((t) => t.ownerId === emp.id && t.status === 'COMPLETED'),
    [tasks, emp.id]
  );

  const previousContributions = useMemo(
    () => tasks.filter((t) => t.ownerId !== emp.id),
    [tasks, emp.id]
  );

  const overdueCount = useMemo(
    () =>
      currentAssignments.filter(
        (t) => getDueUrgency(t.dueDate, t.status, nowMs).tone === 'overdue'
      ).length,
    [currentAssignments, nowMs]
  );

  const workloadLabel =
    currentAssignments.length >= 5
      ? 'High workload'
      : currentAssignments.length >= 2
        ? 'Balanced workload'
        : 'Light workload';

  const filteredAssignments = useMemo(() => {
    const q = search.trim().toLowerCase();
    return currentAssignments.filter((t) => {
      const overdue = getDueUrgency(t.dueDate, t.status, nowMs).tone === 'overdue';
      if (overdueOnly && !overdue) return false;
      if (q && !`${t.code} ${t.title} ${t.clientName} ${t.serviceName}`.toLowerCase().includes(q)) {
        return false;
      }
      return true;
    });
  }, [currentAssignments, overdueOnly, search, nowMs]);

  async function handleSaveEdit(e: React.FormEvent) {
    e.preventDefault();
    setSaving(true);
    try {
      const res = await fetch(`/api/employees/${emp.id}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(editForm),
      });
      const data = await res.json();
      if (!res.ok) {
        showToast(data.error?.message || 'Unable to update employee.', 'error');
        return;
      }
      setEmp((prev) => ({ ...prev, ...data.employee }));
      setEditOpen(false);
      setEditOpen(false);
      showToast('Employee details updated.');
      router.refresh();
    } catch {
      showToast('Network error while saving employee details.', 'error');
    } finally {
      setSaving(false);
    }
  }

  return (
    <>
      <header className="sticky top-0 z-20 px-gutter-lg lg:px-gutter-xl py-gutter-md border-b border-outline-variant bg-surface flex flex-wrap items-center justify-between gap-gutter-md shrink-0">
        <div className="space-y-1 min-w-0">
          <nav aria-label="Breadcrumb" className="flex items-center gap-gutter-xs text-on-surface-variant">
            <Link href="/admin/employees" className="font-label text-label-md hover:text-primary">
              Employees
            </Link>
            <ChevronRight className="w-3.5 h-3.5 text-outline" aria-hidden="true" />
            <span className="font-label text-label-md text-on-surface">{emp.name}</span>
          </nav>
          <div className="flex flex-wrap items-center gap-gutter-sm">
            <div className="w-8 h-8 rounded-full bg-primary-container text-on-primary-container flex items-center justify-center shrink-0">
              <span className="font-label text-label-md">{getInitials(emp.name)}</span>
            </div>
            <h1 className="font-headline text-headline-lg text-on-surface">{emp.name}</h1>
            <AccountStatusBadge status={emp.status} />
          </div>
        </div>

        <div className="flex items-center gap-gutter-sm">
          <Button variant="secondary" onClick={openEditModal}>
            <Edit className="w-4 h-4 text-on-surface-variant" />
            <span>Edit Details</span>
          </Button>
          <Link
            href={`/tasks/new?ownerId=${emp.id}`}
            className="inline-flex items-center gap-gutter-xs px-gutter-md py-1.5 rounded bg-primary text-on-primary font-label text-label-lg hover:opacity-90"
          >
            <Plus className="w-4 h-4" />
            <span>Assign Task</span>
          </Link>
        </div>
      </header>

      <main className="flex-1 p-gutter-lg lg:p-gutter-xl space-y-gutter-lg overflow-y-auto">
        <section className="border border-outline-variant rounded-md bg-surface px-gutter-lg py-gutter-md">
          <dl className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-x-gutter-xl gap-y-gutter-md">
            <div>
              <dt className="font-label text-label-sm text-on-surface-variant">Email / Username</dt>
              <dd className="mt-0.5 font-body text-body-md text-primary truncate">{emp.email}</dd>
            </div>
            <div>
              <dt className="font-label text-label-sm text-on-surface-variant">Phone Number</dt>
              <dd className="mt-0.5 font-body text-body-md text-on-surface tabular-nums">
                {emp.phone || '—'}
              </dd>
            </div>
            <div>
              <dt className="font-label text-label-sm text-on-surface-variant">Role &amp; Capacity</dt>
              <dd className="mt-0.5 font-body text-body-md text-on-surface">
                {emp.role === 'ADMIN' ? 'Admin' : 'Employee'} · {workloadLabel}
              </dd>
            </div>
            <div>
              <dt className="font-label text-label-sm text-on-surface-variant">Last Activity</dt>
              <dd className="mt-0.5 font-body text-body-md text-on-surface tabular-nums">
                {formatRelativeTime(emp.lastActivityAt)}
              </dd>
            </div>
          </dl>
        </section>

        {/* 4 Clickable KPIs */}
        <section className="grid grid-cols-2 lg:grid-cols-4 gap-gutter-md">
          <button
            type="button"
            onClick={() => {
              setActiveTab('assignments');
              setOverdueOnly(false);
            }}
            className="text-left rounded-md border border-outline-variant bg-surface p-gutter-md hover:border-primary"
          >
            <span className="font-label text-label-md text-on-surface-variant">Active Tasks</span>
            <p className="mt-gutter-xs font-headline text-headline-lg text-info tabular-nums">
              {currentAssignments.length}
            </p>
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('contributions')}
            className="text-left rounded-md border border-outline-variant bg-surface p-gutter-md hover:border-primary"
          >
            <span className="font-label text-label-md text-on-surface-variant">Tasks Worked On</span>
            <p className="mt-gutter-xs font-headline text-headline-lg text-on-surface tabular-nums">
              {tasks.length}
            </p>
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('completed')}
            className="text-left rounded-md border border-outline-variant bg-surface p-gutter-md hover:border-primary"
          >
            <span className="font-label text-label-md text-on-surface-variant">Completed Tasks</span>
            <p className="mt-gutter-xs font-headline text-headline-lg text-success tabular-nums">
              {completedTasks.length}
            </p>
          </button>
          <button
            type="button"
            onClick={() => {
              setActiveTab('assignments');
              setOverdueOnly(true);
            }}
            className="text-left rounded-md border border-outline-variant bg-surface p-gutter-md hover:border-primary"
          >
            <span className="font-label text-label-md text-on-surface-variant">Overdue Tasks</span>
            <p
              className={cn(
                'mt-gutter-xs font-headline text-headline-lg tabular-nums',
                overdueCount > 0 ? 'text-error' : 'text-on-surface-variant'
              )}
            >
              {overdueCount}
            </p>
          </button>
        </section>

        {/* Tabs */}
        <Tabs.Root
          value={activeTab}
          onValueChange={(v) => setActiveTab(v as typeof activeTab)}
          className="border border-outline-variant rounded-md bg-surface overflow-hidden"
        >
          <Tabs.List className="px-gutter-lg border-b border-outline-variant bg-surface-container-low flex items-center gap-gutter-lg overflow-x-auto">
            <Tabs.Trigger
              value="assignments"
              className="py-gutter-md border-b-2 border-transparent data-[state=active]:border-primary data-[state=active]:text-primary text-on-surface-variant hover:text-on-surface font-label text-label-lg whitespace-nowrap"
            >
              Current Assignments ({currentAssignments.length})
            </Tabs.Trigger>
            <Tabs.Trigger
              value="completed"
              className="py-gutter-md border-b-2 border-transparent data-[state=active]:border-primary data-[state=active]:text-primary text-on-surface-variant hover:text-on-surface font-label text-label-lg whitespace-nowrap"
            >
              Completed Tasks ({completedTasks.length})
            </Tabs.Trigger>
            <Tabs.Trigger
              value="contributions"
              className="py-gutter-md border-b-2 border-transparent data-[state=active]:border-primary data-[state=active]:text-primary text-on-surface-variant hover:text-on-surface font-label text-label-lg whitespace-nowrap"
            >
              Previous Contributions ({previousContributions.length})
            </Tabs.Trigger>
            <Tabs.Trigger
              value="activity"
              className="py-gutter-md border-b-2 border-transparent data-[state=active]:border-primary data-[state=active]:text-primary text-on-surface-variant hover:text-on-surface font-label text-label-lg whitespace-nowrap"
            >
              Activity History
            </Tabs.Trigger>
          </Tabs.List>

          <Tabs.Content value="assignments">
            <div className="px-gutter-lg py-gutter-sm border-b border-outline-variant flex flex-wrap items-center justify-between gap-gutter-sm">
              <div className="relative w-full sm:w-72">
                <Search className="w-4 h-4 text-outline absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  type="search"
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder="Search client or service type..."
                  className="w-full pl-8 pr-gutter-sm py-1 rounded border border-outline-variant bg-surface text-on-surface font-body text-body-md"
                />
              </div>
              {overdueOnly && (
                <button
                  type="button"
                  onClick={() => setOverdueOnly(false)}
                  className="font-label text-label-md text-primary hover:underline"
                >
                  Showing overdue only · Clear
                </button>
              )}
            </div>

            {filteredAssignments.length === 0 ? (
              <div className="p-gutter-xl text-center font-body text-body-md text-on-surface-variant">
                No active assignments match this filter.
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full border-collapse text-left">
                  <thead className="bg-surface-container-low border-b border-outline-variant">
                    <tr>
                      <th className="px-gutter-md py-gutter-sm font-label text-label-md text-on-surface-variant">
                        NGO / Client
                      </th>
                      <th className="px-gutter-md py-gutter-sm font-label text-label-md text-on-surface-variant">
                        Service Type
                      </th>
                      <th className="px-gutter-md py-gutter-sm font-label text-label-md text-on-surface-variant">
                        Work Status
                      </th>
                      <th className="px-gutter-md py-gutter-sm font-label text-label-md text-on-surface-variant hidden md:table-cell">
                        Priority
                      </th>
                      <th className="px-gutter-md py-gutter-sm font-label text-label-md text-on-surface-variant">
                        Due Date
                      </th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-outline-variant">
                    {filteredAssignments.map((t) => {
                      const overdue = getDueUrgency(t.dueDate, t.status, nowMs).tone === 'overdue';
                      return (
                        <tr
                          key={t.id}
                          tabIndex={0}
                          onClick={() => router.push(`/tasks/${t.id}`)}
                          onKeyDown={(e) => handleRowKeyDown(e, () => router.push(`/tasks/${t.id}`))}
                          className="hover:bg-surface-container-low cursor-pointer"
                        >
                          <td className="px-gutter-md py-gutter-sm">
                            <div className="flex flex-col">
                              <span className="font-label text-label-lg text-on-surface">
                                {t.clientName}
                              </span>
                              <span className="font-mono text-mono-sm text-outline">
                                {t.code} · {t.title}
                              </span>
                            </div>
                          </td>
                          <td className="px-gutter-md py-gutter-sm font-body text-body-md text-on-surface-variant">
                            {t.serviceName}
                          </td>
                          <td className="px-gutter-md py-gutter-sm">
                            <StatusBadge status={t.status} isOverdue={overdue} />
                          </td>
                          <td className="px-gutter-md py-gutter-sm hidden md:table-cell">
                            <PriorityIndicator priority={t.priority} />
                          </td>
                          <td className="px-gutter-md py-gutter-sm font-body text-body-md tabular-nums">
                            {formatDate(t.dueDate)}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </Tabs.Content>

          <Tabs.Content value="completed">
            {completedTasks.length === 0 ? (
              <div className="p-gutter-xl text-center font-body text-body-md text-on-surface-variant">
                No completed tasks recorded yet.
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full border-collapse text-left">
                  <thead className="bg-surface-container-low border-b border-outline-variant">
                    <tr>
                      <th className="px-gutter-md py-gutter-sm font-label text-label-md text-on-surface-variant">
                        Task
                      </th>
                      <th className="px-gutter-md py-gutter-sm font-label text-label-md text-on-surface-variant">
                        Client
                      </th>
                      <th className="px-gutter-md py-gutter-sm font-label text-label-md text-on-surface-variant">
                        Completed Date
                      </th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-outline-variant">
                    {completedTasks.map((t) => (
                      <tr
                        key={t.id}
                        tabIndex={0}
                        onClick={() => router.push(`/tasks/${t.id}`)}
                        onKeyDown={(e) => handleRowKeyDown(e, () => router.push(`/tasks/${t.id}`))}
                        className="hover:bg-surface-container-low cursor-pointer"
                      >
                        <td className="px-gutter-md py-gutter-sm">
                          <span className="font-mono text-mono-sm text-outline mr-2">{t.code}</span>
                          <span className="font-label text-label-lg text-on-surface">{t.title}</span>
                        </td>
                        <td className="px-gutter-md py-gutter-sm font-body text-body-md text-on-surface-variant">
                          {t.clientName}
                        </td>
                        <td className="px-gutter-md py-gutter-sm font-body text-body-sm text-outline tabular-nums">
                          {formatDate(t.completedAt || t.lastUpdatedAt)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </Tabs.Content>

          <Tabs.Content value="contributions">
            {previousContributions.length === 0 ? (
              <div className="p-gutter-xl text-center font-body text-body-md text-on-surface-variant">
                No handed-over or previous contributions yet.
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full border-collapse text-left">
                  <thead className="bg-surface-container-low border-b border-outline-variant">
                    <tr>
                      <th className="px-gutter-md py-gutter-sm font-label text-label-md text-on-surface-variant">
                        Task
                      </th>
                      <th className="px-gutter-md py-gutter-sm font-label text-label-md text-on-surface-variant">
                        Client
                      </th>
                      <th className="px-gutter-md py-gutter-sm font-label text-label-md text-on-surface-variant hidden md:table-cell">
                        Service Type
                      </th>
                      <th className="px-gutter-md py-gutter-sm font-label text-label-md text-on-surface-variant hidden lg:table-cell">
                        Contribution / Handover
                      </th>
                      <th className="px-gutter-md py-gutter-sm font-label text-label-md text-on-surface-variant">
                        Current Owner
                      </th>
                      <th className="px-gutter-md py-gutter-sm font-label text-label-md text-on-surface-variant">
                        Status
                      </th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-outline-variant">
                    {previousContributions.map((t) => (
                      <tr
                        key={t.id}
                        tabIndex={0}
                        onClick={() => router.push(`/tasks/${t.id}`)}
                        onKeyDown={(e) => handleRowKeyDown(e, () => router.push(`/tasks/${t.id}`))}
                        className="hover:bg-surface-container-low cursor-pointer"
                      >
                        <td className="px-gutter-md py-gutter-sm">
                          <span className="font-mono text-mono-sm text-outline mr-2">{t.code}</span>
                          <span className="font-label text-label-lg text-on-surface">{t.title}</span>
                        </td>
                        <td className="px-gutter-md py-gutter-sm font-body text-body-md text-on-surface-variant">
                          {t.clientName}
                        </td>
                        <td className="px-gutter-md py-gutter-sm font-body text-body-md text-on-surface-variant hidden md:table-cell">
                          {t.serviceName}
                        </td>
                        <td className="px-gutter-md py-gutter-sm font-body text-body-sm text-on-surface-variant hidden lg:table-cell max-w-xs truncate">
                          {t.latestHandoverNote || 'Contributed as consultant'}
                        </td>
                        <td className="px-gutter-md py-gutter-sm font-body text-body-md text-on-surface">
                          {t.ownerName || 'Open Pool'}
                        </td>
                        <td className="px-gutter-md py-gutter-sm">
                          <StatusBadge
                            status={t.status}
                            isOverdue={getDueUrgency(t.dueDate, t.status, nowMs).tone === 'overdue'}
                          />
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </Tabs.Content>

          <Tabs.Content value="activity" className="p-gutter-lg">
            {activities.length === 0 ? (
              <p className="text-center font-body text-body-md text-on-surface-variant">
                No activity logged yet.
              </p>
            ) : (
              <ol className="relative border-l border-outline-variant ml-3 space-y-gutter-lg pl-gutter-lg">
                {activities.map((a) => (
                  <li key={a.id} className="relative">
                    <span className="absolute -left-[21px] top-1.5 w-2.5 h-2.5 rounded-full bg-primary ring-4 ring-surface" />
                    <div className="flex flex-wrap items-center gap-gutter-sm">
                      <span className="font-mono text-mono-sm text-primary">{a.taskCode}</span>
                      <span className="font-label text-label-sm text-outline">
                        {formatRelativeTime(a.createdAt)}
                      </span>
                    </div>
                    <p className="mt-1 font-body text-body-md text-on-surface-variant">{a.note}</p>
                  </li>
                ))}
              </ol>
            )}
          </Tabs.Content>
        </Tabs.Root>
      </main>

      <Modal open={editOpen} onOpenChange={setEditOpen} title="Edit Employee Details">
        <form onSubmit={handleSaveEdit} className="space-y-gutter-md">
          <div className="space-y-1">
            <label className="block font-label text-label-md text-on-surface">Full Name</label>
            <input
              type="text"
              required
              value={editForm.name}
              onChange={(e) => setEditForm({ ...editForm, name: e.target.value })}
              className="w-full rounded border border-outline-variant bg-surface px-gutter-md py-1.5 font-body text-body-md text-on-surface"
            />
          </div>
          <div className="grid grid-cols-2 gap-gutter-md">
            <div className="space-y-1">
              <label className="block font-label text-label-md text-on-surface">Phone</label>
              <input
                type="tel"
                value={editForm.phone}
                onChange={(e) => setEditForm({ ...editForm, phone: e.target.value })}
                className="w-full rounded border border-outline-variant bg-surface px-gutter-md py-1.5 font-body text-body-md text-on-surface"
              />
            </div>
            <div className="space-y-1">
              <label className="block font-label text-label-md text-on-surface">Role</label>
              <select
                value={editForm.role}
                onChange={(e) => setEditForm({ ...editForm, role: e.target.value as UserRole })}
                className="w-full rounded border border-outline-variant bg-surface px-gutter-md py-1.5 font-body text-body-md text-on-surface"
              >
                <option value="EMPLOYEE">Employee</option>
                <option value="ADMIN">Admin</option>
              </select>
            </div>
          </div>
          <div className="space-y-1">
            <label className="block font-label text-label-md text-on-surface">Job Title</label>
            <input
              type="text"
              value={editForm.title}
              onChange={(e) => setEditForm({ ...editForm, title: e.target.value })}
              className="w-full rounded border border-outline-variant bg-surface px-gutter-md py-1.5 font-body text-body-md text-on-surface"
            />
          </div>
          <div className="flex justify-end gap-gutter-sm pt-gutter-sm">
            <Button type="button" variant="secondary" onClick={() => setEditOpen(false)}>
              Cancel
            </Button>
            <Button type="submit" loading={saving}>
              Save Changes
            </Button>
          </div>
        </form>
      </Modal>
    </>
  );
}
