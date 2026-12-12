'use client';

import React, { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import {
  CheckSquare,
  FileText,
  History,
  Shield,
  Sliders,
} from 'lucide-react';
import { Button } from '@/components/ui/Button';
import { PageHeader } from '@/components/ui/PageHeader';
import { useToast } from '@/components/ui/Toast';
import { cn, formatRelativeTime } from '@/lib/utils';
import { fetchJson } from '@/lib/fetch-json';
import { TaskPriority } from '@/models/constants';
import { SettingsConfirmAction, SettingsModals } from './SettingsModals';
import { AdminHistoryRowDTO, SettingsWorkHistorySection } from './SettingsWorkHistorySection';

export type { AdminHistoryRowDTO };

export interface WorkspaceSettingsDTO {
  consultancyName: string;
  tagline: string;
  website: string;
  contactEmail: string;
  phone: string;
  secondaryPhone: string;
  address: string;
  workingHours: string;
  mapUrl: string;
  timezone: string;
  defaultPriority: TaskPriority;
  allowEmployeePickup: boolean;
  requireHandoverNote: boolean;
  allowEmployeeTransfer: boolean;
  requireAdminApprovalForCompletion: boolean;
  deadlineReminderHours: 24 | 48 | 72;
  sessionTimeoutMinutes: 30 | 60 | 240 | 480;
  bankName: string;
  accountName: string;
  accountNumber: string;
  ifscCode: string;
  upiId: string;
  defaultQuoteNotes: string;
  defaultQuoteTerms: string;
  defaultInvoiceTerms: string;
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
  initialSessions,
  workHistory,
  adminName,
}: {
  initialSettings: WorkspaceSettingsDTO;
  initialSessions: ActiveSessionDTO[];
  workHistory: AdminHistoryRowDTO[];
  adminName: string;
}) {
  const router = useRouter();
  const { showToast } = useToast();

  const [section, setSection] = useState<
    'general' | 'billing' | 'preferences' | 'security' | 'work-history'
  >('general');
  const [settings, setSettings] = useState<WorkspaceSettingsDTO>(initialSettings);
  const [sessions, setSessions] = useState<ActiveSessionDTO[]>(initialSessions);
  useEffect(() => {
    setSettings(initialSettings);
  }, [initialSettings]);
  useEffect(() => {
    setSessions(initialSessions);
  }, [initialSessions]);
  const [busy, setBusy] = useState(false);

  // Security password form
  const [pwForm, setPwForm] = useState({ currentPassword: '', newPassword: '', confirmPassword: '' });

  // Confirmation modal for destructive toggles
  const [confirmAction, setConfirmAction] = useState<SettingsConfirmAction>(null);

  async function saveSettingsPatch(patch: Partial<WorkspaceSettingsDTO>, successMsg: string) {
    setBusy(true);
    try {
      await fetchJson(
        '/api/settings',
        {
          method: 'PATCH',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(patch),
        },
        'Failed to save settings.'
      );
      setSettings((prev) => ({ ...prev, ...patch }));
      showToast(successMsg);
      router.refresh();
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Failed to save settings.', 'error');
    } finally {
      setBusy(false);
    }
  }

  async function handlePasswordUpdate(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    try {
      await fetchJson(
        '/api/auth/change-password',
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(pwForm),
        },
        'Unable to update password.'
      );
      setPwForm({ currentPassword: '', newPassword: '', confirmPassword: '' });
      showToast('Password updated.');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Unable to update password.', 'error');
    } finally {
      setBusy(false);
    }
  }

  async function revokeSession(id: string) {
    if (busy) return;
    setBusy(true);
    try {
      await fetchJson(`/api/sessions/${id}`, { method: 'DELETE' }, 'Failed to revoke session.');
      setSessions((prev) => prev.filter((s) => s.id !== id));
      showToast('Session revoked.');
      router.refresh();
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Failed to revoke session.', 'error');
    } finally {
      setBusy(false);
    }
  }

  const navItems = [
    { key: 'general' as const, label: 'General', icon: <Sliders className="w-[18px] h-[18px]" /> },
    {
      key: 'billing' as const,
      label: 'Billing & PDF',
      icon: <FileText className="w-[18px] h-[18px]" />,
    },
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
                <h2 className="font-headline text-headline-sm text-on-surface">
                  Organization &amp; Contact Profile
                </h2>
                <p className="font-body text-body-sm text-on-surface-variant mt-0.5">
                  Shown on Quotations, Invoices, Receipts, WhatsApp messages, and internal quick info.
                </p>
              </div>
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  saveSettingsPatch(
                    {
                      consultancyName: settings.consultancyName,
                      tagline: settings.tagline,
                      website: settings.website,
                      contactEmail: settings.contactEmail,
                      phone: settings.phone,
                      secondaryPhone: settings.secondaryPhone,
                      address: settings.address,
                      workingHours: settings.workingHours,
                      mapUrl: settings.mapUrl,
                      timezone: settings.timezone,
                    },
                    'Organization settings saved.'
                  );
                }}
                className="rounded-lg border border-outline-variant bg-surface p-gutter-lg space-y-gutter-md"
              >
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-gutter-md">
                  <div className="space-y-1">
                    <label className="block font-label text-label-md text-on-surface">
                      Consultancy Name
                    </label>
                    <input
                      type="text"
                      value={settings.consultancyName}
                      onChange={(e) => setSettings({ ...settings, consultancyName: e.target.value })}
                      placeholder="NGOJankari"
                      className="w-full rounded border border-outline-variant bg-surface text-on-surface px-gutter-md py-1.5 font-body text-body-md"
                    />
                  </div>
                  <div className="space-y-1">
                    <label className="block font-label text-label-md text-on-surface">
                      Website URL
                    </label>
                    <input
                      type="text"
                      value={settings.website}
                      onChange={(e) => setSettings({ ...settings, website: e.target.value })}
                      placeholder="https://ngojankari.in"
                      className="w-full rounded border border-outline-variant bg-surface text-on-surface px-gutter-md py-1.5 font-body text-body-md"
                    />
                  </div>
                </div>

                <div className="space-y-1">
                  <label className="block font-label text-label-md text-on-surface">
                    Tagline / About Summary
                  </label>
                  <input
                    type="text"
                    value={settings.tagline}
                    onChange={(e) => setSettings({ ...settings, tagline: e.target.value })}
                    placeholder="NGO Registration & Compliance Consultancy"
                    className="w-full rounded border border-outline-variant bg-surface text-on-surface px-gutter-md py-1.5 font-body text-body-md"
                  />
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-gutter-md">
                  <div className="space-y-1">
                    <label className="block font-label text-label-md text-on-surface">
                      Contact Email
                    </label>
                    <input
                      type="email"
                      value={settings.contactEmail}
                      onChange={(e) => setSettings({ ...settings, contactEmail: e.target.value })}
                      className="w-full rounded border border-outline-variant bg-surface text-on-surface px-gutter-md py-1.5 font-body text-body-md"
                    />
                  </div>
                  <div className="space-y-1">
                    <label className="block font-label text-label-md text-on-surface">
                      Primary Phone
                    </label>
                    <input
                      type="tel"
                      value={settings.phone}
                      onChange={(e) => setSettings({ ...settings, phone: e.target.value })}
                      className="w-full rounded border border-outline-variant bg-surface text-on-surface px-gutter-md py-1.5 font-body text-body-md tabular-nums"
                    />
                  </div>
                  <div className="space-y-1">
                    <label className="block font-label text-label-md text-on-surface">
                      WhatsApp / Helpline
                    </label>
                    <input
                      type="tel"
                      value={settings.secondaryPhone}
                      onChange={(e) => setSettings({ ...settings, secondaryPhone: e.target.value })}
                      placeholder="Optional"
                      className="w-full rounded border border-outline-variant bg-surface text-on-surface px-gutter-md py-1.5 font-body text-body-md tabular-nums"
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
                    className="w-full rounded border border-outline-variant bg-surface text-on-surface px-gutter-md py-1.5 font-body text-body-md"
                  />
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-gutter-md">
                  <div className="space-y-1">
                    <label className="block font-label text-label-md text-on-surface">
                      Working Hours
                    </label>
                    <input
                      type="text"
                      value={settings.workingHours}
                      onChange={(e) => setSettings({ ...settings, workingHours: e.target.value })}
                      placeholder="Mon–Sat, 10:00 AM – 6:30 PM IST"
                      className="w-full rounded border border-outline-variant bg-surface text-on-surface px-gutter-md py-1.5 font-body text-body-md"
                    />
                  </div>
                  <div className="space-y-1">
                    <label className="block font-label text-label-md text-on-surface">
                      Google Maps Link
                    </label>
                    <input
                      type="text"
                      value={settings.mapUrl}
                      onChange={(e) => setSettings({ ...settings, mapUrl: e.target.value })}
                      placeholder="https://maps.google.com/..."
                      className="w-full rounded border border-outline-variant bg-surface text-on-surface px-gutter-md py-1.5 font-body text-body-md"
                    />
                  </div>
                </div>
                <div className="space-y-1">
                  <label className="block font-label text-label-md text-on-surface">Time Zone</label>
                  <select
                    value={settings.timezone}
                    onChange={(e) => setSettings({ ...settings, timezone: e.target.value })}
                    className="w-full rounded border border-outline-variant bg-surface text-on-surface px-gutter-md py-1.5 font-body text-body-md"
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

          {/* 2. Billing & PDF */}
          {section === 'billing' && (
            <section className="max-w-2xl space-y-gutter-lg">
              <div className="border-b border-outline-variant pb-gutter-sm">
                <h2 className="font-headline text-headline-sm text-on-surface">
                  Billing, Bank &amp; PDF Defaults
                </h2>
                <p className="font-body text-body-sm text-on-surface-variant mt-0.5">
                  Printed on standard A4 Quotations, Invoices, and Payment Receipts.
                </p>
              </div>
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  saveSettingsPatch(
                    {
                      bankName: settings.bankName,
                      accountName: settings.accountName,
                      accountNumber: settings.accountNumber,
                      ifscCode: settings.ifscCode,
                      upiId: settings.upiId,
                      defaultQuoteNotes: settings.defaultQuoteNotes,
                      defaultQuoteTerms: settings.defaultQuoteTerms,
                      defaultInvoiceTerms: settings.defaultInvoiceTerms,
                    },
                    'Billing & PDF settings saved.'
                  );
                }}
                className="rounded-lg border border-outline-variant bg-surface p-gutter-lg space-y-gutter-md"
              >
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-gutter-md">
                  <div className="space-y-1">
                    <label className="block font-label text-label-md text-on-surface">
                      Bank Name
                    </label>
                    <input
                      type="text"
                      value={settings.bankName}
                      onChange={(e) => setSettings({ ...settings, bankName: e.target.value })}
                      placeholder="e.g., HDFC Bank"
                      className="w-full rounded border border-outline-variant bg-surface text-on-surface px-gutter-md py-1.5 font-body text-body-md"
                    />
                  </div>
                  <div className="space-y-1">
                    <label className="block font-label text-label-md text-on-surface">
                      Account Holder Name
                    </label>
                    <input
                      type="text"
                      value={settings.accountName}
                      onChange={(e) => setSettings({ ...settings, accountName: e.target.value })}
                      placeholder="e.g., NGOJankari"
                      className="w-full rounded border border-outline-variant bg-surface text-on-surface px-gutter-md py-1.5 font-body text-body-md"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-gutter-md">
                  <div className="space-y-1">
                    <label className="block font-label text-label-md text-on-surface">
                      Account Number
                    </label>
                    <input
                      type="text"
                      value={settings.accountNumber}
                      onChange={(e) => setSettings({ ...settings, accountNumber: e.target.value })}
                      placeholder="e.g., 50200012345678"
                      className="w-full rounded border border-outline-variant bg-surface text-on-surface px-gutter-md py-1.5 font-body text-body-md tabular-nums"
                    />
                  </div>
                  <div className="space-y-1">
                    <label className="block font-label text-label-md text-on-surface">
                      IFSC Code
                    </label>
                    <input
                      type="text"
                      value={settings.ifscCode}
                      onChange={(e) => setSettings({ ...settings, ifscCode: e.target.value })}
                      placeholder="e.g., HDFC0001234"
                      className="w-full rounded border border-outline-variant bg-surface text-on-surface px-gutter-md py-1.5 font-body text-body-md uppercase"
                    />
                  </div>
                </div>

                <div className="space-y-1">
                  <label className="block font-label text-label-md text-on-surface">
                    UPI ID (Optional)
                  </label>
                  <input
                    type="text"
                    value={settings.upiId}
                    onChange={(e) => setSettings({ ...settings, upiId: e.target.value })}
                    placeholder="e.g., advisory@hdfcbank"
                    className="w-full rounded border border-outline-variant bg-surface text-on-surface px-gutter-md py-1.5 font-body text-body-md"
                  />
                </div>

                <div className="space-y-1">
                  <label className="block font-label text-label-md text-on-surface">
                    Default Quotation Notes
                  </label>
                  <textarea
                    rows={2}
                    value={settings.defaultQuoteNotes}
                    onChange={(e) =>
                      setSettings({ ...settings, defaultQuoteNotes: e.target.value })
                    }
                    className="w-full rounded border border-outline-variant bg-surface text-on-surface px-gutter-md py-1.5 font-body text-body-md"
                  />
                </div>

                <div className="space-y-1">
                  <label className="block font-label text-label-md text-on-surface">
                    Default Quotation Terms &amp; Conditions
                  </label>
                  <textarea
                    rows={3}
                    value={settings.defaultQuoteTerms}
                    onChange={(e) =>
                      setSettings({ ...settings, defaultQuoteTerms: e.target.value })
                    }
                    className="w-full rounded border border-outline-variant bg-surface text-on-surface px-gutter-md py-1.5 font-body text-body-md"
                  />
                </div>

                <div className="space-y-1">
                  <label className="block font-label text-label-md text-on-surface">
                    Default Invoice Terms &amp; Conditions
                  </label>
                  <textarea
                    rows={3}
                    value={settings.defaultInvoiceTerms}
                    onChange={(e) =>
                      setSettings({ ...settings, defaultInvoiceTerms: e.target.value })
                    }
                    className="w-full rounded border border-outline-variant bg-surface text-on-surface px-gutter-md py-1.5 font-body text-body-md"
                  />
                </div>

                <div className="pt-gutter-sm border-t border-outline-variant flex justify-end">
                  <Button type="submit" loading={busy}>
                    Save Billing Defaults
                  </Button>
                </div>
              </form>
            </section>
          )}

          {/* Task Preferences */}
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
                    className="px-gutter-sm py-1.5 rounded border border-outline-variant bg-surface text-on-surface font-label text-label-md"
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
                    className="px-gutter-sm py-1.5 rounded border border-outline-variant bg-surface text-on-surface font-label text-label-md"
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
                <h3 className="font-headline text-headline-sm text-on-surface">Change Password</h3>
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
                  <h3 className="font-headline text-headline-sm text-on-surface">Active Sessions</h3>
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
                    className="px-gutter-sm py-1.5 rounded border border-outline-variant bg-surface text-on-surface font-label text-label-md"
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
        confirmAction={confirmAction}
        onCloseConfirm={() => setConfirmAction(null)}
        onConfirmAction={async (target) => {
          await revokeSession(target.session.id);
        }}
      />
    </>
  );
}
