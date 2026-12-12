'use client';

import React, { useEffect, useMemo, useState } from 'react';
import { AppLink as Link } from '@/components/ui/AppLink';
import { useRouter } from 'next/navigation';
import * as DropdownMenu from '@radix-ui/react-dropdown-menu';
import {
  AlertTriangle,
  MessageCircle,
  MoreHorizontal,
  Phone,
  Plus,
  Search,
  Users,
} from 'lucide-react';
import { Button } from '@/components/ui/Button';
import { Input } from '@/components/ui/FormControls';
import { PageHeader } from '@/components/ui/PageHeader';
import { AccountStatusBadge, NumericBadge } from '@/components/ui/Badge';
import { SlideOverDrawer } from '@/components/ui/Drawer';
import { Modal } from '@/components/ui/Modal';
import { useToast } from '@/components/ui/Toast';
import {
  cn,
  formatRelativeTime,
  getInitials,
  handleRowKeyDown,
  normalizeWhatsAppPhone,
} from '@/lib/utils';
import { validatePasswordStrength } from '@/lib/auth/password-rules';
import { AccountStatus, UserRole } from '@/models/constants';
import {
  CredentialsSharePanel,
  EmployeePasswordField,
} from './EmployeePasswordField';

export interface EmployeeRowDTO {
  id: string;
  name: string;
  email: string;
  phone: string;
  title: string;
  role: UserRole;
  status: AccountStatus;
  mustChangePassword?: boolean;
  activeTasks: number;
  overdueTasks: number;
  tasksWorkedOn: number;
  completedTasks: number;
  lastActivityAt: string | null;
}

type ScopeTab = 'all' | 'active' | 'inactive' | 'admins' | 'overdue';

export function AdminEmployeesView({
  initialEmployees,
  currentUserId,
}: {
  initialEmployees: EmployeeRowDTO[];
  currentUserId: string;
}) {
  const router = useRouter();
  const { showToast } = useToast();

  const [employees, setEmployees] = useState<EmployeeRowDTO[]>(initialEmployees);
  useEffect(() => {
    setEmployees(initialEmployees);
  }, [initialEmployees]);

  const [search, setSearch] = useState('');
  const [scope, setScope] = useState<ScopeTab>('all');
  const [sortBy, setSortBy] = useState<'name' | 'active' | 'overdue' | 'activity'>('name');

  // Add Employee Drawer
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [saving, setSaving] = useState(false);
  const [form, setForm] = useState({
    name: '',
    email: '',
    phone: '',
    title: 'Compliance Consultant',
    role: 'EMPLOYEE' as UserRole,
    password: '',
    requirePasswordChange: false,
  });
  const [createdCreds, setCreatedCreds] = useState<{
    name: string;
    email: string;
    phone: string;
    password: string;
  } | null>(null);

  // Quick Edit Modal (directly from directory)
  const [editTarget, setEditTarget] = useState<EmployeeRowDTO | null>(null);
  const [editForm, setEditForm] = useState({
    name: '',
    phone: '',
    title: '',
    role: 'EMPLOYEE' as UserRole,
  });
  const [savingEdit, setSavingEdit] = useState(false);

  // Set / Reset Password Modal
  const [resetTarget, setResetTarget] = useState<EmployeeRowDTO | null>(null);
  const [resetPasswordInput, setResetPasswordInput] = useState('');
  const [resetRequireChange, setResetRequireChange] = useState(false);
  const [resettingPw, setResettingPw] = useState(false);
  const [resetCreds, setResetCreds] = useState<{
    name: string;
    email: string;
    phone: string;
    password: string;
  } | null>(null);

  // Deactivate Modal
  const [deactivateTarget, setDeactivateTarget] = useState<EmployeeRowDTO | null>(null);
  const [resolution, setResolution] = useState<'REASSIGN' | 'RELEASE_TO_POOL'>('REASSIGN');
  const [reassignTargetId, setReassignTargetId] = useState('');
  const [deactivating, setDeactivating] = useState(false);

  const tabCounts = useMemo(() => {
    return {
      all: employees.length,
      active: employees.filter((e) => e.status === 'ACTIVE').length,
      inactive: employees.filter((e) => e.status === 'INACTIVE').length,
      admins: employees.filter((e) => e.role === 'ADMIN').length,
      overdue: employees.filter((e) => e.overdueTasks > 0).length,
    };
  }, [employees]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    const list = employees.filter((e) => {
      if (scope === 'active' && e.status !== 'ACTIVE') return false;
      if (scope === 'inactive' && e.status !== 'INACTIVE') return false;
      if (scope === 'admins' && e.role !== 'ADMIN') return false;
      if (scope === 'overdue' && e.overdueTasks <= 0) return false;
      if (q && !`${e.name} ${e.email} ${e.phone} ${e.title}`.toLowerCase().includes(q)) {
        return false;
      }
      return true;
    });
    if (sortBy === 'active') {
      return [...list].sort(
        (a, b) => b.activeTasks - a.activeTasks || a.name.localeCompare(b.name)
      );
    }
    if (sortBy === 'overdue') {
      return [...list].sort(
        (a, b) =>
          b.overdueTasks - a.overdueTasks ||
          b.activeTasks - a.activeTasks ||
          a.name.localeCompare(b.name)
      );
    }
    if (sortBy === 'activity') {
      return [...list].sort((a, b) => {
        const ta = a.lastActivityAt ? new Date(a.lastActivityAt).getTime() : 0;
        const tb = b.lastActivityAt ? new Date(b.lastActivityAt).getTime() : 0;
        return tb - ta;
      });
    }
    return [...list].sort((a, b) => a.name.localeCompare(b.name));
  }, [employees, search, scope, sortBy]);

  const activeReassignOptions = useMemo(
    () =>
      employees.filter(
        (e) => e.status === 'ACTIVE' && deactivateTarget && e.id !== deactivateTarget.id
      ),
    [employees, deactivateTarget]
  );

  function openAddDrawer() {
    setCreatedCreds(null);
    setForm({
      name: '',
      email: '',
      phone: '',
      title: 'Compliance Consultant',
      role: 'EMPLOYEE',
      password: '',
      requirePasswordChange: false,
    });
    setDrawerOpen(true);
  }

  function openEditModal(emp: EmployeeRowDTO) {
    setEditTarget(emp);
    setEditForm({
      name: emp.name,
      phone: emp.phone,
      title: emp.title,
      role: emp.role,
    });
  }

  function openResetPasswordModal(emp: EmployeeRowDTO) {
    setResetTarget(emp);
    setResetPasswordInput('');
    setResetRequireChange(false);
    setResetCreds(null);
  }

  async function handleCreateEmployee(e: React.FormEvent) {
    e.preventDefault();
    if (!validatePasswordStrength(form.password).valid) {
      showToast(
        'Password must be at least 8 characters with uppercase, number, and symbol.',
        'error'
      );
      return;
    }

    setSaving(true);
    try {
      const res = await fetch('/api/employees', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(form),
      });
      const data = await res.json();
      if (!res.ok) {
        showToast(data.error?.message || 'Unable to create employee.', 'error');
        return;
      }
      setEmployees((prev) => [...prev, data.employee]);
      setCreatedCreds({
        name: data.employee.name,
        email: data.employee.email,
        phone: data.employee.phone || form.phone,
        password: data.password || data.temporaryPassword,
      });
      showToast(`Created account for ${data.employee.name}`);
      router.refresh();
    } finally {
      setSaving(false);
    }
  }

  async function handleSaveQuickEdit(e: React.FormEvent) {
    e.preventDefault();
    if (!editTarget) return;
    setSavingEdit(true);
    try {
      const res = await fetch(`/api/employees/${editTarget.id}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(editForm),
      });
      const data = await res.json();
      if (!res.ok) {
        showToast(data.error?.message || 'Unable to update employee.', 'error');
        return;
      }
      setEmployees((prev) =>
        prev.map((item) => (item.id === editTarget.id ? { ...item, ...data.employee } : item))
      );
      setEditTarget(null);
      showToast('Employee details updated.');
      router.refresh();
    } finally {
      setSavingEdit(false);
    }
  }

  async function handleSubmitResetPassword(e: React.FormEvent) {
    e.preventDefault();
    if (!resetTarget) return;
    if (!validatePasswordStrength(resetPasswordInput).valid) {
      showToast(
        'Password must be at least 8 characters with uppercase, number, and symbol.',
        'error'
      );
      return;
    }
    setResettingPw(true);
    try {
      const res = await fetch(`/api/employees/${resetTarget.id}/reset-password`, {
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
      setEmployees((prev) =>
        prev.map((item) =>
          item.id === resetTarget.id
            ? { ...item, mustChangePassword: Boolean(data.mustChangePassword) }
            : item
        )
      );
      setResetCreds({
        name: data.name,
        email: data.email,
        phone: data.phone || resetTarget.phone,
        password: data.password || data.temporaryPassword,
      });
      setResetTarget(null);
      showToast(`Password updated for ${data.name}.`);
      router.refresh();
    } finally {
      setResettingPw(false);
    }
  }

  async function handleReactivate(emp: EmployeeRowDTO) {
    const res = await fetch(`/api/employees/${emp.id}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ status: 'ACTIVE' }),
    });
    if (!res.ok) {
      const data = await res.json().catch(() => ({}));
      showToast(data.error?.message || 'Unable to reactivate employee.', 'error');
      return;
    }
    setEmployees((prev) =>
      prev.map((item) => (item.id === emp.id ? { ...item, status: 'ACTIVE' } : item))
    );
    showToast(`${emp.name} reactivated.`);
    router.refresh();
  }

  async function confirmDeactivate() {
    if (!deactivateTarget) return;
    if (
      deactivateTarget.activeTasks > 0 &&
      resolution === 'REASSIGN' &&
      !reassignTargetId
    ) {
      showToast('Select a teammate to reassign active tasks to.', 'error');
      return;
    }
    setDeactivating(true);
    try {
      const res = await fetch(`/api/employees/${deactivateTarget.id}/deactivate`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          resolution,
          targetEmployeeId: resolution === 'REASSIGN' ? reassignTargetId : undefined,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        showToast(data.error?.message || 'Unable to deactivate employee.', 'error');
        return;
      }
      const movedCount =
        typeof data.affectedTaskCount === 'number'
          ? data.affectedTaskCount
          : deactivateTarget.activeTasks;
      setEmployees((prev) =>
        prev.map((item) => {
          if (item.id === deactivateTarget.id) {
            return { ...item, status: 'INACTIVE', activeTasks: 0, overdueTasks: 0 };
          }
          if (resolution === 'REASSIGN' && item.id === reassignTargetId) {
            return { ...item, activeTasks: item.activeTasks + movedCount };
          }
          return item;
        })
      );
      setDeactivateTarget(null);
      showToast(
        `${deactivateTarget.name} deactivated (${data.affectedTaskCount} active task(s) updated).`
      );
      router.refresh();
    } finally {
      setDeactivating(false);
    }
  }

  return (
    <>
      <div className="flex flex-col lg:shrink-0 lg:h-screen lg:max-h-screen lg:overflow-hidden">
        <PageHeader
          title="Employees"
          badge={<NumericBadge count={employees.length} />}
          tabs={
            <div className="flex flex-wrap items-center gap-1 ml-1">
              {(
                [
                  { key: 'all', label: 'All', count: tabCounts.all },
                  { key: 'active', label: 'Active', count: tabCounts.active },
                  { key: 'inactive', label: 'Inactive', count: tabCounts.inactive },
                  { key: 'admins', label: 'Admins', count: tabCounts.admins },
                  { key: 'overdue', label: 'Overdue', count: tabCounts.overdue },
                ] as const
              ).map((t) => (
                <button
                  key={t.key}
                  type="button"
                  onClick={() => setScope(t.key)}
                  className={cn(
                    'inline-flex items-center gap-1 px-2 py-1 rounded font-label text-label-md transition-colors',
                    scope === t.key
                      ? t.key === 'overdue' && t.count > 0
                        ? 'bg-error-container text-on-error-container'
                        : 'bg-primary text-on-primary'
                      : 'text-on-surface-variant hover:bg-surface-container hover:text-on-surface'
                  )}
                >
                  <span>{t.label}</span>
                  <span
                    className={cn(
                      'px-1.5 py-0.2 rounded text-[11px] tabular-nums',
                      scope === t.key ? 'bg-white/20' : 'bg-surface-container text-outline'
                    )}
                  >
                    {t.count}
                  </span>
                </button>
              ))}
            </div>
          }
          actions={
            <Button onClick={openAddDrawer}>
              <Plus className="w-4 h-4" aria-hidden="true" />
              <span>Add Employee</span>
            </Button>
          }
        />

        <div className="px-gutter-lg lg:px-gutter-xl py-gutter-sm border-b border-outline-variant bg-surface-container-low flex flex-wrap items-center justify-between gap-gutter-sm shrink-0">
          <div className="relative w-full sm:w-80">
            <Search className="w-4 h-4 text-outline absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
            <Input
              type="search"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search name, email, phone, or title..."
              aria-label="Search employees"
              className="pl-8 pr-gutter-sm"
            />
          </div>

          <select
            aria-label="Sort employees"
            value={sortBy}
            onChange={(e) =>
              setSortBy(e.target.value as 'name' | 'active' | 'overdue' | 'activity')
            }
            className="pl-gutter-sm pr-7 py-1.5 rounded border border-outline-variant bg-surface text-on-surface font-label text-label-md"
          >
            <option value="name">Sort: Name (A–Z)</option>
            <option value="active">Sort: Most Active Tasks</option>
            <option value="overdue">Sort: Most Overdue</option>
            <option value="activity">Sort: Last Activity</option>
          </select>
        </div>

        <main className="flex-1 min-h-0 min-w-0 overflow-auto bg-surface">
          {filtered.length === 0 ? (
            <div className="p-section text-center space-y-gutter-md max-w-md mx-auto">
              <div className="w-10 h-10 rounded-full bg-surface-container text-on-surface-variant flex items-center justify-center mx-auto">
                <Users className="w-5 h-5" />
              </div>
              <p className="font-headline text-headline-sm text-on-surface">
                No employees match these filters
              </p>
              <Button
                variant="secondary"
                onClick={() => {
                  setSearch('');
                  setScope('all');
                }}
              >
                Clear filters
              </Button>
            </div>
          ) : (
            <table className="w-full border-collapse text-left">
              <thead className="bg-surface-container-low border-b border-outline-variant sticky top-0 z-10">
                <tr>
                  <th className="min-w-[240px] px-gutter-md py-2.5 font-label text-label-md text-on-surface-variant">
                    Employee
                  </th>
                  <th className="px-gutter-md py-2.5 font-label text-label-md text-on-surface-variant text-right">
                    Active
                  </th>
                  <th className="px-gutter-md py-2.5 font-label text-label-md text-on-surface-variant text-right">
                    Overdue
                  </th>
                  <th className="px-gutter-md py-2.5 font-label text-label-md text-on-surface-variant text-right hidden md:table-cell">
                    Worked On
                  </th>
                  <th className="px-gutter-md py-2.5 font-label text-label-md text-on-surface-variant text-right hidden sm:table-cell">
                    Completed
                  </th>
                  <th className="px-gutter-md py-2.5 font-label text-label-md text-on-surface-variant hidden sm:table-cell">
                    Status
                  </th>
                  <th className="px-gutter-md py-2.5 font-label text-label-md text-on-surface-variant hidden xl:table-cell">
                    Last Activity
                  </th>
                  <th className="px-gutter-sm py-gutter-sm w-10" />
                </tr>
              </thead>
              <tbody className="divide-y divide-outline-variant">
                {filtered.map((emp) => {
                  const waDigits = normalizeWhatsAppPhone(emp.phone);
                  return (
                    <tr
                      key={emp.id}
                      tabIndex={0}
                      onClick={() => router.push(`/admin/employees/${emp.id}`)}
                      onKeyDown={(e) =>
                        handleRowKeyDown(e, () => router.push(`/admin/employees/${emp.id}`))
                      }
                      className="hover:bg-surface-container-low focus-visible:outline-none focus-visible:bg-surface-container-low cursor-pointer transition-colors duration-state-change"
                    >
                      <td className="px-gutter-md py-2.5">
                        <div className="flex items-center gap-gutter-sm min-w-0">
                          <div className="w-8 h-8 rounded-full bg-primary-container text-on-primary-container flex items-center justify-center shrink-0">
                            <span className="font-label text-label-md">
                              {getInitials(emp.name)}
                            </span>
                          </div>
                          <div className="flex flex-col min-w-0">
                            <div className="flex flex-wrap items-center gap-gutter-xs">
                              <span className="font-label text-label-lg text-on-surface truncate">
                                {emp.name}
                              </span>
                              {emp.role === 'ADMIN' && (
                                <span className="px-1.5 py-0.5 rounded bg-primary-container text-on-primary-container font-label text-[11px] leading-none">
                                  Admin
                                </span>
                              )}
                              {emp.title && (
                                <span className="font-body text-body-sm text-outline truncate">
                                  · {emp.title}
                                </span>
                              )}
                            </div>
                            <div
                              className="flex flex-wrap items-center gap-x-2 gap-y-0.5 font-body text-body-sm text-on-surface-variant"
                              onClick={(e) => e.stopPropagation()}
                            >
                              <span className="truncate">{emp.email}</span>
                              {emp.phone && (
                                <span className="inline-flex items-center gap-1 tabular-nums text-outline">
                                  <a
                                    href={`tel:${emp.phone.replace(/\s+/g, '')}`}
                                    className="inline-flex items-center gap-0.5 hover:text-primary"
                                    title="Call"
                                  >
                                    <Phone className="w-3 h-3" />
                                    <span>{emp.phone}</span>
                                  </a>
                                  {waDigits && (
                                    <a
                                      href={`https://wa.me/${waDigits}`}
                                      target="_blank"
                                      rel="noopener noreferrer"
                                      className="inline-flex items-center text-success hover:opacity-80"
                                      title="WhatsApp"
                                      aria-label={`WhatsApp ${emp.name}`}
                                    >
                                      <MessageCircle className="w-3 h-3" />
                                    </a>
                                  )}
                                </span>
                              )}
                            </div>
                          </div>
                        </div>
                      </td>
                      <td className="px-gutter-md py-2.5 text-right tabular-nums">
                        <span className="inline-flex items-center justify-center px-2 py-0.5 rounded bg-info-container text-on-info-container font-label text-label-md">
                          {emp.activeTasks}
                        </span>
                      </td>
                      <td className="px-gutter-md py-2.5 text-right tabular-nums">
                        {emp.overdueTasks > 0 ? (
                          <span className="inline-flex items-center justify-center px-2 py-0.5 rounded bg-error-container text-on-error-container font-label text-label-md">
                            {emp.overdueTasks}
                          </span>
                        ) : (
                          <span className="font-body text-body-md text-outline">0</span>
                        )}
                      </td>
                      <td className="px-gutter-md py-2.5 text-right tabular-nums hidden md:table-cell font-body text-body-md text-on-surface">
                        {emp.tasksWorkedOn}
                      </td>
                      <td className="px-gutter-md py-2.5 text-right tabular-nums hidden sm:table-cell font-body text-body-md text-on-surface">
                        {emp.completedTasks}
                      </td>
                      <td className="px-gutter-md py-2.5 hidden sm:table-cell">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <AccountStatusBadge status={emp.status} />
                          {emp.mustChangePassword && (
                            <span
                              title="User will be asked to change password on next login"
                              className="px-1.5 py-0.5 rounded bg-warning-container text-on-warning-container font-label text-[11px] leading-none"
                            >
                              PW Change Due
                            </span>
                          )}
                        </div>
                      </td>
                      <td className="px-gutter-md py-2.5 tabular-nums hidden xl:table-cell font-body text-body-sm text-on-surface-variant">
                        {formatRelativeTime(emp.lastActivityAt)}
                      </td>
                      <td
                        className="px-gutter-sm py-gutter-sm text-right"
                        onClick={(e) => e.stopPropagation()}
                      >
                        <DropdownMenu.Root>
                          <DropdownMenu.Trigger asChild>
                            <button
                              type="button"
                              aria-label={`Actions for ${emp.name}`}
                              className="inline-flex items-center justify-center w-7 h-7 rounded text-on-surface-variant hover:bg-surface-container"
                            >
                              <MoreHorizontal className="w-4 h-4" />
                            </button>
                          </DropdownMenu.Trigger>
                          <DropdownMenu.Portal>
                            <DropdownMenu.Content
                              align="end"
                              className="z-50 w-48 rounded-md bg-surface border border-outline-variant shadow-overlay py-1"
                            >
                              <DropdownMenu.Item asChild>
                                <Link
                                  href={`/admin/employees/${emp.id}`}
                                  className="block px-gutter-md py-1.5 font-body text-body-md text-on-surface hover:bg-surface-container-low outline-none"
                                >
                                  View Profile &amp; Sessions
                                </Link>
                              </DropdownMenu.Item>
                              <DropdownMenu.Item
                                onSelect={() => openEditModal(emp)}
                                className="px-gutter-md py-1.5 font-body text-body-md text-on-surface hover:bg-surface-container-low cursor-pointer outline-none"
                              >
                                Edit Details
                              </DropdownMenu.Item>
                              <DropdownMenu.Item asChild>
                                <Link
                                  href={`/tasks/new?ownerId=${emp.id}`}
                                  className="block px-gutter-md py-1.5 font-body text-body-md text-on-surface hover:bg-surface-container-low outline-none"
                                >
                                  Assign Task
                                </Link>
                              </DropdownMenu.Item>
                              <DropdownMenu.Item
                                onSelect={() => openResetPasswordModal(emp)}
                                className="px-gutter-md py-1.5 font-body text-body-md text-on-surface hover:bg-surface-container-low cursor-pointer outline-none"
                              >
                                Set / Reset Password
                              </DropdownMenu.Item>
                              {emp.id !== currentUserId && (
                                <>
                                  <DropdownMenu.Separator className="my-1 border-t border-outline-variant" />
                                  {emp.status === 'ACTIVE' ? (
                                    <DropdownMenu.Item
                                      onSelect={() => {
                                        setDeactivateTarget(emp);
                                        setResolution('REASSIGN');
                                        setReassignTargetId('');
                                      }}
                                      className="px-gutter-md py-1.5 font-body text-body-md text-error hover:bg-error-container/40 cursor-pointer outline-none"
                                    >
                                      Deactivate Account
                                    </DropdownMenu.Item>
                                  ) : (
                                    <DropdownMenu.Item
                                      onSelect={() => handleReactivate(emp)}
                                      className="px-gutter-md py-1.5 font-body text-body-md text-success hover:bg-success-container/40 cursor-pointer outline-none"
                                    >
                                      Reactivate Account
                                    </DropdownMenu.Item>
                                  )}
                                </>
                              )}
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

      {/* Add Employee Drawer */}
      <SlideOverDrawer
        open={drawerOpen}
        onOpenChange={setDrawerOpen}
        title={createdCreds ? 'Employee Account Created' : 'Add Employee'}
        subtitle={
          createdCreds
            ? 'Share login credentials via Copy or WhatsApp.'
            : 'Create an employee account and set their password directly.'
        }
      >
        {createdCreds ? (
          <div className="space-y-gutter-lg">
            <div className="rounded-md border border-success bg-success-container text-on-success-container p-gutter-md space-y-1">
              <p className="font-label text-label-lg">{createdCreds.name}</p>
              <p className="font-body text-body-sm">
                Account is active and ready for immediate sign-in.
              </p>
            </div>
            <CredentialsSharePanel
              name={createdCreds.name}
              email={createdCreds.email}
              password={createdCreds.password}
              phone={createdCreds.phone}
              onDone={() => setDrawerOpen(false)}
            />
          </div>
        ) : (
          <form onSubmit={handleCreateEmployee} className="space-y-gutter-md">
            <div className="grid grid-cols-2 gap-gutter-md">
              <div className="space-y-1">
                <label className="block font-label text-label-md text-on-surface">
                  Assigned Role
                </label>
                <select
                  value={form.role}
                  onChange={(e) => setForm({ ...form, role: e.target.value as UserRole })}
                  className="w-full rounded border border-outline-variant bg-surface px-gutter-md py-1.5 font-body text-body-md text-on-surface"
                >
                  <option value="EMPLOYEE">Employee</option>
                  <option value="ADMIN">Admin</option>
                </select>
              </div>
              <div className="space-y-1">
                <label className="block font-label text-label-md text-on-surface">Job Title</label>
                <input
                  type="text"
                  value={form.title}
                  onChange={(e) => setForm({ ...form, title: e.target.value })}
                  className="w-full rounded border border-outline-variant bg-surface px-gutter-md py-1.5 font-body text-body-md text-on-surface"
                />
              </div>
            </div>

            <div className="space-y-1">
              <label className="block font-label text-label-md text-on-surface">
                Full Name <span className="text-error">*</span>
              </label>
              <input
                type="text"
                required
                value={form.name}
                onChange={(e) => setForm({ ...form, name: e.target.value })}
                placeholder="e.g. Rohan Sharma"
                className="w-full rounded border border-outline-variant bg-surface px-gutter-md py-1.5 font-body text-body-md text-on-surface"
              />
            </div>

            <div className="space-y-1">
              <label className="block font-label text-label-md text-on-surface">
                Email / Username <span className="text-error">*</span>
              </label>
              <input
                type="email"
                required
                value={form.email}
                onChange={(e) => setForm({ ...form, email: e.target.value })}
                placeholder="rohan@ngojankari.in"
                className="w-full rounded border border-outline-variant bg-surface px-gutter-md py-1.5 font-body text-body-md text-on-surface"
              />
            </div>

            <div className="space-y-1">
              <label className="block font-label text-label-md text-on-surface">
                Phone / WhatsApp (optional)
              </label>
              <input
                type="tel"
                value={form.phone}
                onChange={(e) => setForm({ ...form, phone: e.target.value })}
                placeholder="10-digit mobile number"
                className="w-full rounded border border-outline-variant bg-surface px-gutter-md py-1.5 font-body text-body-md text-on-surface tabular-nums"
              />
            </div>

            <EmployeePasswordField
              label="Password"
              value={form.password}
              onChange={(password) => setForm({ ...form, password })}
              requireChange={form.requirePasswordChange}
              onRequireChange={(requirePasswordChange) =>
                setForm({ ...form, requirePasswordChange })
              }
              requireChangeLabel="Require password change on first login"
            />

            <div className="pt-gutter-md border-t border-outline-variant flex justify-end gap-gutter-sm">
              <Button type="button" variant="secondary" onClick={() => setDrawerOpen(false)}>
                Cancel
              </Button>
              <Button type="submit" loading={saving}>
                Create Employee
              </Button>
            </div>
          </form>
        )}
      </SlideOverDrawer>

      {/* Quick Edit Modal */}
      <Modal
        open={Boolean(editTarget)}
        onOpenChange={(o) => !o && setEditTarget(null)}
        title={`Edit · ${editTarget?.name || ''}`}
      >
        <form onSubmit={handleSaveQuickEdit} className="space-y-gutter-md">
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
                disabled={editTarget?.id === currentUserId}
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
            <Button type="button" variant="secondary" onClick={() => setEditTarget(null)}>
              Cancel
            </Button>
            <Button type="submit" loading={savingEdit}>
              Save Changes
            </Button>
          </div>
        </form>
      </Modal>

      {/* Set / Reset Password Form Modal */}
      <Modal
        open={Boolean(resetTarget)}
        onOpenChange={(o) => !o && setResetTarget(null)}
        title={`Set Password · ${resetTarget?.name || ''}`}
        description="Updates password immediately and signs out all existing sessions for this user."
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
            <Button type="button" variant="secondary" onClick={() => setResetTarget(null)}>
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
        open={Boolean(resetCreds)}
        onOpenChange={(o) => !o && setResetCreds(null)}
        title={`Password Updated · ${resetCreds?.name || ''}`}
        description="Previous active sessions were signed out. Share the new credentials below."
      >
        {resetCreds && (
          <CredentialsSharePanel
            name={resetCreds.name}
            email={resetCreds.email}
            password={resetCreds.password}
            phone={resetCreds.phone}
            isReset
            onDone={() => setResetCreds(null)}
          />
        )}
      </Modal>

      {/* Deactivate Account Modal */}
      <Modal
        open={Boolean(deactivateTarget)}
        onOpenChange={(o) => !o && setDeactivateTarget(null)}
        title={`Deactivate ${deactivateTarget?.name || ''}`}
        description="Revokes workspace access immediately and handles any active deliverables."
      >
        {deactivateTarget && (
          <div className="space-y-gutter-md">
            {deactivateTarget.activeTasks > 0 && (
              <>
                <div className="rounded p-gutter-md border border-warning bg-warning-container text-on-warning-container flex items-start gap-gutter-sm">
                  <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
                  <p className="font-body text-body-sm">
                    {deactivateTarget.name} currently owns{' '}
                    <strong>{deactivateTarget.activeTasks}</strong> active task(s). Choose how to
                    transfer ownership:
                  </p>
                </div>

                <div className="space-y-gutter-sm">
                  <label className="flex items-start gap-gutter-sm p-gutter-sm rounded border border-outline-variant cursor-pointer">
                    <input
                      type="radio"
                      name="resolution"
                      checked={resolution === 'REASSIGN'}
                      onChange={() => setResolution('REASSIGN')}
                      className="mt-1 text-primary"
                    />
                    <div className="flex-1 space-y-gutter-xs">
                      <span className="font-label text-label-md text-on-surface block">
                        Reassign active tasks to another employee
                      </span>
                      {resolution === 'REASSIGN' && (
                        <select
                          value={reassignTargetId}
                          onChange={(e) => setReassignTargetId(e.target.value)}
                          className="w-full rounded border border-outline-variant bg-surface text-on-surface px-gutter-sm py-1 font-body text-body-md"
                        >
                          <option value="">Select teammate...</option>
                          {activeReassignOptions.map((opt) => (
                            <option key={opt.id} value={opt.id}>
                              {opt.name} ({opt.activeTasks} active)
                            </option>
                          ))}
                        </select>
                      )}
                    </div>
                  </label>

                  <label className="flex items-start gap-gutter-sm p-gutter-sm rounded border border-outline-variant cursor-pointer">
                    <input
                      type="radio"
                      name="resolution"
                      checked={resolution === 'RELEASE_TO_POOL'}
                      onChange={() => setResolution('RELEASE_TO_POOL')}
                      className="mt-1 text-primary"
                    />
                    <div>
                      <span className="font-label text-label-md text-on-surface block">
                        Return tasks to available pool
                      </span>
                      <span className="font-body text-body-sm text-on-surface-variant">
                        Marks tasks as Released so any consultant can pick them up.
                      </span>
                    </div>
                  </label>
                </div>
              </>
            )}

            <div className="flex justify-end gap-gutter-sm pt-gutter-sm">
              <Button variant="secondary" onClick={() => setDeactivateTarget(null)}>
                Cancel
              </Button>
              <Button variant="destructive" loading={deactivating} onClick={confirmDeactivate}>
                Deactivate Account
              </Button>
            </div>
          </div>
        )}
      </Modal>
    </>
  );
}
