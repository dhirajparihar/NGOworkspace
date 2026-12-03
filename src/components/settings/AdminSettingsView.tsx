'use client';

import React, { useMemo, useState } from 'react';
import { useRouter } from 'next/navigation';
import * as DropdownMenu from '@radix-ui/react-dropdown-menu';
import {
  CheckSquare,
  GripVertical,
  History,
  MoreHorizontal,
  Plus,
  Search,
  Shield,
  Sliders,
  Tag,
} from 'lucide-react';
import { Button } from '@/components/ui/Button';
import { NumericBadge } from '@/components/ui/Badge';
import { PageHeader } from '@/components/ui/PageHeader';
import { useToast } from '@/components/ui/Toast';
import { cn, formatRelativeTime } from '@/lib/utils';
import { TaskPriority } from '@/models/constants';
import { SettingsConfirmAction, SettingsModals } from './SettingsModals';
import { AdminHistoryRowDTO, SettingsWorkHistorySection } from './SettingsWorkHistorySection';

export type { AdminHistoryRowDTO };

export interface WorkspaceSettingsDTO {
  consultancyName: string;
  contactEmail: string;
  phone: string;
  address: string;
  timezone: string;
  defaultPriority: TaskPriority;
  allowEmployeePickup: boolean;
  requireHandoverNote: boolean;
  allowEmployeeTransfer: boolean;
  requireAdminApprovalForCompletion: boolean;
  deadlineReminderHours: 24 | 48 | 72;
  sessionTimeoutMinutes: 30 | 60 | 240 | 480;
}

export interface ServiceRowDTO {
  id: string;
  name: string;
  sortOrder: number;
  isActive: boolean;
  defaultChecklistSteps: string[];
  activeTasks: number;
  totalTasks: number;
}

export interface ActiveSessionDTO {
  id: string;
  deviceLabel: string;
  ipAddress: string;
  lastSeenAt: string;
  isCurrent: boolean;
}

export function AdminSettingsView({
  initialSettings,
  initialServices,
  initialSessions,
  workHistory,
  adminName,
}: {
  initialSettings: WorkspaceSettingsDTO;
  initialServices: ServiceRowDTO[];
  initialSessions: ActiveSessionDTO[];
  workHistory: AdminHistoryRowDTO[];
  adminName: string;
}) {
  const router = useRouter();
  const { showToast } = useToast();

  const [section, setSection] = useState<
    'general' | 'services' | 'preferences' | 'security' | 'work-history'
  >('services');
  const [settings, setSettings] = useState<WorkspaceSettingsDTO>(initialSettings);
  const [services, setServices] = useState<ServiceRowDTO[]>(initialServices);
  const [sessions, setSessions] = useState<ActiveSessionDTO[]>(initialSessions);
  const [busy, setBusy] = useState(false);

  // Services filters & modals
  const [serviceSearch, setServiceSearch] = useState('');
  const [serviceStatusFilter, setServiceStatusFilter] = useState<'all' | 'active' | 'inactive'>('all');
  const [addServiceOpen, setAddServiceOpen] = useState(false);
  const [newServiceName, setNewServiceName] = useState('');
  const [newServiceSteps, setNewServiceSteps] = useState('');
  const [renameTarget, setRenameTarget] = useState<ServiceRowDTO | null>(null);
  const [renameValue, setRenameValue] = useState('');

  // Security password form
  const [pwForm, setPwForm] = useState({ currentPassword: '', newPassword: '', confirmPassword: '' });

  // Confirmation modal for destructive toggles
  const [confirmAction, setConfirmAction] = useState<SettingsConfirmAction>(null);

  const filteredServices = useMemo(() => {
    const q = serviceSearch.trim().toLowerCase();
    return services
      .filter((s) => {
        if (serviceStatusFilter === 'active' && !s.isActive) return false;
        if (serviceStatusFilter === 'inactive' && s.isActive) return false;
        if (q && !s.name.toLowerCase().includes(q)) return false;
        return true;
      })
      .sort((a, b) => a.sortOrder - b.sortOrder);
  }, [services, serviceSearch, serviceStatusFilter]);

  async function saveSettingsPatch(patch: Partial<WorkspaceSettingsDTO>, successMsg: string) {
    setBusy(true);
    try {
      const res = await fetch('/api/settings', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(patch),
      });
      if (!res.ok) {
        showToast('Failed to save settings.', 'error');
        return;
      }
      setSettings((prev) => ({ ...prev, ...patch }));
      showToast(successMsg);
      router.refresh();
    } finally {
      setBusy(false);
    }
  }

  async function handleAddService(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    try {
      const defaultChecklistSteps = newServiceSteps
        .split('\n')
        .map((s) => s.trim())
        .filter(Boolean);
      const res = await fetch('/api/services', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ name: newServiceName.trim(), defaultChecklistSteps }),
      });
      const data = await res.json();
      if (!res.ok) {
        showToast(data.error?.message || 'Unable to add service.', 'error');
        return;
      }
      setServices((prev) => [...prev, data.service]);
      setAddServiceOpen(false);
      setNewServiceName('');
      setNewServiceSteps('');
      showToast(`Added service "${data.service.name}"`);
    } finally {
      setBusy(false);
    }
  }

  async function handleRenameSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!renameTarget || !renameValue.trim()) return;
    const res = await fetch(`/api/services/${renameTarget.id}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ name: renameValue.trim() }),
    });
    if (!res.ok) {
      showToast('Failed to rename service.', 'error');
      return;
    }
    setServices((prev) =>
      prev.map((s) => (s.id === renameTarget.id ? { ...s, name: renameValue.trim() } : s))
    );
    setRenameTarget(null);
    showToast('Service renamed.');
    router.refresh();
  }

  async function toggleServiceActive(svc: ServiceRowDTO) {
    const next = !svc.isActive;
    const res = await fetch(`/api/services/${svc.id}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ isActive: next }),
    });
    if (!res.ok) {
      showToast('Failed to update service status.', 'error');
      return;
    }
    setServices((prev) => prev.map((s) => (s.id === svc.id ? { ...s, isActive: next } : s)));
    showToast(next ? `${svc.name} reactivated.` : `${svc.name} deactivated.`);
    router.refresh();
  }

  async function moveService(svc: ServiceRowDTO, direction: 'UP' | 'DOWN') {
    const res = await fetch(`/api/services/${svc.id}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ direction }),
    });
    if (!res.ok) {
      showToast('Failed to reorder service.', 'error');
      return;
    }
    const sorted = [...services].sort((a, b) => a.sortOrder - b.sortOrder);
    const idx = sorted.findIndex((s) => s.id === svc.id);
    const swapIdx = direction === 'UP' ? idx - 1 : idx + 1;
    if (swapIdx >= 0 && swapIdx < sorted.length) {
      const tmp = sorted[idx].sortOrder;
      sorted[idx] = { ...sorted[idx], sortOrder: sorted[swapIdx].sortOrder };
      sorted[swapIdx] = { ...sorted[swapIdx], sortOrder: tmp };
      setServices(sorted);
    }
    router.refresh();
  }

  async function handlePasswordUpdate(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    try {
      const res = await fetch('/api/auth/change-password', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(pwForm),
      });
      const data = await res.json();
      if (!res.ok) {
        showToast(data.error?.message || 'Unable to update password.', 'error');
        return;
      }
      setPwForm({ currentPassword: '', newPassword: '', confirmPassword: '' });
      showToast('Password updated.');
    } finally {
      setBusy(false);
    }
  }

  async function revokeSession(id: string) {
    const res = await fetch(`/api/sessions/${id}`, { method: 'DELETE' });
    if (!res.ok) {
      showToast('Failed to revoke session.', 'error');
      return;
    }
    setSessions((prev) => prev.filter((s) => s.id !== id));
    showToast('Session revoked.');
    router.refresh();
  }

  const navItems = [
    { key: 'general' as const, label: 'General', icon: <Sliders className="w-[18px] h-[18px]" /> },
    { key: 'services' as const, label: 'Services', icon: <Tag className="w-[18px] h-[18px]" /> },
    {
      key: 'preferences' as const,
      label: 'Task Preferences',
      icon: <CheckSquare className="w-[18px] h-[18px]" />,
    },
    { key: 'security' as const, label: 'Security', icon: <Shield className="w-[18px] h-[18px]" /> },
    {
      key: 'work-history' as const,
      label: 'My Work History',
      icon: <History className="w-[18px] h-[18px]" />,
    },
  ];

  return (
    <>
      <PageHeader
        title="Settings"
        badge={
          <span className="px-gutter-sm py-0.5 rounded bg-surface-container text-on-surface-variant border border-outline-variant font-label text-label-sm">
            Admin Only
          </span>
        }
      />

      <div className="flex-1 min-w-0 flex flex-col md:flex-row">
        <nav
          aria-label="Settings sections"
          className="w-full md:w-56 shrink-0 border-b md:border-b-0 md:border-r border-outline-variant bg-surface p-gutter-md flex md:flex-col gap-gutter-xs overflow-x-auto"
        >
          {navItems.map((n) => (
            <button
              key={n.key}
              type="button"
              onClick={() => setSection(n.key)}
              className={cn(
                'flex items-center gap-gutter-sm px-gutter-sm py-1.5 rounded text-left whitespace-nowrap shrink-0 transition-colors',
                section === n.key
                  ? 'bg-surface-container-low text-primary border border-outline-variant'
                  : 'text-on-surface-variant hover:bg-surface-container hover:text-on-surface'
              )}
            >
              {n.icon}
              <span className="font-label text-label-lg">{n.label}</span>
            </button>
          ))}
        </nav>

        <main className="flex-1 min-w-0 p-gutter-lg lg:p-gutter-xl overflow-y-auto">
          {/* 1. General */}
          {section === 'general' && (
            <section className="max-w-2xl space-y-gutter-lg">
              <div className="border-b border-outline-variant pb-gutter-sm">
                <h2 className="font-headline text-headline-sm text-on-surface">General</h2>
              </div>
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  saveSettingsPatch(
                    {
                      consultancyName: settings.consultancyName,
                      contactEmail: settings.contactEmail,
                      phone: settings.phone,
                      address: settings.address,
                      timezone: settings.timezone,
                    },
                    'Organization settings saved.'
                  );
                }}
                className="rounded-lg border border-outline-variant bg-surface p-gutter-lg space-y-gutter-md"
              >
                <div className="space-y-1">
                  <label className="block font-label text-label-md text-on-surface">
                    Consultancy Name
                  </label>
                  <input
                    type="text"
                    value={settings.consultancyName}
                    onChange={(e) => setSettings({ ...settings, consultancyName: e.target.value })}
                    className="w-full rounded border border-outline-variant bg-surface px-gutter-md py-1.5 font-body text-body-md"
                  />
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-gutter-md">
                  <div className="space-y-1">
                    <label className="block font-label text-label-md text-on-surface">
                      Contact Email
                    </label>
                    <input
                      type="email"
                      value={settings.contactEmail}
                      onChange={(e) => setSettings({ ...settings, contactEmail: e.target.value })}
                      className="w-full rounded border border-outline-variant bg-surface px-gutter-md py-1.5 font-body text-body-md"
                    />
                  </div>
                  <div className="space-y-1">
                    <label className="block font-label text-label-md text-on-surface">
                      Phone Number
                    </label>
                    <input
                      type="tel"
                      value={settings.phone}
                      onChange={(e) => setSettings({ ...settings, phone: e.target.value })}
                      className="w-full rounded border border-outline-variant bg-surface px-gutter-md py-1.5 font-body text-body-md tabular-nums"
                    />
                  </div>
                </div>
                <div className="space-y-1">
                  <label className="block font-label text-label-md text-on-surface">
                    Office Address
                  </label>
                  <input
                    type="text"
                    value={settings.address}
                    onChange={(e) => setSettings({ ...settings, address: e.target.value })}
                    className="w-full rounded border border-outline-variant bg-surface px-gutter-md py-1.5 font-body text-body-md"
                  />
                </div>
                <div className="space-y-1">
                  <label className="block font-label text-label-md text-on-surface">Time Zone</label>
                  <select
                    value={settings.timezone}
                    onChange={(e) => setSettings({ ...settings, timezone: e.target.value })}
                    className="w-full rounded border border-outline-variant bg-surface px-gutter-md py-1.5 font-body text-body-md"
                  >
                    <option value="Asia/Kolkata">(UTC+05:30) Asia/Kolkata — IST</option>
                    <option value="UTC">(UTC+00:00) Coordinated Universal Time</option>
                    <option value="America/New_York">(UTC-05:00) America/New_York — EST</option>
                  </select>
                </div>
                <div className="pt-gutter-sm border-t border-outline-variant flex justify-end">
                  <Button type="submit" loading={busy}>
                    Save Changes
                  </Button>
                </div>
              </form>
            </section>
          )}

          {/* 2. Services */}
          {section === 'services' && (
            <section className="space-y-gutter-md">
              <div className="flex flex-wrap items-center justify-between gap-gutter-sm">
                <div className="flex items-center gap-gutter-sm">
                  <h2 className="font-headline text-headline-sm text-on-surface">Services</h2>
                  <NumericBadge count={services.length} />
                </div>
                <Button onClick={() => setAddServiceOpen(true)}>
                  <Plus className="w-4 h-4" />
                  <span>Add Service</span>
                </Button>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-gutter-sm">
                <div className="relative w-full sm:w-72">
                  <Search className="w-4 h-4 text-outline absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <input
                    type="search"
                    value={serviceSearch}
                    onChange={(e) => setServiceSearch(e.target.value)}
                    placeholder="Search services..."
                    className="w-full pl-8 pr-gutter-sm py-1.5 rounded border border-outline-variant bg-surface font-body text-body-md"
                  />
                </div>
                <select
                  value={serviceStatusFilter}
                  onChange={(e) =>
                    setServiceStatusFilter(e.target.value as 'all' | 'active' | 'inactive')
                  }
                  className="px-gutter-sm py-1.5 rounded border border-outline-variant bg-surface font-label text-label-md"
                >
                  <option value="all">All Status</option>
                  <option value="active">Active</option>
                  <option value="inactive">Inactive</option>
                </select>
              </div>

              <div className="rounded-lg border border-outline-variant bg-surface overflow-x-auto">
                <table className="w-full border-collapse text-left">
                  <thead className="bg-surface-container-low border-b border-outline-variant">
                    <tr>
                      <th className="px-gutter-md py-gutter-sm font-label text-label-md text-on-surface-variant">
                        Service Name
                      </th>
                      <th className="px-gutter-md py-gutter-sm font-label text-label-md text-on-surface-variant text-right">
                        Active Tasks
                      </th>
                      <th className="px-gutter-md py-gutter-sm font-label text-label-md text-on-surface-variant text-right hidden sm:table-cell">
                        Total Tasks
                      </th>
                      <th className="px-gutter-md py-gutter-sm font-label text-label-md text-on-surface-variant">
                        Status
                      </th>
                      <th className="px-gutter-sm py-gutter-sm w-10" />
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-outline-variant">
                    {filteredServices.length === 0 ? (
                      <tr>
                        <td
                          colSpan={5}
                          className="px-gutter-md py-gutter-xl text-center font-body text-body-md text-on-surface-variant"
                        >
                          No service categories match your search or filter.
                        </td>
                      </tr>
                    ) : (
                      filteredServices.map((svc) => (
                      <tr key={svc.id} className="hover:bg-surface-container-low">
                        <td className="px-gutter-md py-gutter-sm">
                          <div className="flex items-center gap-gutter-sm">
                            <GripVertical className="w-4 h-4 text-outline" />
                            <div>
                              <span className="font-label text-label-lg text-on-surface block">
                                {svc.name}
                              </span>
                              {svc.defaultChecklistSteps.length > 0 && (
                                <span className="font-body text-body-sm text-outline">
                                  {svc.defaultChecklistSteps.length} template checklist step(s)
                                </span>
                              )}
                            </div>
                          </div>
                        </td>
                        <td className="px-gutter-md py-gutter-sm text-right tabular-nums font-label text-label-md text-info">
                          {svc.activeTasks}
                        </td>
                        <td className="px-gutter-md py-gutter-sm text-right tabular-nums hidden sm:table-cell font-body text-body-md">
                          {svc.totalTasks}
                        </td>
                        <td className="px-gutter-md py-gutter-sm">
                          <span
                            className={cn(
                              'inline-flex items-center gap-gutter-xs px-gutter-sm py-0.5 rounded-full font-label text-label-md',
                              svc.isActive
                                ? 'bg-success-container text-on-success-container'
                                : 'bg-surface-container text-on-surface-variant'
                            )}
                          >
                            <span
                              className={cn(
                                'w-1.5 h-1.5 rounded-full',
                                svc.isActive ? 'bg-success' : 'bg-outline'
                              )}
                            />
                            {svc.isActive ? 'Active' : 'Inactive'}
                          </span>
                        </td>
                        <td className="px-gutter-sm py-gutter-sm text-right">
                          <DropdownMenu.Root>
                            <DropdownMenu.Trigger asChild>
                              <button
                                type="button"
                                aria-label={`Actions for ${svc.name}`}
                                className="inline-flex items-center justify-center w-7 h-7 rounded text-on-surface-variant hover:bg-surface-container"
                              >
                                <MoreHorizontal className="w-4 h-4" />
                              </button>
                            </DropdownMenu.Trigger>
                            <DropdownMenu.Portal>
                              <DropdownMenu.Content
                                align="end"
                                className="z-50 w-44 rounded-md bg-surface border border-outline-variant shadow-overlay py-1"
                              >
                                <DropdownMenu.Item
                                  onSelect={() => {
                                    setRenameTarget(svc);
                                    setRenameValue(svc.name);
                                  }}
                                  className="px-gutter-md py-1.5 font-body text-body-md text-on-surface hover:bg-surface-container-low cursor-pointer outline-none"
                                >
                                  Rename Service
                                </DropdownMenu.Item>
                                <DropdownMenu.Item
                                  onSelect={() => moveService(svc, 'UP')}
                                  className="px-gutter-md py-1.5 font-body text-body-md text-on-surface hover:bg-surface-container-low cursor-pointer outline-none"
                                >
                                  Move Up
                                </DropdownMenu.Item>
                                <DropdownMenu.Item
                                  onSelect={() => moveService(svc, 'DOWN')}
                                  className="px-gutter-md py-1.5 font-body text-body-md text-on-surface hover:bg-surface-container-low cursor-pointer outline-none"
                                >
                                  Move Down
                                </DropdownMenu.Item>
                                <DropdownMenu.Separator className="my-1 border-t border-outline-variant" />
                                <DropdownMenu.Item
                                  onSelect={() => {
                                    if (svc.isActive) {
                                      setConfirmAction({ kind: 'deactivate-service', service: svc });
                                    } else {
                                      toggleServiceActive(svc);
                                    }
                                  }}
                                  className={cn(
                                    'px-gutter-md py-1.5 font-body text-body-md cursor-pointer outline-none',
                                    svc.isActive
                                      ? 'text-error hover:bg-error-container/40'
                                      : 'text-success hover:bg-success-container/40'
                                  )}
                                >
                                  {svc.isActive ? 'Deactivate Service' : 'Activate Service'}
                                </DropdownMenu.Item>
                              </DropdownMenu.Content>
                            </DropdownMenu.Portal>
                          </DropdownMenu.Root>
                        </td>
                      </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>
            </section>
          )}

          {/* 3. Task Preferences */}
          {section === 'preferences' && (
            <section className="max-w-2xl space-y-gutter-lg">
              <div className="border-b border-outline-variant pb-gutter-sm">
                <h2 className="font-headline text-headline-sm text-on-surface">
                  Task Preferences
                </h2>
              </div>
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  saveSettingsPatch(
                    {
                      defaultPriority: settings.defaultPriority,
                      allowEmployeePickup: settings.allowEmployeePickup,
                      requireHandoverNote: settings.requireHandoverNote,
                      allowEmployeeTransfer: settings.allowEmployeeTransfer,
                      requireAdminApprovalForCompletion:
                        settings.requireAdminApprovalForCompletion,
                      deadlineReminderHours: settings.deadlineReminderHours,
                    },
                    'Task preferences saved.'
                  );
                }}
                className="rounded-lg border border-outline-variant bg-surface divide-y divide-outline-variant"
              >
                <div className="p-gutter-lg flex items-center justify-between gap-gutter-md">
                  <span className="font-label text-label-lg text-on-surface">
                    Default task priority
                  </span>
                  <select
                    value={settings.defaultPriority}
                    onChange={(e) =>
                      setSettings({ ...settings, defaultPriority: e.target.value as TaskPriority })
                    }
                    className="px-gutter-sm py-1.5 rounded border border-outline-variant bg-surface font-label text-label-md"
                  >
                    <option value="LOW">Low</option>
                    <option value="MEDIUM">Medium</option>
                    <option value="HIGH">High</option>
                    <option value="URGENT">Urgent</option>
                  </select>
                </div>

                {[
                  {
                    key: 'allowEmployeePickup' as const,
                    label: 'Allow employees to pick available tasks',
                  },
                  {
                    key: 'requireHandoverNote' as const,
                    label: 'Require handover notes when releasing tasks',
                  },
                  {
                    key: 'allowEmployeeTransfer' as const,
                    label: 'Enable employee-to-employee transfers',
                  },
                  {
                    key: 'requireAdminApprovalForCompletion' as const,
                    label: 'Require admin approval for task completion',
                  },
                ].map((toggle) => (
                  <label
                    key={toggle.key}
                    className="p-gutter-lg flex items-center justify-between gap-gutter-md cursor-pointer"
                  >
                    <span className="font-label text-label-lg text-on-surface">{toggle.label}</span>
                    <input
                      type="checkbox"
                      checked={settings[toggle.key]}
                      onChange={(e) =>
                        setSettings({ ...settings, [toggle.key]: e.target.checked })
                      }
                      className="rounded border-outline-variant text-primary"
                    />
                  </label>
                ))}

                <div className="p-gutter-lg flex items-center justify-between gap-gutter-md">
                  <span className="font-label text-label-lg text-on-surface">
                    Approaching-deadline reminders
                  </span>
                  <select
                    value={settings.deadlineReminderHours}
                    onChange={(e) =>
                      setSettings({
                        ...settings,
                        deadlineReminderHours: Number(e.target.value) as 24 | 48 | 72,
                      })
                    }
                    className="px-gutter-sm py-1.5 rounded border border-outline-variant bg-surface font-label text-label-md"
                  >
                    <option value={24}>24 hours before due date</option>
                    <option value={48}>48 hours before due date</option>
                    <option value={72}>72 hours before due date</option>
                  </select>
                </div>

                <div className="px-gutter-lg py-gutter-md bg-surface-container-low flex justify-end">
                  <Button type="submit" loading={busy}>
                    Save Preferences
                  </Button>
                </div>
              </form>
            </section>
          )}

          {/* 4. Security */}
          {section === 'security' && (
            <section className="max-w-2xl space-y-gutter-lg">
              <div className="border-b border-outline-variant pb-gutter-sm">
                <h2 className="font-headline text-headline-sm text-on-surface">Security</h2>
              </div>

              <form
                onSubmit={handlePasswordUpdate}
                className="rounded-lg border border-outline-variant bg-surface p-gutter-lg space-y-gutter-md"
              >
                <h3 className="font-title text-title-md text-on-surface">Change Password</h3>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-gutter-md">
                  <div className="space-y-1">
                    <label className="block font-label text-label-md text-on-surface">
                      Current Password
                    </label>
                    <input
                      type="password"
                      required
                      value={pwForm.currentPassword}
                      onChange={(e) => setPwForm({ ...pwForm, currentPassword: e.target.value })}
                      className="w-full rounded border border-outline-variant bg-surface text-on-surface px-gutter-sm py-1.5 font-body text-body-md"
                    />
                  </div>
                  <div className="space-y-1">
                    <label className="block font-label text-label-md text-on-surface">
                      New Password
                    </label>
                    <input
                      type="password"
                      required
                      value={pwForm.newPassword}
                      onChange={(e) => setPwForm({ ...pwForm, newPassword: e.target.value })}
                      className="w-full rounded border border-outline-variant bg-surface text-on-surface px-gutter-sm py-1.5 font-body text-body-md"
                    />
                  </div>
                  <div className="space-y-1">
                    <label className="block font-label text-label-md text-on-surface">
                      Confirm Password
                    </label>
                    <input
                      type="password"
                      required
                      value={pwForm.confirmPassword}
                      onChange={(e) => setPwForm({ ...pwForm, confirmPassword: e.target.value })}
                      className="w-full rounded border border-outline-variant bg-surface text-on-surface px-gutter-sm py-1.5 font-body text-body-md"
                    />
                  </div>
                </div>
                <div className="flex justify-end">
                  <Button type="submit" loading={busy}>
                    Update Password
                  </Button>
                </div>
              </form>

              <div className="rounded-lg border border-outline-variant bg-surface overflow-hidden">
                <div className="px-gutter-lg py-gutter-md border-b border-outline-variant">
                  <h3 className="font-title text-title-md text-on-surface">Active Sessions</h3>
                </div>
                <div className="divide-y divide-outline-variant">
                  {sessions.map((s) => (
                    <div
                      key={s.id}
                      className="px-gutter-lg py-gutter-md flex items-center justify-between gap-gutter-md"
                    >
                      <div>
                        <p className="font-label text-label-lg text-on-surface">
                          {s.deviceLabel} · {s.ipAddress}
                        </p>
                        <p className="font-body text-body-sm text-on-surface-variant">
                          {s.isCurrent
                            ? 'Current session · Active now'
                            : `Last active ${formatRelativeTime(s.lastSeenAt)}`}
                        </p>
                      </div>
                      {s.isCurrent ? (
                        <span className="px-gutter-sm py-0.5 rounded bg-success-container text-on-success-container font-label text-label-sm">
                          Current
                        </span>
                      ) : (
                        <Button
                          variant="secondary"
                          size="sm"
                          onClick={() => setConfirmAction({ kind: 'revoke-session', session: s })}
                          className="text-error"
                        >
                          Revoke
                        </Button>
                      )}
                    </div>
                  ))}
                </div>
              </div>

              <div className="rounded-lg border border-outline-variant bg-surface p-gutter-lg flex flex-wrap items-center justify-between gap-gutter-md">
                <span className="font-label text-label-lg text-on-surface">
                  Session timeout duration
                </span>
                <div className="flex items-center gap-gutter-sm">
                  <select
                    value={settings.sessionTimeoutMinutes}
                    onChange={(e) =>
                      setSettings({
                        ...settings,
                        sessionTimeoutMinutes: Number(e.target.value) as 30 | 60 | 240 | 480,
                      })
                    }
                    className="px-gutter-sm py-1.5 rounded border border-outline-variant bg-surface font-label text-label-md"
                  >
                    <option value={30}>30 minutes</option>
                    <option value={60}>1 hour</option>
                    <option value={240}>4 hours</option>
                    <option value={480}>8 hours</option>
                  </select>
                  <Button
                    loading={busy}
                    onClick={() =>
                      saveSettingsPatch(
                        { sessionTimeoutMinutes: settings.sessionTimeoutMinutes },
                        'Session timeout updated.'
                      )
                    }
                  >
                    Save
                  </Button>
                </div>
              </div>
            </section>
          )}

          {/* 5. My Work History */}
          {section === 'work-history' && (
            <SettingsWorkHistorySection adminName={adminName} workHistory={workHistory} />
          )}
        </main>
      </div>

      <SettingsModals
        addServiceOpen={addServiceOpen}
        onAddServiceOpenChange={setAddServiceOpen}
        newServiceName={newServiceName}
        onNewServiceNameChange={setNewServiceName}
        newServiceSteps={newServiceSteps}
        onNewServiceStepsChange={setNewServiceSteps}
        onAddServiceSubmit={handleAddService}
        renameTarget={renameTarget}
        onCloseRename={() => setRenameTarget(null)}
        renameValue={renameValue}
        onRenameValueChange={setRenameValue}
        onRenameSubmit={handleRenameSubmit}
        confirmAction={confirmAction}
        onCloseConfirm={() => setConfirmAction(null)}
        onConfirmAction={async (target) => {
          if (target.kind === 'deactivate-service') {
            const full = services.find((s) => s.id === target.service.id);
            if (full) await toggleServiceActive(full);
          } else {
            await revokeSession(target.session.id);
          }
        }}
        busy={busy}
      />
    </>
  );
}
