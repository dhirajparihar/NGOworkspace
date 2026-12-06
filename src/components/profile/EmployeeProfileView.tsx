'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { LockKeyhole, ShieldCheck } from 'lucide-react';
import { Button } from '@/components/ui/Button';
import { PageHeader } from '@/components/ui/PageHeader';
import { AccountStatusBadge } from '@/components/ui/Badge';
import { useToast } from '@/components/ui/Toast';
import { formatRelativeTime, getInitials } from '@/lib/utils';

export function EmployeeProfileView({
  initialProfile,
}: {
  initialProfile: {
    name: string;
    email: string;
    phone: string;
    title: string;
    status: 'ACTIVE' | 'INACTIVE';
    passwordUpdatedAt: string;
    notificationPrefs: {
      onAssigned: boolean;
      onDeadline: boolean;
      onPoolRelease: boolean;
    };
  };
}) {
  const router = useRouter();
  const { showToast } = useToast();

  const [name, setName] = useState(initialProfile.name);
  const [phone, setPhone] = useState(initialProfile.phone);
  const [prefs, setPrefs] = useState(initialProfile.notificationPrefs);
  const [saving, setSaving] = useState(false);

  async function savePersonal(e: React.FormEvent) {
    e.preventDefault();
    setSaving(true);
    try {
      const res = await fetch('/api/profile', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ name, phone }),
      });
      const data = await res.json().catch(() => ({}));
      if (res.ok) {
        showToast('Personal information updated.');
        router.refresh();
      } else {
        showToast(data?.error?.message || 'Unable to save profile.', 'error');
      }
    } catch {
      showToast('Network error while saving profile.', 'error');
    } finally {
      setSaving(false);
    }
  }

  async function updatePref(key: keyof typeof prefs, value: boolean) {
    const previous = prefs;
    const next = { ...prefs, [key]: value };
    setPrefs(next);
    try {
      const res = await fetch('/api/profile', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ notificationPrefs: next }),
      });
      if (!res.ok) {
        const data = await res.json().catch(() => ({}));
        setPrefs(previous);
        showToast(data?.error?.message || 'Unable to update notification preference.', 'error');
        return;
      }
      showToast('Notification preference updated.');
    } catch {
      setPrefs(previous);
      showToast('Network error while updating preference.', 'error');
    }
  }

  return (
    <>
      <PageHeader
        title="Profile"
        subtitle="Account details, notifications, and password settings."
      />

      <main className="flex-1 p-gutter-lg lg:p-gutter-xl overflow-y-auto">
        <div className="max-w-2xl space-y-gutter-lg">
          {/* 1. Personal Information */}
          <section className="rounded-lg border border-outline-variant bg-surface overflow-hidden">
            <header className="px-gutter-lg py-gutter-md border-b border-outline-variant flex items-center justify-between gap-gutter-sm">
              <div className="flex items-center gap-gutter-sm">
                <div className="w-9 h-9 rounded-full bg-primary-container text-on-primary-container flex items-center justify-center shrink-0">
                  <span className="font-label text-label-md">{getInitials(name)}</span>
                </div>
                <div>
                  <h2 className="font-headline text-headline-sm text-on-surface">
                    Personal Information
                  </h2>
                  <p className="font-body text-body-sm text-on-surface-variant">
                    {initialProfile.title} · Employee Role
                  </p>
                </div>
              </div>
              <AccountStatusBadge status={initialProfile.status} />
            </header>

            <form onSubmit={savePersonal} className="p-gutter-lg space-y-gutter-md">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-gutter-md">
                <div className="space-y-1">
                  <label className="block font-label text-label-md text-on-surface">Full Name</label>
                  <input
                    type="text"
                    required
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    className="w-full rounded border border-outline-variant bg-surface px-gutter-md py-1.5 font-body text-body-md text-on-surface"
                  />
                </div>
                <div className="space-y-1">
                  <label className="block font-label text-label-md text-on-surface">
                    Phone Number
                  </label>
                  <input
                    type="tel"
                    value={phone}
                    onChange={(e) => setPhone(e.target.value)}
                    className="w-full rounded border border-outline-variant bg-surface px-gutter-md py-1.5 font-body text-body-md text-on-surface tabular-nums"
                  />
                </div>
              </div>

              <div className="space-y-1">
                <label className="block font-label text-label-md text-on-surface">
                  Email / Username
                </label>
                <input
                  type="email"
                  readOnly
                  value={initialProfile.email}
                  className="w-full rounded border border-outline-variant bg-surface-container-low px-gutter-md py-1.5 font-body text-body-md text-on-surface-variant cursor-not-allowed"
                />
              </div>

              <div className="pt-gutter-sm border-t border-outline-variant flex justify-end">
                <Button type="submit" loading={saving}>
                  Save Changes
                </Button>
              </div>
            </form>
          </section>

          {/* 2. Notification Preferences */}
          <section className="rounded-lg border border-outline-variant bg-surface overflow-hidden">
            <header className="px-gutter-lg py-gutter-md border-b border-outline-variant">
              <h2 className="font-headline text-headline-sm text-on-surface">
                Notification Preferences
              </h2>
            </header>
            <div className="divide-y divide-outline-variant">
              <label className="px-gutter-lg py-gutter-md flex items-center justify-between gap-gutter-md cursor-pointer">
                <span className="font-body text-body-md text-on-surface">
                  New tasks assigned to me
                </span>
                <input
                  type="checkbox"
                  checked={prefs.onAssigned}
                  onChange={(e) => updatePref('onAssigned', e.target.checked)}
                  className="rounded border-outline-variant text-primary"
                />
              </label>
              <label className="px-gutter-lg py-gutter-md flex items-center justify-between gap-gutter-md cursor-pointer">
                <span className="font-body text-body-md text-on-surface">
                  Approaching deadline reminders
                </span>
                <input
                  type="checkbox"
                  checked={prefs.onDeadline}
                  onChange={(e) => updatePref('onDeadline', e.target.checked)}
                  className="rounded border-outline-variant text-primary"
                />
              </label>
              <label className="px-gutter-lg py-gutter-md flex items-center justify-between gap-gutter-md cursor-pointer">
                <span className="font-body text-body-md text-on-surface">
                  Released tasks added to available pool
                </span>
                <input
                  type="checkbox"
                  checked={prefs.onPoolRelease}
                  onChange={(e) => updatePref('onPoolRelease', e.target.checked)}
                  className="rounded border-outline-variant text-primary"
                />
              </label>
            </div>
          </section>

          {/* 3. Password & Security */}
          <section className="rounded-lg border border-outline-variant bg-surface overflow-hidden">
            <header className="px-gutter-lg py-gutter-md border-b border-outline-variant flex items-center justify-between gap-gutter-sm">
              <h2 className="font-headline text-headline-sm text-on-surface">
                Password &amp; Security
              </h2>
              <span className="inline-flex items-center gap-gutter-xs font-label text-label-sm text-success">
                <ShieldCheck className="w-4 h-4" />
                Protected
              </span>
            </header>
            <div className="p-gutter-lg flex flex-col sm:flex-row sm:items-center justify-between gap-gutter-md">
              <div className="space-y-0.5">
                <p className="font-label text-label-lg text-on-surface">Account Password</p>
                <p className="font-body text-body-sm text-on-surface-variant">
                  Last updated {formatRelativeTime(initialProfile.passwordUpdatedAt)}. Use the
                  dedicated security flow to rotate your credentials.
                </p>
              </div>
              <Link
                href="/change-password"
                className="inline-flex items-center justify-center gap-gutter-xs px-gutter-md py-1.5 rounded border border-outline-variant bg-surface text-on-surface hover:bg-surface-container-low font-label text-label-lg shrink-0"
              >
                <LockKeyhole className="w-4 h-4 text-on-surface-variant" />
                <span>Change Password</span>
              </Link>
            </div>
          </section>
        </div>
      </main>
    </>
  );
}
