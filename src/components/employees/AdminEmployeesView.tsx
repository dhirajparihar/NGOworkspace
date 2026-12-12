'use client';

import React, { useEffect, useMemo, useState } from 'react';
import { AppLink as Link } from '@/components/ui/AppLink';
import { useRouter } from 'next/navigation';
import * as DropdownMenu from '@radix-ui/react-dropdown-menu';
import {
  AlertTriangle,
  Check,
  Copy,
  Eye,
  EyeOff,
  MoreHorizontal,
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
import { formatRelativeTime, getInitials, handleRowKeyDown } from '@/lib/utils';
import { AccountStatus, UserRole } from '@/models/constants';

export interface EmployeeRowDTO {
  id: string;
  name: string;
  email: string;
  phone: string;
  title: string;
  role: UserRole;
  status: AccountStatus;
  activeTasks: number;
  tasksWorkedOn: number;
  completedTasks: number;
  lastActivityAt: string | null;
}

function generateClientTempPassword(): string {
  const upper = 'ABCDEFGHJKLMNPQRSTUVWXYZ';
  const lower = 'abcdefghijkmnpqrstuvwxyz';
  const digits = '23456789';
  const special = '!@#$%^&*';
  const all = upper + lower + digits + special;
  const pick = (s: string) => s[Math.floor(Math.random() * s.length)];
  const chars = [pick(upper), pick(lower), pick(digits), pick(special)];
  while (chars.length < 12) chars.push(pick(all));
  return chars.sort(() => Math.random() - 0.5).join('');
}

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
  const [statusFilter, setStatusFilter] = useState<'all' | AccountStatus>('all');
  const [sortBy, setSortBy] = useState<'name' | 'active' | 'activity'>('name');

  // Add Employee Drawer
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [saving, setSaving] = useState(false);
  const [showPw, setShowPw] = useState(false);
  const [form, setForm] = useState({
    name: '',
    email: '',
    phone: '',
    title: 'Compliance Consultant',
    role: 'EMPLOYEE' as UserRole,
    temporaryPassword: generateClientTempPassword(),
  });
  const [createdCreds, setCreatedCreds] = useState<{
    name: string;
    email: string;
    password: string;
  } | null>(null);
  const [copiedCreds, setCopiedCreds] = useState(false);

  // Deactivate Modal
  const [deactivateTarget, setDeactivateTarget] = useState<EmployeeRowDTO | null>(null);
  const [resolution, setResolution] = useState<'REASSIGN' | 'RELEASE_TO_POOL'>('REASSIGN');
  const [reassignTargetId, setReassignTargetId] = useState('');
  const [deactivating, setDeactivating] = useState(false);

  // Reset Password Modal
  const [resetCreds, setResetCreds] = useState<{
    name: string;
    email: string;
    password: string;
  } | null>(null);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    const list = employees.filter((e) => {
      if (statusFilter !== 'all' && e.status !== statusFilter) return false;
      if (q && !`${e.name} ${e.email}`.toLowerCase().includes(q)) return false;
      return true;
    });
    if (sortBy === 'active') {
      return [...list].sort((a, b) => b.activeTasks - a.activeTasks || a.name.localeCompare(b.name));
    }
    if (sortBy === 'activity') {
      return [...list].sort((a, b) => {
        const ta = a.lastActivityAt ? new Date(a.lastActivityAt).getTime() : 0;
        const tb = b.lastActivityAt ? new Date(b.lastActivityAt).getTime() : 0;
        return tb - ta;
      });
    }
    return [...list].sort((a, b) => a.name.localeCompare(b.name));
  }, [employees, search, statusFilter, sortBy]);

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
      temporaryPassword: generateClientTempPassword(),
    });
    setDrawerOpen(true);
  }

  async function handleCreateEmployee(e: React.FormEvent) {
    e.preventDefault();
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
        password: data.temporaryPassword,
      });
      showToast(`Created account for ${data.employee.name}`);
      router.refresh();
    } finally {
      setSaving(false);
    }
  }

  async function handleResetPassword(emp: EmployeeRowDTO) {
    const res = await fetch(`/api/employees/${emp.id}/reset-password`, { method: 'POST' });
    const data = await res.json();
    if (!res.ok) {
      showToast(data.error?.message || 'Failed to reset password.', 'error');
      return;
    }
    setResetCreds({ name: data.name, email: data.email, password: data.temporaryPassword });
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
            return { ...item, status: 'INACTIVE', activeTasks: 0 };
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
            placeholder="Search by name or email..."
            aria-label="Search employees"
            className="pl-8 pr-gutter-sm"
          />
        </div>

        <div className="flex flex-wrap items-center gap-gutter-sm">
          <select
            aria-label="Filter by account status"
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value as 'all' | AccountStatus)}
            className="pl-gutter-sm pr-7 py-1.5 rounded border border-outline-variant bg-surface text-on-surface font-label text-label-md"
          >
            <option value="all">All Status</option>
            <option value="ACTIVE">Active</option>
            <option value="INACTIVE">Inactive</option>
          </select>

          <select
            aria-label="Sort employees"
            value={sortBy}
            onChange={(e) => setSortBy(e.target.value as 'name' | 'active' | 'activity')}
            className="pl-gutter-sm pr-7 py-1.5 rounded border border-outline-variant bg-surface text-on-surface font-label text-label-md"
          >
            <option value="name">Sort: Name (A–Z)</option>
            <option value="active">Sort: Active Tasks</option>
            <option value="activity">Sort: Last Activity</option>
          </select>
        </div>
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
                setStatusFilter('all');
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
                  Active Tasks
                </th>
                <th className="px-gutter-md py-2.5 font-label text-label-md text-on-surface-variant text-right hidden md:table-cell">
                  Tasks Worked On
                </th>
                <th className="px-gutter-md py-2.5 font-label text-label-md text-on-surface-variant text-right hidden sm:table-cell">
                  Completed Tasks
                </th>
                <th className="px-gutter-md py-2.5 font-label text-label-md text-on-surface-variant hidden sm:table-cell">
                  Account Status
                </th>
                <th className="px-gutter-md py-2.5 font-label text-label-md text-on-surface-variant hidden xl:table-cell">
                  Last Activity
                </th>
                <th className="px-gutter-sm py-gutter-sm w-10" />
              </tr>
            </thead>
            <tbody className="divide-y divide-outline-variant">
              {filtered.map((emp) => (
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
                        <span className="font-label text-label-md">{getInitials(emp.name)}</span>
                      </div>
                      <div className="flex flex-col min-w-0">
                        <div className="flex items-center gap-gutter-xs">
                          <span className="font-label text-label-lg text-on-surface truncate">
                            {emp.name}
                          </span>
                          {emp.role === 'ADMIN' && (
                            <span className="px-1.5 py-0.5 rounded bg-primary-container text-on-primary-container font-label text-label-sm">
                              Admin
                            </span>
                          )}
                        </div>
                        <span className="font-body text-body-sm text-on-surface-variant truncate">
                          {emp.email}
                        </span>
                      </div>
                    </div>
                  </td>
                  <td className="px-gutter-md py-2.5 text-right tabular-nums">
                    <span className="inline-flex items-center justify-center px-2 py-0.5 rounded bg-info-container text-on-info-container font-label text-label-md">
                      {emp.activeTasks}
                    </span>
                  </td>
                  <td className="px-gutter-md py-2.5 text-right tabular-nums hidden md:table-cell font-body text-body-md text-on-surface">
                    {emp.tasksWorkedOn}
                  </td>
                  <td className="px-gutter-md py-2.5 text-right tabular-nums hidden sm:table-cell font-body text-body-md text-on-surface">
                    {emp.completedTasks}
                  </td>
                  <td className="px-gutter-md py-2.5 hidden sm:table-cell">
                    <AccountStatusBadge status={emp.status} />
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
                              View Profile
                            </Link>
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
                            onSelect={() => handleResetPassword(emp)}
                            className="px-gutter-md py-1.5 font-body text-body-md text-on-surface hover:bg-surface-container-low cursor-pointer outline-none"
                          >
                            Reset Password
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
              ))}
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
            ? 'Share these one-time credentials with the new team member.'
            : 'Employee will be required to change this temporary password on first login.'
        }
      >
        {createdCreds ? (
          <div className="space-y-gutter-lg">
            <div className="rounded-md border border-success bg-success-container text-on-success-container p-gutter-md space-y-1">
              <p className="font-label text-label-lg">{createdCreds.name}</p>
              <p className="font-body text-body-sm">
                Account is active and ready for sign-in.
              </p>
            </div>
            <div className="rounded-md border border-outline-variant bg-surface-container-low p-gutter-md space-y-gutter-sm font-mono text-mono-sm">
              <div>
                <span className="text-outline block text-label-sm font-label">Email</span>
                <span className="text-on-surface">{createdCreds.email}</span>
              </div>
              <div>
                <span className="text-outline block text-label-sm font-label">
                  Temporary Password
                </span>
                <span className="text-on-surface">{createdCreds.password}</span>
              </div>
            </div>
            <div className="flex justify-end gap-gutter-sm">
              <Button
                variant="secondary"
                onClick={async () => {
                  await navigator.clipboard.writeText(
                    `Email: ${createdCreds.email}\nTemporary Password: ${createdCreds.password}`
                  );
                  setCopiedCreds(true);
                  setTimeout(() => setCopiedCreds(false), 2000);
                }}
              >
                {copiedCreds ? <Check className="w-4 h-4 text-success" /> : <Copy className="w-4 h-4" />}
                <span>{copiedCreds ? 'Copied' : 'Copy Credentials'}</span>
              </Button>
              <Button onClick={() => setDrawerOpen(false)}>Done</Button>
            </div>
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
                placeholder="e.g. Maya Lin"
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
                placeholder="maya.lin@ngoworkspace.org"
                className="w-full rounded border border-outline-variant bg-surface px-gutter-md py-1.5 font-body text-body-md text-on-surface"
              />
            </div>

            <div className="space-y-1">
              <label className="block font-label text-label-md text-on-surface">
                Phone Number (optional)
              </label>
              <input
                type="tel"
                value={form.phone}
                onChange={(e) => setForm({ ...form, phone: e.target.value })}
                className="w-full rounded border border-outline-variant bg-surface px-gutter-md py-1.5 font-body text-body-md text-on-surface"
              />
            </div>

            <div className="space-y-1">
              <div className="flex items-center justify-between">
                <label className="block font-label text-label-md text-on-surface">
                  Temporary Password <span className="text-error">*</span>
                </label>
                <button
                  type="button"
                  onClick={() =>
                    setForm({ ...form, temporaryPassword: generateClientTempPassword() })
                  }
                  className="font-label text-label-md text-primary hover:underline"
                >
                  Generate
                </button>
              </div>
              <div className="relative flex items-center">
                <input
                  type={showPw ? 'text' : 'password'}
                  required
                  value={form.temporaryPassword}
                  onChange={(e) => setForm({ ...form, temporaryPassword: e.target.value })}
                  className="w-full rounded border border-outline-variant bg-surface pl-gutter-md pr-9 py-1.5 font-mono text-mono-sm text-on-surface"
                />
                <button
                  type="button"
                  onClick={() => setShowPw((p) => !p)}
                  aria-label="Toggle password visibility"
                  className="absolute right-2 text-on-surface-variant"
                >
                  {showPw ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                </button>
              </div>
              <p className="font-body text-body-sm text-on-surface-variant">
                Employee will be required to change this password on first login.
              </p>
            </div>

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

      {/* Reset Password Modal */}
      <Modal
        open={Boolean(resetCreds)}
        onOpenChange={(o) => !o && setResetCreds(null)}
        title="Temporary Password Generated"
        description="Previous sessions have been revoked. Share this temporary password securely."
      >
        {resetCreds && (
          <div className="space-y-gutter-md">
            <div className="rounded border border-outline-variant bg-surface-container-low p-gutter-md font-mono text-mono-sm space-y-1">
              <div className="text-on-surface">{resetCreds.email}</div>
              <div className="text-primary font-semibold">{resetCreds.password}</div>
            </div>
            <div className="flex justify-end gap-gutter-sm">
              <Button
                variant="secondary"
                onClick={async () => {
                  await navigator.clipboard.writeText(resetCreds.password);
                  showToast('Temporary password copied.');
                }}
              >
                <Copy className="w-4 h-4" />
                <span>Copy Password</span>
              </Button>
              <Button onClick={() => setResetCreds(null)}>Done</Button>
            </div>
          </div>
        )}
      </Modal>
    </>
  );
}
