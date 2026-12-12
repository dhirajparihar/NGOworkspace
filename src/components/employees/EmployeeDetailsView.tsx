'use client';

import React, { useEffect, useMemo, useState } from 'react';
import { AppLink as Link } from '@/components/ui/AppLink';
import { useRouter } from 'next/navigation';
import * as Tabs from '@radix-ui/react-tabs';
import {
  ArrowRightLeft,
  ChevronRight,
  Edit,
  KeyRound,
  LogOut,
  MessageCircle,
  Monitor,
  Phone,
  Plus,
  Search,
  UserCheck,
  UserX,
} from 'lucide-react';
import { Button } from '@/components/ui/Button';
import { AccountStatusBadge, PriorityIndicator, StatusBadge } from '@/components/ui/Badge';
import { Modal } from '@/components/ui/Modal';
import { useToast } from '@/components/ui/Toast';
import {
  cn,
  formatDate,
  formatRelativeTime,
  getInitials,
  handleRowKeyDown,
  normalizeWhatsAppPhone,
} from '@/lib/utils';
import { validatePasswordStrength } from '@/lib/auth/password-rules';
import { getDueUrgency } from '@/lib/tasks/task-workspace-helpers';
import { AccountStatus, TaskPriority, TaskStatus, UserRole } from '@/models/constants';
import {
  CredentialsSharePanel,
  EmployeePasswordField,
} from './EmployeePasswordField';

export interface EmployeeProfileDTO {
  id: string;
  name: string;
  email: string;
  phone: string;
  title: string;
  role: UserRole;
  status: AccountStatus;
  mustChangePassword?: boolean;
  lastActivityAt: string | null;
}

export interface EmployeeTaskItemDTO {
  id: string;
  code: string;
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

export interface EmployeeSessionDTO {
  id: string;
  deviceLabel: string;
  ipAddress: string;
  lastSeenAt: string;
  rememberMe: boolean;
  isCurrent: boolean;
}

export function EmployeeDetailsView({
  currentUserId,
  initialEmployee,
  tasks,
  activities,
  initialSessions = [],
  teammates = [],
}: {
  currentUserId: string;
  initialEmployee: EmployeeProfileDTO;
  tasks: EmployeeTaskItemDTO[];
  activities: EmployeeActivityItemDTO[];
  initialSessions?: EmployeeSessionDTO[];
  teammates?: Array<{ id: string; name: string }>;
}) {
  const router = useRouter();
  const { showToast } = useToast();

  const [emp, setEmp] = useState<EmployeeProfileDTO>(initialEmployee);
  useEffect(() => {
    setEmp(initialEmployee);
  }, [initialEmployee]);

  const [sessions, setSessions] = useState<EmployeeSessionDTO[]>(initialSessions);
  useEffect(() => {
    setSessions(initialSessions);
  }, [initialSessions]);

  const [activeTab, setActiveTab] = useState<
    'assignments' | 'completed' | 'contributions' | 'activity' | 'sessions'
  >('assignments');
  const [search, setSearch] = useState('');
  const [overdueOnly, setOverdueOnly] = useState(false);

  // Edit profile modal
  const [editOpen, setEditOpen] = useState(false);
  const [saving, setSaving] = useState(false);
  const [editForm, setEditForm] = useState({
    name: emp.name,
    phone: emp.phone,
    title: emp.title,
    role: emp.role,
  });

  // Set / Reset password modal
  const [resetModalOpen, setResetModalOpen] = useState(false);
  const [resetPasswordInput, setResetPasswordInput] = useState('');
  const [resetRequireChange, setResetRequireChange] = useState(false);
  const [resettingPw, setResettingPw] = useState(false);
  const [sharedPassword, setSharedPassword] = useState<string | null>(null);

  // Bulk transfer active tasks
  const [selectedTaskIds, setSelectedTaskIds] = useState<string[]>([]);
  const [transferModalOpen, setTransferModalOpen] = useState(false);
  const [transferTargetId, setTransferTargetId] = useState('');
  const [transferring, setTransferring] = useState(false);

  // Account status change
  const [statusBusy, setStatusBusy] = useState(false);
  const [revokingSessionId, setRevokingSessionId] = useState<string | null>(null);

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
      if (q && !`${t.code} ${t.clientName} ${t.serviceName}`.toLowerCase().includes(q)) {
        return false;
      }
      return true;
    });
  }, [currentAssignments, overdueOnly, search, nowMs]);

  const waDigits = normalizeWhatsAppPhone(emp.phone);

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
      showToast('Employee details updated.');
      router.refresh();
    } catch {
      showToast('Network error while saving employee details.', 'error');
    } finally {
      setSaving(false);
    }
  }

  async function handleSubmitResetPassword(e: React.FormEvent) {
    e.preventDefault();
    if (!validatePasswordStrength(resetPasswordInput).valid) {
      showToast(
        'Password must be at least 8 characters with uppercase, number, and symbol.',
        'error'
      );
      return;
    }
    setResettingPw(true);
    try {
      const res = await fetch(`/api/employees/${emp.id}/reset-password`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          password: resetPasswordInput,
          requirePasswordChange: resetRequireChange,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        showToast(data.error?.message || 'Failed to update password.', 'error');
        return;
      }
      setEmp((prev) => ({
        ...prev,
        mustChangePassword: Boolean(data.mustChangePassword),
      }));
      setSessions([]);
      setResetModalOpen(false);
      setSharedPassword(data.password || data.temporaryPassword);
      showToast(`Password updated for ${emp.name}.`);
      router.refresh();
    } finally {
      setResettingPw(false);
    }
  }

  async function handleToggleAccountStatus() {
    if (emp.id === currentUserId) return;
    setStatusBusy(true);
    try {
      if (emp.status === 'INACTIVE') {
        const res = await fetch(`/api/employees/${emp.id}`, {
          method: 'PATCH',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ status: 'ACTIVE' }),
        });
        if (!res.ok) {
          const data = await res.json().catch(() => ({}));
          showToast(data.error?.message || 'Unable to reactivate account.', 'error');
          return;
        }
        setEmp((prev) => ({ ...prev, status: 'ACTIVE' }));
        showToast(`${emp.name} reactivated.`);
        router.refresh();
      } else {
        const res = await fetch(`/api/employees/${emp.id}/deactivate`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ resolution: 'RELEASE_TO_POOL' }),
        });
        const data = await res.json().catch(() => ({}));
        if (!res.ok) {
          showToast(data.error?.message || 'Unable to deactivate account.', 'error');
          return;
        }
        setEmp((prev) => ({ ...prev, status: 'INACTIVE' }));
        setSessions([]);
        showToast(
          `${emp.name} deactivated (${data.affectedTaskCount ?? 0} task(s) moved to pool).`
        );
        router.refresh();
      }
    } finally {
      setStatusBusy(false);
    }
  }

  async function handleRevokeSession(sessionId: string) {
    setRevokingSessionId(sessionId);
    try {
      const res = await fetch(`/api/sessions/${sessionId}`, { method: 'DELETE' });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        showToast(data.error?.message || 'Unable to revoke session.', 'error');
        return;
      }
      setSessions((prev) => prev.filter((s) => s.id !== sessionId));
      showToast('Device signed out.');
      router.refresh();
    } finally {
      setRevokingSessionId(null);
    }
  }

  async function handleBulkTransfer(e: React.FormEvent) {
    e.preventDefault();
    if (selectedTaskIds.length === 0) return;
    setTransferring(true);
    try {
      const res = await fetch('/api/tasks/bulk', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          taskIds: selectedTaskIds,
          action: transferTargetId ? 'REASSIGN' : 'RELEASE_TO_POOL',
          ownerId: transferTargetId || undefined,
          handoverNote: transferTargetId
            ? undefined
            : `Released from ${emp.name} via employee workload view.`,
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        showToast(data.error?.message || 'Unable to transfer tasks.', 'error');
        return;
      }
      const okCount = Array.isArray(data.results)
        ? data.results.filter((r: { ok: boolean }) => r.ok).length
        : selectedTaskIds.length;
      showToast(`Transferred ${okCount} task(s).`);
      setSelectedTaskIds([]);
      setTransferModalOpen(false);
      router.refresh();
    } finally {
      setTransferring(false);
    }
  }

  const allFilteredSelected =
    filteredAssignments.length > 0 &&
    filteredAssignments.every((t) => selectedTaskIds.includes(t.id));

  function toggleTaskSelection(id: string) {
    setSelectedTaskIds((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id]
    );
  }

  function toggleSelectAllFiltered() {
    if (allFilteredSelected) {
      const visibleSet = new Set(filteredAssignments.map((t) => t.id));
      setSelectedTaskIds((prev) => prev.filter((id) => !visibleSet.has(id)));
    } else {
      const next = new Set(selectedTaskIds);
      filteredAssignments.forEach((t) => next.add(t.id));
      setSelectedTaskIds(Array.from(next));
    }
  }

  return (
    <>
      <header className="sticky top-0 z-20 px-gutter-lg lg:px-gutter-xl py-gutter-md border-b border-outline-variant bg-surface flex flex-wrap items-center justify-between gap-gutter-md shrink-0">
        <div className="space-y-1 min-w-0">
          <nav
            aria-label="Breadcrumb"
            className="flex items-center gap-gutter-xs text-on-surface-variant"
          >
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
            {emp.mustChangePassword && (
              <span className="px-2 py-0.5 rounded bg-warning-container text-on-warning-container font-label text-label-sm">
                Password Change Due
              </span>
            )}
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-gutter-sm">
          <Button
            variant="secondary"
            onClick={() => {
              setResetPasswordInput('');
              setResetRequireChange(false);
              setResetModalOpen(true);
            }}
          >
            <KeyRound className="w-4 h-4 text-on-surface-variant" />
            <span>Set Password</span>
          </Button>
          <Button variant="secondary" onClick={openEditModal}>
            <Edit className="w-4 h-4 text-on-surface-variant" />
            <span>Edit Details</span>
          </Button>
          {emp.id !== currentUserId && (
            <Button
              variant={emp.status === 'ACTIVE' ? 'secondary' : 'primary'}
              loading={statusBusy}
              onClick={handleToggleAccountStatus}
            >
              {emp.status === 'ACTIVE' ? (
                <>
                  <UserX className="w-4 h-4 text-error" />
                  <span>Deactivate</span>
                </>
              ) : (
                <>
                  <UserCheck className="w-4 h-4" />
                  <span>Reactivate</span>
                </>
              )}
            </Button>
          )}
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
              <dt className="font-label text-label-sm text-on-surface-variant">Phone / WhatsApp</dt>
              <dd className="mt-0.5 font-body text-body-md text-on-surface tabular-nums">
                {emp.phone ? (
                  <div className="flex items-center gap-2">
                    <a
                      href={`tel:${emp.phone.replace(/\s+/g, '')}`}
                      className="inline-flex items-center gap-1 hover:text-primary"
                    >
                      <Phone className="w-3.5 h-3.5 text-outline" />
                      <span>{emp.phone}</span>
                    </a>
                    {waDigits && (
                      <a
                        href={`https://wa.me/${waDigits}`}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded bg-success-container text-on-success-container font-label text-label-sm hover:opacity-90"
                      >
                        <MessageCircle className="w-3 h-3" />
                        <span>Chat</span>
                      </a>
                    )}
                  </div>
                ) : (
                  '—'
                )}
              </dd>
            </div>
            <div>
              <dt className="font-label text-label-sm text-on-surface-variant">
                Role &amp; Capacity
              </dt>
              <dd className="mt-0.5 font-body text-body-md text-on-surface">
                {emp.title} ({emp.role === 'ADMIN' ? 'Admin' : 'Employee'}) · {workloadLabel}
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
            <span className="font-label text-label-md text-on-surface-variant">
              Tasks Worked On
            </span>
            <p className="mt-gutter-xs font-headline text-headline-lg text-on-surface tabular-nums">
              {tasks.length}
            </p>
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('completed')}
            className="text-left rounded-md border border-outline-variant bg-surface p-gutter-md hover:border-primary"
          >
            <span className="font-label text-label-md text-on-surface-variant">
              Completed Tasks
            </span>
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
            <Tabs.Trigger
              value="sessions"
              className="py-gutter-md border-b-2 border-transparent data-[state=active]:border-primary data-[state=active]:text-primary text-on-surface-variant hover:text-on-surface font-label text-label-lg whitespace-nowrap"
            >
              Active Sessions ({sessions.length})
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

              <div className="flex flex-wrap items-center gap-gutter-sm">
                {overdueOnly && (
                  <button
                    type="button"
                    onClick={() => setOverdueOnly(false)}
                    className="font-label text-label-md text-primary hover:underline"
                  >
                    Showing overdue only · Clear
                  </button>
                )}
                {selectedTaskIds.length > 0 && (
                  <Button
                    size="sm"
                    variant="secondary"
                    onClick={() => {
                      setTransferTargetId('');
                      setTransferModalOpen(true);
                    }}
                  >
                    <ArrowRightLeft className="w-3.5 h-3.5 text-primary" />
                    <span>Transfer Selected ({selectedTaskIds.length})</span>
                  </Button>
                )}
              </div>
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
                      <th className="w-10 px-gutter-md py-gutter-sm">
                        <input
                          type="checkbox"
                          checked={allFilteredSelected}
                          onChange={toggleSelectAllFiltered}
                          aria-label="Select all visible assignments"
                          className="w-4 h-4 rounded-sm border-outline-variant text-primary focus:ring-primary"
                        />
                      </th>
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
                          <td
                            className="px-gutter-md py-gutter-sm"
                            onClick={(e) => e.stopPropagation()}
                          >
                            <input
                              type="checkbox"
                              checked={selectedTaskIds.includes(t.id)}
                              onChange={() => toggleTaskSelection(t.id)}
                              aria-label={`Select task ${t.code}`}
                              className="w-4 h-4 rounded-sm border-outline-variant text-primary focus:ring-primary"
                            />
                          </td>
                          <td className="px-gutter-md py-gutter-sm">
                            <div className="flex flex-col">
                              <span className="font-label text-label-lg text-on-surface">
                                {t.clientName}
                              </span>
                              <span className="font-mono text-mono-sm text-outline">
                                {t.code}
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
                        Service Type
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
                          <span className="font-label text-label-lg text-on-surface">
                            {t.serviceName}
                          </span>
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
                        Service Type
                      </th>
                      <th className="px-gutter-md py-gutter-sm font-label text-label-md text-on-surface-variant">
                        Client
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
                          <span className="font-label text-label-lg text-on-surface">
                            {t.serviceName}
                          </span>
                        </td>
                        <td className="px-gutter-md py-gutter-sm font-body text-body-md text-on-surface-variant">
                          {t.clientName}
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
                      <Link
                        href={`/tasks/${a.taskId}`}
                        className="font-mono text-mono-sm text-primary hover:underline"
                      >
                        {a.taskCode || 'Task'}
                      </Link>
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

          <Tabs.Content value="sessions" className="divide-y divide-outline-variant">
            {sessions.length === 0 ? (
              <div className="p-gutter-xl text-center font-body text-body-md text-on-surface-variant">
                No active signed-in devices for {emp.name}.
              </div>
            ) : (
              sessions.map((sess) => (
                <div
                  key={sess.id}
                  className="px-gutter-lg py-gutter-md flex flex-wrap items-center justify-between gap-gutter-md"
                >
                  <div className="flex items-start gap-3 min-w-0">
                    <Monitor className="w-4 h-4 text-primary mt-0.5 shrink-0" />
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-label text-label-lg text-on-surface">
                          {sess.deviceLabel}
                        </span>
                        {sess.isCurrent && (
                          <span className="px-1.5 py-0.5 rounded bg-primary-container text-on-primary-container font-label text-label-sm">
                            This Device
                          </span>
                        )}
                        {sess.rememberMe && (
                          <span className="px-1.5 py-0.5 rounded bg-surface-container text-on-surface-variant font-label text-[11px]">
                            Remembered
                          </span>
                        )}
                      </div>
                      <p className="font-body text-body-sm text-outline tabular-nums">
                        IP: {sess.ipAddress} · Last active {formatRelativeTime(sess.lastSeenAt)}
                      </p>
                    </div>
                  </div>
                  {!sess.isCurrent && (
                    <Button
                      size="sm"
                      variant="secondary"
                      loading={revokingSessionId === sess.id}
                      onClick={() => handleRevokeSession(sess.id)}
                    >
                      <LogOut className="w-3.5 h-3.5 text-error" />
                      <span>Force Sign Out</span>
                    </Button>
                  )}
                </div>
              ))
            )}
          </Tabs.Content>
        </Tabs.Root>
      </main>

      {/* Edit Profile Modal */}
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
                className="w-full rounded border border-outline-variant bg-surface px-gutter-md py-1.5 font-body text-body-md text-on-surface tabular-nums"
              />
            </div>
            <div className="space-y-1">
              <label className="block font-label text-label-md text-on-surface">Role</label>
              <select
                value={editForm.role}
                disabled={emp.id === currentUserId}
                onChange={(e) => setEditForm({ ...editForm, role: e.target.value as UserRole })}
                className="w-full rounded border border-outline-variant bg-surface px-gutter-md py-1.5 font-body text-body-md text-on-surface disabled:opacity-60"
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

      {/* Set Password Modal */}
      <Modal
        open={resetModalOpen}
        onOpenChange={setResetModalOpen}
        title={`Set Password · ${emp.name}`}
        description="Updates password immediately and signs out all active sessions for this user."
      >
        <form onSubmit={handleSubmitResetPassword} className="space-y-gutter-md">
          <EmployeePasswordField
            label="New Password"
            value={resetPasswordInput}
            onChange={setResetPasswordInput}
            requireChange={resetRequireChange}
            onRequireChange={setResetRequireChange}
          />
          <div className="flex justify-end gap-gutter-sm pt-gutter-sm">
            <Button
              type="button"
              variant="secondary"
              onClick={() => setResetModalOpen(false)}
            >
              Cancel
            </Button>
            <Button type="submit" loading={resettingPw}>
              Update Password
            </Button>
          </div>
        </form>
      </Modal>

      {/* Share Updated Password Modal */}
      <Modal
        open={Boolean(sharedPassword)}
        onOpenChange={(o) => !o && setSharedPassword(null)}
        title={`Password Updated · ${emp.name}`}
        description="Previous active sessions were signed out. Share the new credentials below."
      >
        {sharedPassword && (
          <CredentialsSharePanel
            name={emp.name}
            email={emp.email}
            password={sharedPassword}
            phone={emp.phone}
            isReset
            onDone={() => setSharedPassword(null)}
          />
        )}
      </Modal>

      {/* Bulk Task Transfer Modal */}
      <Modal
        open={transferModalOpen}
        onOpenChange={setTransferModalOpen}
        title={`Transfer ${selectedTaskIds.length} Task(s)`}
        description="Reassign selected tasks to another teammate or return them to Open Pool."
      >
        <form onSubmit={handleBulkTransfer} className="space-y-gutter-md">
          <div className="space-y-1">
            <label className="block font-label text-label-md text-on-surface">
              Target Owner
            </label>
            <select
              value={transferTargetId}
              onChange={(e) => setTransferTargetId(e.target.value)}
              className="w-full rounded border border-outline-variant bg-surface px-gutter-md py-1.5 font-body text-body-md text-on-surface"
            >
              <option value="">Return to Open Pool (Unassigned)</option>
              {teammates.map((tm) => (
                <option key={tm.id} value={tm.id}>
                  {tm.name}
                </option>
              ))}
            </select>
          </div>
          <div className="flex justify-end gap-gutter-sm pt-gutter-sm">
            <Button
              type="button"
              variant="secondary"
              onClick={() => setTransferModalOpen(false)}
            >
              Cancel
            </Button>
            <Button type="submit" loading={transferring}>
              Transfer Tasks
            </Button>
          </div>
        </form>
      </Modal>
    </>
  );
}
