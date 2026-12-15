'use client';

import React, { useEffect, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import { ChevronDown, ChevronRight } from 'lucide-react';
import { Button } from '@/components/ui/Button';
import { DraftBanner } from '@/components/ui/DraftBanner';
import { Input, Select, Textarea } from '@/components/ui/FormControls';
import { useToast } from '@/components/ui/Toast';
import { clearDraft, readDraft, writeDraft } from '@/lib/draft-storage';
import { cn } from '@/lib/utils';
import {
  AccountStatus,
  CLIENT_TYPES,
  CLIENT_TYPE_LABELS,
  ClientType,
  LeadStage,
  ORG_TYPES,
  ORG_TYPE_LABELS,
  OrgType,
} from '@/models/constants';
import { MpCityCombobox } from './MpCityCombobox';
import { ClientCredentialsEditor, CredentialDraftItem } from './ClientCredentialsEditor';
import { buildEmptyContactPerson, ClientContactsEditor } from './ClientContactsEditor';
import {
  ClientContactPerson,
  sanitizeClientContacts,
  syncLegacyContactFields,
} from '@/lib/clients/contact-helpers';

export interface CreatedClientDTO {
  id: string;
  name: string;
  clientType: ClientType;
  orgType?: OrgType | null;
  registrationNumber: string;
  organizationRegDate: string | null;
  leadFollowUpDate?: string | null;
  leadStage?: LeadStage;
  leadOwnerId?: string | null;
  interestedServices?: string[];
  contactPerson: string;
  phone: string;
  contacts?: ClientContactPerson[];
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
    orgType: (defaultClientType === 'LEAD' ? '' : 'TRUST') as '' | OrgType,
    registrationNumber: '',
    organizationRegDate: '',
    leadFollowUpDate: '',
    contactPerson: '',
    phone: '',
    contacts: [buildEmptyContactPerson()] as ClientContactPerson[],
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
  hideRecordTypeToggle = false,
  submitLabel = 'Add Client',
  showCreateTaskShortcut = !compact,
  onCreated,
  onCancel,
}: {
  compact?: boolean;
  isAdmin?: boolean;
  defaultClientType?: ClientType;
  hideRecordTypeToggle?: boolean;
  submitLabel?: string;
  showCreateTaskShortcut?: boolean;
  onCreated: (client: CreatedClientDTO) => void;
  onCancel: () => void;
}) {
  void _isAdmin;
  const router = useRouter();
  const { showToast } = useToast();
  const [form, setForm] = useState(() => buildEmptyForm(defaultClientType));
  const [showMore, setShowMore] = useState(!compact);
  const [saving, setSaving] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const isLead = form.clientType === 'LEAD';

  const draftKey = `ngo_draft:client:create:${defaultClientType}`;
  const draftReadyRef = useRef(false);
  const [restoredFromDraft, setRestoredFromDraft] = useState(false);
  const [draftSavedAt, setDraftSavedAt] = useState<number | null>(null);

  useEffect(() => {
    const saved = readDraft<{
      name: string;
      clientType: ClientType;
      orgType: '' | OrgType;
      registrationNumber: string;
      organizationRegDate: string;
      leadFollowUpDate: string;
      contactPerson: string;
      phone: string;
      contacts?: ClientContactPerson[];
      email: string;
      city: string;
      notes: string;
    }>(draftKey);
    if (saved) {
      setForm((prev) => ({
        ...prev,
        ...saved.data,
        clientType: hideRecordTypeToggle ? defaultClientType : saved.data.clientType,
      }));
      setRestoredFromDraft(true);
      setDraftSavedAt(saved.savedAt);
    }
    draftReadyRef.current = true;
  }, [draftKey, hideRecordTypeToggle, defaultClientType]);

  useEffect(() => {
    if (!draftReadyRef.current) return;
    const hasInput =
      form.name.trim() !== '' ||
      form.contactPerson.trim() !== '' ||
      form.phone.trim() !== '' ||
      form.contacts.some(
        (c) =>
          c.name.trim() !== '' ||
          c.role.trim() !== '' ||
          c.phones.some((p) => p.number.trim() !== '')
      ) ||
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
        contacts: form.contacts,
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
    form.contacts,
    form.email,
    form.city,
    form.notes,
  ]);

  async function saveClientRecord(redirectToCreateTask: boolean) {
    setErrorMsg(null);
    const trimmedName = form.name.trim();
    const cleanedContacts = sanitizeClientContacts(form.contacts);
    const syncedContacts = syncLegacyContactFields(cleanedContacts);

    if (isLead) {
      if (syncedContacts.contactPerson.length < 2 && trimmedName.length < 2) {
        setErrorMsg('Please enter the contact person name (or NGO name).');
        return;
      }
      if (!syncedContacts.phone) {
        setErrorMsg('Mobile number is required for leads.');
        return;
      }
      if (!form.city.trim()) {
        setErrorMsg('Please select a city from the list.');
        return;
      }
    } else if (trimmedName.length < 2) {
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
        orgType: form.orgType ? form.orgType : isLead ? null : 'TRUST',
        registrationNumber: form.registrationNumber,
        organizationRegDate: form.organizationRegDate || null,
        leadFollowUpDate: isLead ? form.leadFollowUpDate || null : null,
        contactPerson: syncedContacts.contactPerson,
        phone: syncedContacts.phone,
        contacts: cleanedContacts,
        email: form.email.trim(),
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
        const msg = data.error?.message || 'Could not add record.';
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

      if (redirectToCreateTask) {
        router.push(`/tasks/new?clientId=${created.id}`);
      }
    } catch {
      setErrorMsg('Network error adding record.');
      showToast('Network error adding record.', 'error');
    } finally {
      setSaving(false);
    }
  }

  function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    void saveClientRecord(false);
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

      {/* Client vs Lead Toggle */}
      {!hideRecordTypeToggle && (
        <div className="space-y-1">
          <label className="block font-label text-label-md text-on-surface">
            Record Type <span className="text-error">*</span>
          </label>
          <div className="grid grid-cols-2 rounded-md border border-outline-variant bg-surface-container-low p-0.5">
            {CLIENT_TYPES.map((t) => {
              const active = form.clientType === t;
              return (
                <button
                  key={t}
                  type="button"
                  onClick={() =>
                    setForm((prev) => ({
                      ...prev,
                      clientType: t,
                      orgType: t === 'LEAD' ? (prev.orgType === 'TRUST' ? '' : prev.orgType) : prev.orgType || 'TRUST',
                    }))
                  }
                  className={cn(
                    'py-1.5 rounded font-label text-label-md transition-colors',
                    active
                      ? 'bg-surface text-primary shadow-sm border border-outline-variant'
                      : 'text-on-surface-variant hover:text-on-surface'
                  )}
                >
                  {CLIENT_TYPE_LABELS[t]}
                </button>
              );
            })}
          </div>
        </div>
      )}

      {/* Multi-Contact Persons & Numbers */}
      <ClientContactsEditor
        contacts={form.contacts}
        onChange={(contacts) => setForm((prev) => ({ ...prev, contacts }))}
        requiredPrimary={isLead}
      />

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-gutter-md">
        <div className="space-y-1">
          <label className="block font-label text-label-md text-on-surface">
            City {isLead && <span className="text-error">*</span>}
          </label>
          <MpCityCombobox
            value={form.city}
            onChange={(city) => setForm({ ...form, city })}
            placeholder="Search & select city..."
          />
        </div>

        <div className="space-y-1">
          <label className="block font-label text-label-md text-on-surface">Email Address</label>
          <Input
            type="email"
            value={form.email}
            onChange={(e) => setForm({ ...form, email: e.target.value })}
            placeholder="contact@ngo.org"
          />
        </div>
      </div>

      {/* NGO Organization Details */}
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-gutter-md">
        <div className="space-y-1">
          <label className="block font-label text-label-md text-on-surface">
            NGO / Organization Name {!isLead && <span className="text-error">*</span>}
          </label>
          <Input
            type="text"
            required={!isLead}
            autoFocus={!isLead}
            value={form.name}
            onChange={(e) => setForm({ ...form, name: e.target.value })}
            placeholder={isLead ? 'Optional (defaults to person name)' : 'e.g. Global Water Relief'}
          />
        </div>

        <div className="space-y-1">
          <label className="block font-label text-label-md text-on-surface">
            Organization Type {!isLead && <span className="text-error">*</span>}
          </label>
          <Select
            value={form.orgType}
            onChange={(e) => setForm({ ...form, orgType: e.target.value as '' | OrgType })}
          >
            {isLead && <option value="">Not specified</option>}
            {ORG_TYPES.map((t) => (
              <option key={t} value={t}>
                {ORG_TYPE_LABELS[t]}
              </option>
            ))}
          </Select>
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

      {isLead && (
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
            {showMore ? 'Hide portal logins & notes' : 'Add portal logins & notes (optional)'}
          </span>
        </button>
      )}

      {showMore && (
        <>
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

      <div className="pt-gutter-md border-t border-outline-variant flex flex-wrap justify-end gap-gutter-sm">
        <Button type="button" variant="secondary" onClick={onCancel} disabled={saving}>
          Cancel
        </Button>
        {showCreateTaskShortcut && (
          <Button
            type="button"
            variant="secondary"
            loading={saving}
            onClick={() => void saveClientRecord(true)}
          >
            Save &amp; Create Task
          </Button>
        )}
        <Button type="submit" loading={saving}>
          {isLead ? 'Save Lead' : submitLabel}
        </Button>
      </div>
    </form>
  );
}
