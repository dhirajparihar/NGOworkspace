'use client';

import React, { useEffect, useRef, useState } from 'react';
import { ChevronDown, ChevronRight } from 'lucide-react';
import { Button } from '@/components/ui/Button';
import { DraftBanner } from '@/components/ui/DraftBanner';
import { Input, Select, Textarea } from '@/components/ui/FormControls';
import { useToast } from '@/components/ui/Toast';
import { clearDraft, readDraft, writeDraft } from '@/lib/draft-storage';
import {
  AccountStatus,
  CLIENT_TYPES,
  CLIENT_TYPE_LABELS,
  ClientType,
  ORG_TYPES,
  ORG_TYPE_LABELS,
  OrgType,
} from '@/models/constants';
import { MpCityCombobox } from './MpCityCombobox';
import { ClientCredentialsEditor, CredentialDraftItem } from './ClientCredentialsEditor';

export interface CreatedClientDTO {
  id: string;
  name: string;
  clientType: ClientType;
  orgType?: OrgType | null;
  registrationNumber: string;
  organizationRegDate: string | null;
  leadFollowUpDate?: string | null;
  contactPerson: string;
  phone: string;
  email: string;
  city: string;
  credentialId?: string;
  credentialPassword?: string;
  credentials?: CredentialDraftItem[];
  notes: string;
  status: AccountStatus;
}

function buildEmptyForm(defaultClientType: ClientType) {
  return {
    name: '',
    clientType: defaultClientType,
    orgType: 'TRUST' as OrgType,
    registrationNumber: '',
    organizationRegDate: '',
    leadFollowUpDate: '',
    contactPerson: '',
    phone: '',
    email: '',
    city: '',
    credentials: [
      { portal: 'Primary Portal', credentialId: '', credentialPassword: '' },
    ] as CredentialDraftItem[],
    notes: '',
  };
}

export function ClientCreateForm({
  compact = false,
  isAdmin: _isAdmin = true,
  defaultClientType = 'CLIENT',
  submitLabel = 'Add Client',
  onCreated,
  onCancel,
}: {
  compact?: boolean;
  isAdmin?: boolean;
  defaultClientType?: ClientType;
  submitLabel?: string;
  onCreated: (client: CreatedClientDTO) => void;
  onCancel: () => void;
}) {
  void _isAdmin;
  const { showToast } = useToast();
  const [form, setForm] = useState(() => buildEmptyForm(defaultClientType));
  const [showMore, setShowMore] = useState(!compact);
  const [saving, setSaving] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const draftKey = `ngo_draft:client:create:${defaultClientType}`;
  const draftReadyRef = useRef(false);
  const [restoredFromDraft, setRestoredFromDraft] = useState(false);
  const [draftSavedAt, setDraftSavedAt] = useState<number | null>(null);

  useEffect(() => {
    const saved = readDraft<{
      name: string;
      clientType: ClientType;
      orgType: OrgType;
      registrationNumber: string;
      organizationRegDate: string;
      leadFollowUpDate: string;
      contactPerson: string;
      phone: string;
      email: string;
      city: string;
      notes: string;
    }>(draftKey);
    if (saved) {
      setForm((prev) => ({
        ...prev,
        ...saved.data,
      }));
      setShowMore(true);
      setRestoredFromDraft(true);
      setDraftSavedAt(saved.savedAt);
    }
    draftReadyRef.current = true;
  }, [draftKey]);

  useEffect(() => {
    if (!draftReadyRef.current) return;
    const hasInput =
      form.name.trim() !== '' ||
      form.contactPerson.trim() !== '' ||
      form.phone.trim() !== '' ||
      form.email.trim() !== '' ||
      form.city.trim() !== '' ||
      form.registrationNumber.trim() !== '' ||
      form.notes.trim() !== '';

    if (!hasInput) return;

    const timer = setTimeout(() => {
      // Security: exclude portal credentials/passwords from browser localStorage drafts
      const savedAt = writeDraft(draftKey, {
        name: form.name,
        clientType: form.clientType,
        orgType: form.orgType,
        registrationNumber: form.registrationNumber,
        organizationRegDate: form.organizationRegDate,
        leadFollowUpDate: form.leadFollowUpDate,
        contactPerson: form.contactPerson,
        phone: form.phone,
        email: form.email,
        city: form.city,
        notes: form.notes,
      });
      if (savedAt) setDraftSavedAt(savedAt);
    }, 350);

    return () => clearTimeout(timer);
  }, [
    draftKey,
    form.name,
    form.clientType,
    form.orgType,
    form.registrationNumber,
    form.organizationRegDate,
    form.leadFollowUpDate,
    form.contactPerson,
    form.phone,
    form.email,
    form.city,
    form.notes,
  ]);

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
      const cleanedCreds = form.credentials.filter(
        (c) => c.credentialId.trim() !== '' || c.credentialPassword !== ''
      );
      const payload: Record<string, unknown> = {
        name: trimmedName,
        clientType: form.clientType,
        orgType: form.orgType,
        registrationNumber: form.registrationNumber,
        organizationRegDate: form.organizationRegDate || null,
        leadFollowUpDate: form.clientType === 'LEAD' ? form.leadFollowUpDate || null : null,
        contactPerson: form.contactPerson,
        phone: form.phone,
        email: form.email,
        city: form.city,
        credentials: cleanedCreds,
        credentialId: cleanedCreds[0]?.credentialId || '',
        credentialPassword: cleanedCreds[0]?.credentialPassword || '',
        notes: form.notes,
      };

      const res = await fetch('/api/clients', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });
      const data = await res.json();
      if (!res.ok) {
        const msg = data.error?.message || 'Could not add client.';
        setErrorMsg(msg);
        showToast(msg, 'error');
        return;
      }

      const created: CreatedClientDTO = data.client;
      clearDraft(draftKey);
      setRestoredFromDraft(false);
      setDraftSavedAt(null);
      setForm(buildEmptyForm(defaultClientType));
      showToast(`Added ${created.name} (${CLIENT_TYPE_LABELS[created.clientType]})`);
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
      <DraftBanner
        restoredFromDraft={restoredFromDraft}
        savedAt={draftSavedAt}
        securityNote="Portal passwords are excluded for security"
        onDiscard={() => {
          clearDraft(draftKey);
          setForm(buildEmptyForm(defaultClientType));
          setRestoredFromDraft(false);
          setDraftSavedAt(null);
        }}
      />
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
            Client Type <span className="text-error">*</span>
          </label>
          <Select
            value={form.clientType}
            onChange={(e) => setForm({ ...form, clientType: e.target.value as ClientType })}
          >
            {CLIENT_TYPES.map((t) => (
              <option key={t} value={t}>
                {CLIENT_TYPE_LABELS[t]}
              </option>
            ))}
          </Select>
          {form.clientType === 'LEAD' && (
            <p className="font-body text-body-sm text-on-surface-variant">
              Leads stay in Clients directory and are hidden from task creation.
            </p>
          )}
        </div>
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
      </div>

      {form.clientType === 'LEAD' && (
        <div className="space-y-1">
          <label className="block font-label text-label-md text-on-surface">
            Lead Follow-Up Date (optional)
          </label>
          <Input
            type="date"
            aria-label="Lead Follow-Up Date"
            value={form.leadFollowUpDate}
            onChange={(e) => setForm({ ...form, leadFollowUpDate: e.target.value })}
          />
        </div>
      )}

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-gutter-md">
        <div className="space-y-1">
          <label className="block font-label text-label-md text-on-surface">
            City (Madhya Pradesh)
          </label>
          <MpCityCombobox
            value={form.city}
            onChange={(city) => setForm({ ...form, city })}
          />
        </div>
        <div className="space-y-1">
          <label className="block font-label text-label-md text-on-surface">
            Organization Reg. Date
          </label>
          <Input
            type="date"
            aria-label="Organization Reg. Date"
            value={form.organizationRegDate}
            onChange={(e) => setForm({ ...form, organizationRegDate: e.target.value })}
          />
        </div>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-gutter-md">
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
        <div className="space-y-1">
          <label className="block font-label text-label-md text-on-surface">Contact Person</label>
          <Input
            type="text"
            value={form.contactPerson}
            onChange={(e) => setForm({ ...form, contactPerson: e.target.value })}
            placeholder="Primary NGO coordinator"
          />
        </div>
      </div>

      {compact && (
        <button
          type="button"
          onClick={() => setShowMore((prev) => !prev)}
          className="inline-flex items-center gap-1 font-label text-label-md text-primary hover:underline"
        >
          {showMore ? (
            <ChevronDown className="w-3.5 h-3.5" aria-hidden="true" />
          ) : (
            <ChevronRight className="w-3.5 h-3.5" aria-hidden="true" />
          )}
          <span>
            {showMore
              ? 'Hide optional details'
              : 'Add phone, email, credentials & notes (optional)'}
          </span>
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

          <ClientCredentialsEditor
            credentials={form.credentials}
            onChange={(credentials) => setForm({ ...form, credentials })}
          />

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
