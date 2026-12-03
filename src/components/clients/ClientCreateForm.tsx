'use client';

import React, { useState } from 'react';
import { ChevronDown, ChevronRight } from 'lucide-react';
import { Button } from '@/components/ui/Button';
import { Input, Select, Textarea } from '@/components/ui/FormControls';
import { useToast } from '@/components/ui/Toast';
import { AccountStatus, ORG_TYPES, ORG_TYPE_LABELS, OrgType } from '@/models/constants';

export interface CreatedClientDTO {
  id: string;
  name: string;
  orgType: OrgType;
  registrationNumber: string;
  contactPerson: string;
  phone: string;
  email: string;
  address: string;
  notes: string;
  status: AccountStatus;
  portalEnabled?: boolean;
}

const EMPTY_CLIENT_FORM = {
  name: '',
  orgType: 'TRUST' as OrgType,
  registrationNumber: '',
  contactPerson: '',
  phone: '',
  email: '',
  address: '',
  notes: '',
};

export function ClientCreateForm({
  compact = false,
  submitLabel = 'Add Client',
  onCreated,
  onCancel,
}: {
  compact?: boolean;
  submitLabel?: string;
  onCreated: (client: CreatedClientDTO) => void;
  onCancel: () => void;
}) {
  const { showToast } = useToast();
  const [form, setForm] = useState(EMPTY_CLIENT_FORM);
  const [showMore, setShowMore] = useState(!compact);
  const [saving, setSaving] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setErrorMsg(null);
    const trimmedName = form.name.trim();
    if (trimmedName.length < 2) {
      setErrorMsg('Organization name must be at least 2 characters.');
      return;
    }

    setSaving(true);
    try {
      const res = await fetch('/api/clients', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ ...form, name: trimmedName }),
      });
      const data = await res.json();
      if (!res.ok) {
        const msg = data.error?.message || 'Could not add client.';
        setErrorMsg(msg);
        showToast(msg, 'error');
        return;
      }

      const created: CreatedClientDTO = data.client;
      setForm(EMPTY_CLIENT_FORM);
      showToast(`Added ${created.name}`);
      onCreated(created);
    } catch {
      setErrorMsg('Network error adding client.');
      showToast('Network error adding client.', 'error');
    } finally {
      setSaving(false);
    }
  }

  return (
    <form onSubmit={handleSubmit} className="space-y-gutter-md">
      {errorMsg && (
        <div
          role="alert"
          className="rounded border border-error/30 bg-error-container/50 px-gutter-md py-gutter-sm font-body text-body-sm text-error"
        >
          {errorMsg}
        </div>
      )}

      <div className="space-y-1">
        <label className="block font-label text-label-md text-on-surface">
          NGO / Organization Name <span className="text-error">*</span>
        </label>
        <Input
          type="text"
          required
          autoFocus
          value={form.name}
          onChange={(e) => setForm({ ...form, name: e.target.value })}
          placeholder="e.g. Global Water Relief"
        />
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-gutter-md">
        <div className="space-y-1">
          <label className="block font-label text-label-md text-on-surface">
            Organization Type <span className="text-error">*</span>
          </label>
          <Select
            value={form.orgType}
            onChange={(e) => setForm({ ...form, orgType: e.target.value as OrgType })}
          >
            {ORG_TYPES.map((t) => (
              <option key={t} value={t}>
                {ORG_TYPE_LABELS[t]}
              </option>
            ))}
          </Select>
        </div>
        <div className="space-y-1">
          <label className="block font-label text-label-md text-on-surface">
            Registration Number
          </label>
          <Input
            type="text"
            mono
            value={form.registrationNumber}
            onChange={(e) => setForm({ ...form, registrationNumber: e.target.value })}
            placeholder="REG-TR-2026-001"
          />
        </div>
      </div>

      <div className="space-y-1">
        <label className="block font-label text-label-md text-on-surface">Contact Person</label>
        <Input
          type="text"
          value={form.contactPerson}
          onChange={(e) => setForm({ ...form, contactPerson: e.target.value })}
          placeholder="Primary NGO coordinator"
        />
      </div>

      {compact && (
        <button
          type="button"
          onClick={() => setShowMore((prev) => !prev)}
          className="inline-flex items-center gap-1 font-label text-label-sm text-primary hover:underline"
        >
          {showMore ? (
            <ChevronDown className="w-3.5 h-3.5" aria-hidden="true" />
          ) : (
            <ChevronRight className="w-3.5 h-3.5" aria-hidden="true" />
          )}
          <span>{showMore ? 'Hide optional contact details' : 'Add phone, email, address & notes (optional)'}</span>
        </button>
      )}

      {showMore && (
        <>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-gutter-md">
            <div className="space-y-1">
              <label className="block font-label text-label-md text-on-surface">Phone Number</label>
              <Input
                type="tel"
                value={form.phone}
                onChange={(e) => setForm({ ...form, phone: e.target.value })}
              />
            </div>
            <div className="space-y-1">
              <label className="block font-label text-label-md text-on-surface">
                Email Address
              </label>
              <Input
                type="email"
                value={form.email}
                onChange={(e) => setForm({ ...form, email: e.target.value })}
              />
            </div>
          </div>

          <div className="space-y-1">
            <label className="block font-label text-label-md text-on-surface">Address</label>
            <Input
              type="text"
              value={form.address}
              onChange={(e) => setForm({ ...form, address: e.target.value })}
            />
          </div>

          <div className="space-y-1">
            <label className="block font-label text-label-md text-on-surface">
              Additional Notes
            </label>
            <Textarea
              rows={compact ? 2 : 3}
              value={form.notes}
              onChange={(e) => setForm({ ...form, notes: e.target.value })}
            />
          </div>
        </>
      )}

      <div className="pt-gutter-md border-t border-outline-variant flex justify-end gap-gutter-sm">
        <Button type="button" variant="secondary" onClick={onCancel} disabled={saving}>
          Cancel
        </Button>
        <Button type="submit" loading={saving}>
          {submitLabel}
        </Button>
      </div>
    </form>
  );
}
