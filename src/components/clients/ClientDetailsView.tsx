'use client';

import React, { useEffect, useMemo, useRef, useState } from 'react';
import { AppLink as Link } from '@/components/ui/AppLink';
import { useRouter } from 'next/navigation';
import * as Tabs from '@radix-ui/react-tabs';
import {
  ChevronRight,
  Copy,
  Edit,
  Eye,
  EyeOff,
  Lock,
  Phone,
  Plus,
  Search,
  UserCheck,
  Users,
  X,
} from 'lucide-react';
import { Button } from '@/components/ui/Button';
import { DraftBanner } from '@/components/ui/DraftBanner';
import { StatusBadge, PriorityIndicator } from '@/components/ui/Badge';
import { useToast } from '@/components/ui/Toast';
import { WhatsAppIcon } from '@/components/ui/WhatsAppIcon';
import { useWhatsAppSender } from '@/components/ui/WhatsAppPicker';
import { useAutoSaveDraft } from '@/lib/use-auto-save-draft';
import {
  cn,
  formatDate,
  formatRelativeTime,
  formatUtcDate,
  handleRowKeyDown,
} from '@/lib/utils';
import {
  ClientContactPerson,
  extractClientContacts,
  getWhatsAppRecipients,
  normalizeSingleWhatsAppNumber,
  sanitizeClientContacts,
  syncLegacyContactFields,
} from '@/lib/clients/contact-helpers';
import { getDueUrgency } from '@/lib/tasks/task-workspace-helpers';
import {
  AccountStatus,
  CLIENT_TYPES,
  CLIENT_TYPE_LABELS,
  ClientType,
  LEAD_STAGE_LABELS,
  LEAD_STAGES,
  LeadStage,
  ORG_TYPES,
  ORG_TYPE_LABELS,
  OrgType,
  TaskPriority,
  TaskStatus,
} from '@/models/constants';
import { MpCityCombobox } from './MpCityCombobox';
import { ClientCredentialsEditor, CredentialDraftItem } from './ClientCredentialsEditor';
import { buildEmptyContactPerson, ClientContactsEditor } from './ClientContactsEditor';
import { LeadFollowUpWorkspace } from './LeadFollowUpWorkspace';
import {
  LeadFollowUpLogDTO,
  LeadTodoDTO,
} from '@/lib/services/lead-followup-service';
import { DocumentLinkDTO, DocumentLinksSection } from '@/components/documents/DocumentLinksSection';
import { PaymentRecordDTO } from '@/lib/payments/payment-helpers';
import { ClientPaymentsTab } from '@/components/payments/ClientPaymentsTab';
import { QuotationDTO } from '@/lib/billing/quotation-helpers';
import { BillingProfileDTO, DEFAULT_BILLING_PROFILE } from '@/lib/billing/billing-types';
import { ClientQuotationsTab } from '@/components/quotations/ClientQuotationsTab';
import type {
  QuotationEmployeeOption,
  QuotationServiceOption,
} from '@/components/quotations/QuotationModals';

export interface ClientDetailDTO {
  id: string;
  name: string;
  clientType: ClientType;
  orgType?: OrgType | null;
  registrationNumber: string;
  organizationRegDate: string | null;
  leadFollowUpDate?: string | null;
  leadStage?: LeadStage;
  leadOwnerId?: string | null;
  leadOwnerName?: string | null;
  interestedServices?: string[];
  contactPerson: string;
  phone: string;
  contacts?: ClientContactPerson[];
  email: string;
  city: string;
  credentialId: string;
  credentialPassword: string;
  credentials?: CredentialDraftItem[];
  notes: string;
  status: AccountStatus;
}

export interface ClientTaskDTO {
  id: string;
  code: string;
  serviceName: string;
  servicePrice?: number | null;
  serviceFeeStructure?: import('@/lib/services/service-fees').ServiceFeeItemDTO[];
  ownerName: string | null;
  status: TaskStatus;
  priority: TaskPriority;
  dueDate: string;
  lastUpdatedAt: string;
}

export type ClientDocDTO = DocumentLinkDTO;

export interface ClientActivityDTO {
  id: string;
  taskId: string;
  taskCode: string;
  actorName: string;
  actionType: string;
  note: string;
  createdAt: string;
}

export function ClientDetailsView({
  initialClient,
  tasks,
  documents: initialDocuments,
  activities,
  leadTodos = [],
  followUpLogs = [],
  payments = [],
  quotations = [],
  services = [],
  employees = [],
  billingProfile = DEFAULT_BILLING_PROFILE,
  isAdmin = false,
  backHref = '/admin/clients',
}: {
  initialClient: ClientDetailDTO;
  tasks: ClientTaskDTO[];
  documents: ClientDocDTO[];
  activities: ClientActivityDTO[];
  leadTodos?: LeadTodoDTO[];
  followUpLogs?: LeadFollowUpLogDTO[];
  payments?: PaymentRecordDTO[];
  quotations?: QuotationDTO[];
  services?: QuotationServiceOption[];
  employees?: QuotationEmployeeOption[];
  billingProfile?: BillingProfileDTO;
  isAdmin?: boolean;
  backHref?: string;
}) {
  const router = useRouter();
  const { showToast } = useToast();
  const { openWhatsAppWithPicker } = useWhatsAppSender();

  const [client, setClient] = useState<ClientDetailDTO>(initialClient);
  const [documents, setDocuments] = useState<ClientDocDTO[]>(initialDocuments);
  useEffect(() => {
    setClient(initialClient);
  }, [initialClient]);
  useEffect(() => {
    setDocuments(initialDocuments);
  }, [initialDocuments]);
  const [kpiFilter, setKpiFilter] = useState<'all' | 'active' | 'completed' | 'overdue'>('all');
  const [taskSearch, setTaskSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<'all' | TaskStatus>('all');
  const [visiblePasswords, setVisiblePasswords] = useState<Record<number, boolean>>({});
  const [convertingLead, setConvertingLead] = useState(false);
  const [activeTab, setActiveTab] = useState('tasks');
  const [quoteCreateTrigger, setQuoteCreateTrigger] = useState(0);
  const [savingFollowUp, setSavingFollowUp] = useState(false);

  const displayName = client.name || client.contactPerson || client.phone || 'Unnamed Record';
  const waRecipients = getWhatsAppRecipients(client);
  const clientContacts = useMemo(() => extractClientContacts(client), [client]);
  const waDefaultMessage = `Hello ${displayName}, reaching out from NGOJankari.`;

  async function handleQuickLeadPatch(patch: Record<string, unknown>, toastMessage: string) {
    setSavingFollowUp(true);
    try {
      const res = await fetch(`/api/clients/${client.id}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(patch),
      });
      const data = await res.json();
      if (!res.ok) {
        showToast(data.error?.message || 'Failed to update lead.', 'error');
        return;
      }
      setClient((prev) => ({ ...prev, ...data.client }));
      showToast(toastMessage);
    } catch {
      showToast('Network error updating lead.', 'error');
    } finally {
      setSavingFollowUp(false);
    }
  }

  async function handleQuickFollowUpChange(nextDate: string) {
    setSavingFollowUp(true);
    try {
      const res = await fetch(`/api/clients/${client.id}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ leadFollowUpDate: nextDate || null }),
      });
      if (!res.ok) {
        showToast('Failed to update follow-up date.', 'error');
        return;
      }
      const nextIso = nextDate ? `${nextDate}T00:00:00.000Z` : null;
      setClient((prev) => ({ ...prev, leadFollowUpDate: nextIso }));
      showToast(nextDate ? `Follow-up set to ${formatUtcDate(nextIso)}.` : 'Follow-up date cleared.');
      router.refresh();
    } catch {
      showToast('Network error updating follow-up date.', 'error');
    } finally {
      setSavingFollowUp(false);
    }
  }

  // Inline page editor
  const [isEditing, setIsEditing] = useState(false);
  const [savingEdit, setSavingEdit] = useState(false);
  const infoSectionRef = useRef<HTMLElement | null>(null);

  function toCredentialDrafts(c: ClientDetailDTO): CredentialDraftItem[] {
    if (c.credentials && c.credentials.length > 0) {
      return c.credentials.map((item) => ({
        portal: item.portal || 'Primary Portal',
        credentialId: item.credentialId || '',
        credentialPassword: item.credentialPassword || '',
      }));
    }
    if (c.credentialId || c.credentialPassword) {
      return [
        {
          portal: 'Primary Portal',
          credentialId: c.credentialId || '',
          credentialPassword: c.credentialPassword || '',
        },
      ];
    }
    return [{ portal: 'Primary Portal', credentialId: '', credentialPassword: '' }];
  }

  function toContactDrafts(c: ClientDetailDTO): ClientContactPerson[] {
    const extracted = extractClientContacts(c);
    if (extracted.length > 0) {
      return extracted.map((person) => ({
        name: person.name,
        role: person.role,
        phones:
          person.phones.length > 0
            ? person.phones
            : [{ number: '', isCall: true, isWhatsApp: true }],
      }));
    }
    return [buildEmptyContactPerson()];
  }

  function buildEditFormFromClient(c: ClientDetailDTO) {
    return {
      name: c.name,
      clientType: c.clientType || ('CLIENT' as ClientType),
      orgType: (c.orgType || '') as '' | OrgType,
      registrationNumber: c.registrationNumber,
      organizationRegDate: c.organizationRegDate ? c.organizationRegDate.slice(0, 10) : '',
      leadFollowUpDate: c.leadFollowUpDate ? c.leadFollowUpDate.slice(0, 10) : '',
      leadStage: (c.leadStage || 'NEW') as LeadStage,
      leadOwnerId: c.leadOwnerId || '',
      interestedServicesText: (c.interestedServices || []).join(', '),
      contactPerson: c.contactPerson,
      phone: c.phone,
      contacts: toContactDrafts(c),
      email: c.email,
      city: c.city || '',
      credentials: toCredentialDrafts(c),
      notes: c.notes,
    };
  }

  const [editForm, setEditForm] = useState(() => buildEditFormFromClient(client));

  // Security: exclude portal credentials/passwords from browser localStorage drafts
  const editDraftPayload = useMemo(
    () => ({
      name: editForm.name,
      clientType: editForm.clientType,
      orgType: editForm.orgType,
      registrationNumber: editForm.registrationNumber,
      organizationRegDate: editForm.organizationRegDate,
      leadFollowUpDate: editForm.leadFollowUpDate,
      leadStage: editForm.leadStage,
      leadOwnerId: editForm.leadOwnerId,
      interestedServicesText: editForm.interestedServicesText,
      contactPerson: editForm.contactPerson,
      phone: editForm.phone,
      contacts: editForm.contacts,
      email: editForm.email,
      city: editForm.city,
      notes: editForm.notes,
    }),
    [
      editForm.name,
      editForm.clientType,
      editForm.orgType,
      editForm.registrationNumber,
      editForm.organizationRegDate,
      editForm.leadFollowUpDate,
      editForm.leadStage,
      editForm.leadOwnerId,
      editForm.interestedServicesText,
      editForm.contactPerson,
      editForm.phone,
      editForm.contacts,
      editForm.email,
      editForm.city,
      editForm.notes,
    ]
  );

  const {
    restoredFromDraft: editDraftRestored,
    draftSavedAt: editDraftSavedAt,
    discardDraft: discardEditDraft,
    clearSavedDraft: clearEditDraft,
  } = useAutoSaveDraft({
    enabled: isEditing,
    draftKey: `ngo_draft:client:edit:${client.id}`,
    value: editDraftPayload,
    hasUnsavedInput: () => true,
    onRestore: (saved) => setEditForm((prev) => ({ ...prev, ...saved })),
  });

  function startInlineEdit() {
    setEditForm(buildEditFormFromClient(client));
    setIsEditing(true);
    infoSectionRef.current?.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
  }

  const [nowMs, setNowMs] = useState(() => Date.now());
  useEffect(() => {
    const updateNow = () => setNowMs(Date.now());
    const timer = window.setInterval(updateNow, 60_000);
    return () => window.clearInterval(timer);
  }, []);

  const summary = useMemo(() => {
    const total = tasks.length;
    const completed = tasks.filter((t) => t.status === 'COMPLETED').length;
    const active = total - completed;
    const overdue = tasks.filter(
      (t) => getDueUrgency(t.dueDate, t.status, nowMs).tone === 'overdue'
    ).length;
    return { total, active, completed, overdue };
  }, [tasks, nowMs]);

  const filteredTasks = useMemo(() => {
    const q = taskSearch.trim().toLowerCase();
    return tasks.filter((t) => {
      const isOverdue = getDueUrgency(t.dueDate, t.status, nowMs).tone === 'overdue';
      if (kpiFilter === 'active' && t.status === 'COMPLETED') return false;
      if (kpiFilter === 'completed' && t.status !== 'COMPLETED') return false;
      if (kpiFilter === 'overdue' && !isOverdue) return false;
      if (statusFilter !== 'all' && t.status !== statusFilter) return false;
      if (q) {
        const hay = `${t.code} ${t.serviceName} ${t.ownerName || ''}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [tasks, kpiFilter, statusFilter, taskSearch, nowMs]);

  async function handleConvertToClient() {
    setConvertingLead(true);
    try {
      const res = await fetch(`/api/clients/${client.id}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ clientType: 'CLIENT', leadFollowUpDate: null }),
      });
      const data = await res.json();
      if (!res.ok) {
        showToast(data.error?.message || 'Unable to convert lead.', 'error');
        return;
      }
      setClient((prev) => ({ ...prev, ...data.client }));
      showToast(`${client.name} converted to Client. Task creation is now unlocked.`);
      router.refresh();
    } finally {
      setConvertingLead(false);
    }
  }

  async function handleSaveEdit(e: React.FormEvent) {
    e.preventDefault();
    const cleanedContacts = sanitizeClientContacts(editForm.contacts);
    const syncedContacts = syncLegacyContactFields(cleanedContacts);

    if (editForm.clientType === 'CLIENT' && !editForm.name.trim()) {
      showToast('Organization name is required for Clients.', 'error');
      return;
    }
    if (
      editForm.clientType === 'LEAD' &&
      !syncedContacts.contactPerson.trim() &&
      !editForm.name.trim()
    ) {
      showToast('Enter Contact Person or Organization Name for a Lead.', 'error');
      return;
    }
    setSavingEdit(true);
    try {
      const cleanedCreds = editForm.credentials.filter(
        (c) => c.credentialId.trim() !== '' || c.credentialPassword !== ''
      );
      const res = await fetch(`/api/clients/${client.id}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name: editForm.name,
          clientType: editForm.clientType,
          orgType: editForm.orgType || null,
          registrationNumber: editForm.registrationNumber,
          organizationRegDate: editForm.organizationRegDate || null,
          leadFollowUpDate:
            editForm.clientType === 'LEAD' ? editForm.leadFollowUpDate || null : null,
          leadStage: editForm.leadStage,
          leadOwnerId: editForm.leadOwnerId || null,
          interestedServices: editForm.interestedServicesText
            .split(',')
            .map((s) => s.trim())
            .filter(Boolean),
          contactPerson: syncedContacts.contactPerson,
          phone: syncedContacts.phone,
          contacts: cleanedContacts,
          email: editForm.email,
          city: editForm.city,
          credentials: cleanedCreds,
          credentialId: cleanedCreds[0]?.credentialId || '',
          credentialPassword: cleanedCreds[0]?.credentialPassword || '',
          notes: editForm.notes,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        showToast(data.error?.message || 'Unable to update client.', 'error');
        return;
      }
      setClient((prev) => ({ ...prev, ...data.client }));
      clearEditDraft();
      setIsEditing(false);
      showToast('Details saved.');
      router.refresh();
    } finally {
      setSavingEdit(false);
    }
  }

  return (
    <>
      <header className="sticky top-0 z-20 px-gutter-lg lg:px-gutter-xl py-gutter-md border-b border-outline-variant bg-surface flex flex-wrap items-center justify-between gap-gutter-md shrink-0">
        <div className="space-y-1 min-w-0">
          <nav aria-label="Breadcrumb" className="flex items-center gap-gutter-xs text-on-surface-variant">
            <Link href={backHref} className="font-label text-label-md hover:text-primary">
              Clients
            </Link>
            <ChevronRight className="w-3.5 h-3.5 text-outline" aria-hidden="true" />
            <span className="font-label text-label-md text-on-surface truncate">{displayName}</span>
          </nav>
          <div className="flex flex-wrap items-center gap-gutter-sm">
            <h1 className="font-headline text-headline-lg text-on-surface">{displayName}</h1>
            <span
              className={cn(
                'inline-flex items-center px-gutter-sm py-0.5 rounded font-label text-label-sm border',
                client.clientType === 'LEAD'
                  ? 'bg-warning-container text-on-warning-container border-warning/30'
                  : 'bg-primary-container text-on-primary-container border-primary/20'
              )}
            >
              {CLIENT_TYPE_LABELS[client.clientType || 'CLIENT']}
            </span>
            {client.clientType === 'LEAD' && client.leadStage && (
              <span className="inline-flex items-center px-gutter-sm py-0.5 rounded bg-surface-container text-on-surface-variant border border-outline-variant font-label text-label-sm">
                {LEAD_STAGE_LABELS[client.leadStage]}
              </span>
            )}
            {client.orgType && (
              <span className="inline-flex items-center px-gutter-sm py-0.5 rounded bg-surface-container text-on-surface-variant border border-outline-variant font-label text-label-sm">
                {ORG_TYPE_LABELS[client.orgType]}
              </span>
            )}
            {client.registrationNumber && (
              <span className="font-mono text-mono-sm text-on-surface-variant">
                {client.registrationNumber}
              </span>
            )}
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-gutter-sm">
          {waRecipients.length > 0 && (
            <button
              type="button"
              onClick={() =>
                openWhatsAppWithPicker({
                  clientName: displayName,
                  contacts: client,
                  message: waDefaultMessage,
                  title: `WhatsApp · ${displayName}`,
                })
              }
              className="inline-flex items-center gap-gutter-xs px-gutter-md py-1.5 rounded border border-success bg-success-container text-on-success-container hover:bg-success hover:text-on-success font-label text-label-md transition-colors"
            >
              <WhatsAppIcon className="w-4 h-4" />
              <span>WhatsApp{waRecipients.length > 1 ? ` (${waRecipients.length})` : ''}</span>
            </button>
          )}
          <Button
            variant="secondary"
            onClick={() => (isEditing ? setIsEditing(false) : startInlineEdit())}
          >
            {isEditing ? (
              <>
                <X className="w-4 h-4 text-on-surface-variant" />
                <span>Cancel Edit</span>
              </>
            ) : (
              <>
                <Edit className="w-4 h-4 text-on-surface-variant" />
                <span>Edit Details</span>
              </>
            )}
          </Button>
          <Button
            variant="secondary"
            onClick={() => {
              setActiveTab('quotations');
              setQuoteCreateTrigger((n) => n + 1);
            }}
          >
            <Plus className="w-4 h-4 text-tertiary" aria-hidden="true" />
            <span>Create Quote</span>
          </Button>
          {client.status === 'ACTIVE' && (
            <Link
              href={`/tasks/new?clientId=${client.id}`}
              className="inline-flex items-center gap-gutter-xs px-gutter-md py-1.5 rounded bg-primary text-on-primary font-label text-label-lg hover:opacity-90"
            >
              <Plus className="w-4 h-4" aria-hidden="true" />
              <span>Create Task</span>
            </Link>
          )}
          {(client.clientType || 'CLIENT') === 'LEAD' && (
            <Button onClick={handleConvertToClient} loading={convertingLead} variant="secondary">
              <UserCheck className="w-4 h-4 text-primary" aria-hidden="true" />
              <span>Convert to Client</span>
            </Button>
          )}
        </div>
      </header>

      <main className="flex-1 p-gutter-lg lg:p-gutter-xl space-y-gutter-lg overflow-y-auto">
        {/* Client / Lead Info (Inline View or On-Page Edit) */}
        <section
          ref={infoSectionRef}
          aria-label="Client information"
          className="border border-outline-variant rounded-md bg-surface px-gutter-lg py-gutter-md space-y-gutter-md"
        >
          {isEditing ? (
            <form onSubmit={handleSaveEdit} className="space-y-gutter-md">
              <div className="flex flex-wrap items-center justify-between gap-gutter-sm pb-gutter-sm border-b border-outline-variant">
                <div>
                  <h2 className="font-headline text-headline-sm text-on-surface">
                    Edit Client / Lead Details
                  </h2>
                  <p className="font-body text-body-sm text-on-surface-variant">
                    Update profile details, portal logins, or notes right on this page.
                  </p>
                </div>
                <div className="flex items-center gap-gutter-sm">
                  <Button type="button" variant="secondary" size="sm" onClick={() => setIsEditing(false)}>
                    Cancel
                  </Button>
                  <Button type="submit" size="sm" loading={savingEdit}>
                    Save Changes
                  </Button>
                </div>
              </div>

              <DraftBanner
                restoredFromDraft={editDraftRestored}
                savedAt={editDraftSavedAt}
                securityNote="Portal passwords excluded"
                onDiscard={() => discardEditDraft(() => setEditForm(buildEditFormFromClient(client)))}
              />

              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-gutter-md">
                <div className="space-y-1 sm:col-span-2">
                  <label className="block font-label text-label-sm text-on-surface-variant">
                    NGO / Organization Name{' '}
                    {editForm.clientType === 'CLIENT' ? (
                      <span className="text-error">*</span>
                    ) : (
                      <span className="text-outline">(Optional for Lead)</span>
                    )}
                  </label>
                  <input
                    type="text"
                    required={editForm.clientType === 'CLIENT'}
                    value={editForm.name}
                    onChange={(e) => setEditForm({ ...editForm, name: e.target.value })}
                    placeholder="e.g. Narmada Seva Trust"
                    className="w-full rounded border border-outline-variant bg-surface px-gutter-md py-1.5 font-body text-body-md text-on-surface focus:border-primary focus:outline-none"
                  />
                </div>

                <div className="space-y-1">
                  <label className="block font-label text-label-sm text-on-surface-variant">
                    Client Type
                  </label>
                  <select
                    value={editForm.clientType}
                    onChange={(e) =>
                      setEditForm({ ...editForm, clientType: e.target.value as ClientType })
                    }
                    className="w-full rounded border border-outline-variant bg-surface px-gutter-md py-1.5 font-body text-body-md text-on-surface focus:border-primary focus:outline-none"
                  >
                    {CLIENT_TYPES.map((t) => (
                      <option key={t} value={t}>
                        {CLIENT_TYPE_LABELS[t]}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="space-y-1">
                  <label className="block font-label text-label-sm text-on-surface-variant">
                    Organization Type
                  </label>
                  <select
                    value={editForm.orgType}
                    onChange={(e) =>
                      setEditForm({ ...editForm, orgType: e.target.value as '' | OrgType })
                    }
                    className="w-full rounded border border-outline-variant bg-surface px-gutter-md py-1.5 font-body text-body-md text-on-surface focus:border-primary focus:outline-none"
                  >
                    <option value="">Not specified</option>
                    {ORG_TYPES.map((t) => (
                      <option key={t} value={t}>
                        {ORG_TYPE_LABELS[t]}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="space-y-1">
                  <label className="block font-label text-label-sm text-on-surface-variant">
                    City
                  </label>
                  <MpCityCombobox
                    value={editForm.city}
                    onChange={(city) => setEditForm({ ...editForm, city })}
                    placeholder="Search & select city..."
                  />
                </div>

                <div className="space-y-1">
                  <label className="block font-label text-label-sm text-on-surface-variant">
                    Email Address
                  </label>
                  <input
                    type="email"
                    value={editForm.email}
                    onChange={(e) => setEditForm({ ...editForm, email: e.target.value })}
                    placeholder="email@ngo.org"
                    className="w-full rounded border border-outline-variant bg-surface px-gutter-md py-1.5 font-body text-body-md text-on-surface focus:border-primary focus:outline-none"
                  />
                </div>

                <div className="space-y-1">
                  <label className="block font-label text-label-sm text-on-surface-variant">
                    Registration Number
                  </label>
                  <input
                    type="text"
                    value={editForm.registrationNumber}
                    onChange={(e) =>
                      setEditForm({ ...editForm, registrationNumber: e.target.value })
                    }
                    className="w-full rounded border border-outline-variant bg-surface px-gutter-md py-1.5 font-mono text-mono-sm text-on-surface focus:border-primary focus:outline-none"
                  />
                </div>

                <div className="space-y-1">
                  <label className="block font-label text-label-sm text-on-surface-variant">
                    Organization Reg. Date
                  </label>
                  <input
                    type="date"
                    value={editForm.organizationRegDate}
                    onChange={(e) =>
                      setEditForm({ ...editForm, organizationRegDate: e.target.value })
                    }
                    className="w-full rounded border border-outline-variant bg-surface px-gutter-md py-1.5 font-body text-body-md text-on-surface tabular-nums focus:border-primary focus:outline-none"
                  />
                </div>

                {editForm.clientType === 'LEAD' && (
                  <>
                    <div className="space-y-1">
                      <label className="block font-label text-label-sm text-on-surface-variant">
                        Lead Follow-Up Date
                      </label>
                      <input
                        type="date"
                        value={editForm.leadFollowUpDate}
                        onChange={(e) =>
                          setEditForm({ ...editForm, leadFollowUpDate: e.target.value })
                        }
                        className="w-full rounded border border-outline-variant bg-surface px-gutter-md py-1.5 font-body text-body-md text-on-surface tabular-nums focus:border-primary focus:outline-none"
                      />
                    </div>

                    <div className="space-y-1">
                      <label className="block font-label text-label-sm text-on-surface-variant">
                        Lead Stage
                      </label>
                      <select
                        value={editForm.leadStage}
                        onChange={(e) =>
                          setEditForm({ ...editForm, leadStage: e.target.value as LeadStage })
                        }
                        className="w-full rounded border border-outline-variant bg-surface px-gutter-md py-1.5 font-body text-body-md text-on-surface focus:border-primary focus:outline-none"
                      >
                        {LEAD_STAGES.map((st) => (
                          <option key={st} value={st}>
                            {LEAD_STAGE_LABELS[st]}
                          </option>
                        ))}
                      </select>
                    </div>

                    <div className="space-y-1">
                      <label className="block font-label text-label-sm text-on-surface-variant">
                        Lead Owner / Caller
                      </label>
                      <select
                        value={editForm.leadOwnerId}
                        onChange={(e) =>
                          setEditForm({ ...editForm, leadOwnerId: e.target.value })
                        }
                        className="w-full rounded border border-outline-variant bg-surface px-gutter-md py-1.5 font-body text-body-md text-on-surface focus:border-primary focus:outline-none"
                      >
                        <option value="">Unassigned</option>
                        {employees.map((emp) => (
                          <option key={emp.id} value={emp.id}>
                            {emp.name}
                          </option>
                        ))}
                      </select>
                    </div>

                    <div className="space-y-1 sm:col-span-2">
                      <label className="block font-label text-label-sm text-on-surface-variant">
                        Interested Services (comma-separated)
                      </label>
                      <input
                        type="text"
                        value={editForm.interestedServicesText}
                        onChange={(e) =>
                          setEditForm({ ...editForm, interestedServicesText: e.target.value })
                        }
                        placeholder="e.g. Permanent 12AA & 80G, Dhara 28, Audit"
                        className="w-full rounded border border-outline-variant bg-surface px-gutter-md py-1.5 font-body text-body-md text-on-surface focus:border-primary focus:outline-none"
                      />
                    </div>
                  </>
                )}
              </div>

              <div className="pt-gutter-sm border-t border-outline-variant">
                <ClientContactsEditor
                  contacts={editForm.contacts}
                  onChange={(contacts) => setEditForm({ ...editForm, contacts })}
                />
              </div>

              <div className="pt-gutter-sm border-t border-outline-variant">
                <ClientCredentialsEditor
                  credentials={editForm.credentials}
                  onChange={(credentials) => setEditForm({ ...editForm, credentials })}
                />
              </div>

              <div className="pt-gutter-sm border-t border-outline-variant space-y-1">
                <label className="block font-label text-label-sm text-on-surface-variant">
                  Additional Notes
                </label>
                <textarea
                  rows={2}
                  value={editForm.notes}
                  onChange={(e) => setEditForm({ ...editForm, notes: e.target.value })}
                  placeholder="Optional internal notes or background..."
                  className="w-full rounded border border-outline-variant bg-surface px-gutter-md py-1.5 font-body text-body-md text-on-surface focus:border-primary focus:outline-none"
                />
              </div>

              <div className="flex justify-end gap-gutter-sm pt-gutter-xs">
                <Button type="button" variant="secondary" onClick={() => setIsEditing(false)}>
                  Cancel
                </Button>
                <Button type="submit" loading={savingEdit}>
                  Save Changes
                </Button>
              </div>
            </form>
          ) : (
            <>
              <dl className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-x-gutter-xl gap-y-gutter-md">
            <div>
              <dt className="font-label text-label-sm text-on-surface-variant">Client Type</dt>
              <dd className="mt-0.5 font-body text-body-md text-on-surface">
                {CLIENT_TYPE_LABELS[client.clientType || 'CLIENT']}
              </dd>
            </div>
            <div>
              <dt className="font-label text-label-sm text-on-surface-variant">Organization Type</dt>
              <dd className="mt-0.5 font-body text-body-md text-on-surface">
                {client.orgType ? ORG_TYPE_LABELS[client.orgType] : 'Not specified'}
              </dd>
            </div>
            <div>
              <dt className="font-label text-label-sm text-on-surface-variant">
                Registration Number
              </dt>
              <dd className="mt-0.5 font-mono text-mono-sm text-on-surface">
                {client.registrationNumber || '—'}
              </dd>
            </div>
            <div>
              <dt className="font-label text-label-sm text-on-surface-variant">
                Organization Reg. Date
              </dt>
              <dd className="mt-0.5 font-body text-body-md text-on-surface tabular-nums">
                {formatUtcDate(client.organizationRegDate)}
              </dd>
            </div>
            <div>
              <dt className="font-label text-label-sm text-on-surface-variant">City</dt>
              <dd className="mt-0.5 font-body text-body-md text-on-surface">
                {client.city || '—'}
              </dd>
            </div>
            <div>
              <dt className="font-label text-label-sm text-on-surface-variant">Email Address</dt>
              <dd className="mt-0.5 font-body text-body-md text-primary">{client.email || '—'}</dd>
            </div>
            {(client.clientType === 'LEAD' || client.leadFollowUpDate) && (
              <>
                <div>
                  <dt className="font-label text-label-sm text-on-surface-variant">
                    Lead Follow-Up Date
                  </dt>
                  <dd className="mt-1 flex items-center gap-1.5">
                    <input
                      type="date"
                      aria-label="Lead follow-up date"
                      disabled={savingFollowUp}
                      value={client.leadFollowUpDate ? client.leadFollowUpDate.slice(0, 10) : ''}
                      onChange={(e) => handleQuickFollowUpChange(e.target.value)}
                      className="px-2 py-1 rounded border border-outline-variant bg-surface text-on-surface font-body text-body-sm tabular-nums focus:border-primary focus:outline-none"
                    />
                    {client.leadFollowUpDate && (
                      <button
                        type="button"
                        disabled={savingFollowUp}
                        onClick={() => handleQuickFollowUpChange('')}
                        className="font-label text-label-sm text-outline hover:text-error"
                      >
                        Clear
                      </button>
                    )}
                  </dd>
                </div>

                <div>
                  <dt className="font-label text-label-sm text-on-surface-variant">Lead Stage</dt>
                  <dd className="mt-1">
                    <select
                      aria-label="Lead stage"
                      disabled={savingFollowUp}
                      value={client.leadStage || 'NEW'}
                      onChange={(e) =>
                        handleQuickLeadPatch(
                          { leadStage: e.target.value },
                          `Stage updated to ${LEAD_STAGE_LABELS[e.target.value as LeadStage]}`
                        )
                      }
                      className="px-2 py-1 rounded border border-outline-variant bg-surface text-on-surface font-body text-body-sm focus:border-primary focus:outline-none"
                    >
                      {LEAD_STAGES.map((st) => (
                        <option key={st} value={st}>
                          {LEAD_STAGE_LABELS[st]}
                        </option>
                      ))}
                    </select>
                  </dd>
                </div>

                <div>
                  <dt className="font-label text-label-sm text-on-surface-variant">
                    Assigned Caller / Owner
                  </dt>
                  <dd className="mt-1">
                    <select
                      aria-label="Lead owner"
                      disabled={savingFollowUp}
                      value={client.leadOwnerId || ''}
                      onChange={(e) =>
                        handleQuickLeadPatch(
                          { leadOwnerId: e.target.value || null },
                          e.target.value ? 'Lead owner updated.' : 'Lead owner unassigned.'
                        )
                      }
                      className="px-2 py-1 rounded border border-outline-variant bg-surface text-on-surface font-body text-body-sm focus:border-primary focus:outline-none"
                    >
                      <option value="">Unassigned</option>
                      {employees.map((emp) => (
                        <option key={emp.id} value={emp.id}>
                          {emp.name}
                        </option>
                      ))}
                    </select>
                  </dd>
                </div>

                {client.interestedServices && client.interestedServices.length > 0 && (
                  <div className="sm:col-span-2">
                    <dt className="font-label text-label-sm text-on-surface-variant">
                      Interested Services
                    </dt>
                    <dd className="mt-1 flex flex-wrap gap-1.5">
                      {client.interestedServices.map((svc, idx) => (
                        <span
                          key={idx}
                          className="px-2 py-0.5 rounded bg-surface-container border border-outline-variant font-label text-label-sm text-on-surface"
                        >
                          {svc}
                        </span>
                      ))}
                    </dd>
                  </div>
                )}
              </>
            )}
          </dl>

          <div className="pt-gutter-sm border-t border-outline-variant space-y-gutter-sm">
            <div className="flex items-center gap-1.5 font-label text-label-sm text-on-surface-variant">
              <Users className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Contact Persons ({clientContacts.length})</span>
            </div>
            {clientContacts.length === 0 ? (
              <p className="font-body text-body-sm text-outline">No contact persons saved.</p>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-gutter-sm">
                {clientContacts.map((person, pIdx) => (
                  <div
                    key={pIdx}
                    className="rounded border border-outline-variant bg-surface-container-low px-gutter-md py-gutter-sm space-y-1.5"
                  >
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span className="font-label text-label-md text-on-surface">
                        {person.name || 'Contact Person'}
                      </span>
                      {person.role && (
                        <span className="px-1.5 py-0.5 rounded bg-surface border border-outline-variant font-label text-label-sm text-on-surface-variant">
                          {person.role}
                        </span>
                      )}
                    </div>
                    {person.phones.length === 0 ? (
                      <p className="font-body text-body-sm text-outline">No mobile numbers.</p>
                    ) : (
                      <div className="space-y-1">
                        {person.phones.map((ph, nIdx) => {
                          const waDigits = ph.isWhatsApp
                            ? normalizeSingleWhatsAppNumber(ph.number)
                            : null;
                          return (
                            <div
                              key={nIdx}
                              className="flex flex-wrap items-center justify-between gap-2 text-body-sm"
                            >
                              <div className="flex flex-wrap items-center gap-1.5 min-w-0">
                                <span className="font-mono text-mono-sm text-on-surface tabular-nums">
                                  {ph.number}
                                </span>
                                {ph.isCall && (
                                  <span className="px-1.5 py-0.5 rounded bg-primary-container/50 text-on-primary-container font-label text-[10px]">
                                    Call
                                  </span>
                                )}
                                {ph.isWhatsApp && (
                                  <span className="px-1.5 py-0.5 rounded bg-success-container text-on-success-container font-label text-[10px]">
                                    WhatsApp
                                  </span>
                                )}
                              </div>
                              <div className="flex items-center gap-1 shrink-0">
                                {ph.isCall && (
                                  <a
                                    href={`tel:${ph.number.replace(/\s+/g, '')}`}
                                    title={`Call ${ph.number}`}
                                    aria-label={`Call ${ph.number}`}
                                    className="p-1 rounded text-on-surface-variant hover:text-primary hover:bg-surface"
                                  >
                                    <Phone className="w-3.5 h-3.5" />
                                  </a>
                                )}
                                {waDigits && (
                                  <a
                                    href={`https://wa.me/${waDigits}?text=${encodeURIComponent(
                                      waDefaultMessage
                                    )}`}
                                    target="_blank"
                                    rel="noopener noreferrer"
                                    title={`WhatsApp ${ph.number}`}
                                    aria-label={`WhatsApp ${ph.number}`}
                                    className="p-1 rounded text-success hover:bg-success-container/50"
                                  >
                                    <WhatsAppIcon className="w-3.5 h-3.5" />
                                  </a>
                                )}
                                <button
                                  type="button"
                                  onClick={async () => {
                                    await navigator.clipboard.writeText(ph.number);
                                    showToast('Phone number copied.');
                                  }}
                                  title="Copy number"
                                  aria-label={`Copy ${ph.number}`}
                                  className="p-1 rounded text-on-surface-variant hover:text-primary hover:bg-surface"
                                >
                                  <Copy className="w-3.5 h-3.5" />
                                </button>
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    )}
                  </div>
                ))}
              </div>
            )}
          </div>

          <div className="pt-gutter-sm border-t border-outline-variant space-y-gutter-sm">
            <div className="flex items-center gap-1.5 font-label text-label-sm text-on-surface-variant">
              <Lock className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Client Credentials (Encrypted)</span>
            </div>
            {(() => {
              const credList = toCredentialDrafts(client).filter(
                (item) => item.credentialId || item.credentialPassword
              );
              if (credList.length === 0) {
                return <p className="font-body text-body-sm text-outline">No credentials saved.</p>;
              }
              return (
                <div className="grid grid-cols-1 md:grid-cols-2 gap-gutter-sm">
                  {credList.map((cred, idx) => {
                    const isVisible = Boolean(visiblePasswords[idx]);
                    return (
                      <div
                        key={idx}
                        className="rounded border border-outline-variant bg-surface-container-low px-gutter-md py-gutter-sm space-y-1.5"
                      >
                        <div className="font-label text-label-sm text-on-surface">
                          {cred.portal || 'Primary Portal'}
                        </div>
                        <div className="flex flex-wrap items-center justify-between gap-gutter-md">
                          <div className="min-w-0">
                            <span className="font-label text-label-sm text-on-surface-variant mr-1.5">
                              ID:
                            </span>
                            <span className="font-mono text-mono-sm text-on-surface">
                              {cred.credentialId || '—'}
                            </span>
                            {cred.credentialId && (
                              <button
                                type="button"
                                onClick={async () => {
                                  await navigator.clipboard.writeText(cred.credentialId);
                                  showToast('Client ID copied to clipboard.');
                                }}
                                aria-label={`Copy ${cred.portal} client ID`}
                                className="ml-1.5 inline-flex align-middle text-on-surface-variant hover:text-primary"
                              >
                                <Copy className="w-3.5 h-3.5" />
                              </button>
                            )}
                          </div>
                          <div className="min-w-0">
                            <span className="font-label text-label-sm text-on-surface-variant mr-1.5">
                              Pass:
                            </span>
                            <span className="font-mono text-mono-sm text-on-surface">
                              {cred.credentialPassword
                                ? isVisible
                                  ? cred.credentialPassword
                                  : '••••••••'
                                : '—'}
                            </span>
                            {cred.credentialPassword && (
                              <>
                                <button
                                  type="button"
                                  onClick={() =>
                                    setVisiblePasswords((prev) => ({
                                      ...prev,
                                      [idx]: !prev[idx],
                                    }))
                                  }
                                  aria-label={
                                    isVisible
                                      ? `Hide ${cred.portal} password`
                                      : `Show ${cred.portal} password`
                                  }
                                  className="ml-1.5 inline-flex align-middle text-on-surface-variant hover:text-primary"
                                >
                                  {isVisible ? (
                                    <EyeOff className="w-3.5 h-3.5" />
                                  ) : (
                                    <Eye className="w-3.5 h-3.5" />
                                  )}
                                </button>
                                <button
                                  type="button"
                                  onClick={async () => {
                                    await navigator.clipboard.writeText(cred.credentialPassword);
                                    showToast('Client password copied to clipboard.');
                                  }}
                                  aria-label={`Copy ${cred.portal} password`}
                                  className="ml-1.5 inline-flex align-middle text-on-surface-variant hover:text-primary"
                                >
                                  <Copy className="w-3.5 h-3.5" />
                                </button>
                              </>
                            )}
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>
              );
            })()}
          </div>

          {client.notes && (
            <div className="pt-gutter-sm border-t border-outline-variant">
              <dt className="font-label text-label-sm text-on-surface-variant">Notes</dt>
              <dd className="mt-0.5 font-body text-body-md text-on-surface whitespace-pre-wrap">
                {client.notes}
              </dd>
            </div>
          )}
            </>
          )}
        </section>

        {/* Per-Lead To-Dos (TODO-###) & Follow-Up Call Log */}
        {(client.clientType === 'LEAD' ||
          leadTodos.length > 0 ||
          followUpLogs.length > 0) && (
          <LeadFollowUpWorkspace
            clientId={client.id}
            initialTodos={leadTodos}
            initialLogs={followUpLogs}
            employees={employees}
            currentLeadStage={client.leadStage || 'NEW'}
            onClientMetaSynced={(patch) =>
              setClient((prev) => ({ ...prev, ...patch }))
            }
          />
        )}

        {/* 4 Clickable Summary Metrics */}
        <section aria-label="Task summary" className="grid grid-cols-2 lg:grid-cols-4 gap-gutter-md">
          {[
            { key: 'all' as const, label: 'Total Tasks', value: summary.total, tone: 'text-on-surface' },
            { key: 'active' as const, label: 'Active Tasks', value: summary.active, tone: 'text-info' },
            {
              key: 'completed' as const,
              label: 'Completed Tasks',
              value: summary.completed,
              tone: 'text-success',
            },
            {
              key: 'overdue' as const,
              label: 'Overdue Tasks',
              value: summary.overdue,
              tone: summary.overdue > 0 ? 'text-error' : 'text-on-surface-variant',
            },
          ].map((m) => (
            <button
              key={m.key}
              type="button"
              onClick={() => setKpiFilter(m.key)}
              className={cn(
                'text-left rounded-md border bg-surface p-gutter-md transition-colors duration-state-change',
                kpiFilter === m.key
                  ? 'border-primary ring-1 ring-primary'
                  : 'border-outline-variant hover:border-primary'
              )}
            >
              <span className="font-label text-label-md text-on-surface-variant">{m.label}</span>
              <p className={cn('mt-gutter-xs font-headline text-headline-lg tabular-nums', m.tone)}>
                {m.value}
              </p>
            </button>
          ))}
        </section>

        {/* Content Tabs */}
        <Tabs.Root
          value={activeTab}
          onValueChange={setActiveTab}
          className="border border-outline-variant rounded-md bg-surface overflow-hidden"
        >
          <Tabs.List className="px-gutter-lg border-b border-outline-variant bg-surface-container-low flex items-center gap-gutter-lg">
            <Tabs.Trigger
              value="tasks"
              className="py-gutter-md border-b-2 border-transparent data-[state=active]:border-primary data-[state=active]:text-primary text-on-surface-variant hover:text-on-surface font-label text-label-lg"
            >
              Tasks ({tasks.length})
            </Tabs.Trigger>
            <Tabs.Trigger
              value="documents"
              className="py-gutter-md border-b-2 border-transparent data-[state=active]:border-primary data-[state=active]:text-primary text-on-surface-variant hover:text-on-surface font-label text-label-lg"
            >
              Documents ({documents.length})
            </Tabs.Trigger>
            <Tabs.Trigger
              value="quotations"
              className="py-gutter-md border-b-2 border-transparent data-[state=active]:border-primary data-[state=active]:text-primary text-on-surface-variant hover:text-on-surface font-label text-label-lg"
            >
              Quotations ({quotations.length})
            </Tabs.Trigger>
            <Tabs.Trigger
              value="payments"
              className="py-gutter-md border-b-2 border-transparent data-[state=active]:border-primary data-[state=active]:text-primary text-on-surface-variant hover:text-on-surface font-label text-label-lg"
            >
              Invoices ({payments.length})
            </Tabs.Trigger>
            <Tabs.Trigger
              value="activity"
              className="py-gutter-md border-b-2 border-transparent data-[state=active]:border-primary data-[state=active]:text-primary text-on-surface-variant hover:text-on-surface font-label text-label-lg"
            >
              Activity
            </Tabs.Trigger>
          </Tabs.List>

          <Tabs.Content value="tasks">
            <div className="px-gutter-lg py-gutter-sm border-b border-outline-variant flex flex-wrap items-center justify-between gap-gutter-sm">
              <div className="relative w-full sm:w-64">
                <Search className="w-4 h-4 text-outline absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  type="search"
                  value={taskSearch}
                  onChange={(e) => setTaskSearch(e.target.value)}
                  placeholder="Search service, task, or owner..."
                  className="w-full pl-8 pr-gutter-sm py-1 rounded border border-outline-variant bg-surface text-on-surface font-body text-body-md focus:border-primary focus:ring-1 focus:ring-primary"
                />
              </div>

              <select
                value={statusFilter}
                onChange={(e) => setStatusFilter(e.target.value as 'all' | TaskStatus)}
                className="px-gutter-sm py-1 rounded border border-outline-variant bg-surface text-on-surface font-label text-label-md"
              >
                <option value="all">All Statuses</option>
                <option value="AVAILABLE">Available</option>
                <option value="IN_PROGRESS">In Progress</option>
                <option value="RELEASED">Released</option>
                <option value="AWAITING_CLIENT">Awaiting Client</option>
                <option value="COMPLETED">Completed</option>
              </select>
            </div>

            <div className="overflow-x-auto">
              {filteredTasks.length === 0 ? (
                <div className="p-gutter-xl text-center font-body text-body-md text-on-surface-variant">
                  No tasks match the current filter.
                </div>
              ) : (
                <table className="w-full border-collapse text-left">
                  <thead className="bg-surface-container-low border-b border-outline-variant">
                    <tr>
                      <th className="px-gutter-md py-gutter-sm font-label text-label-md text-on-surface-variant">
                        Service Type
                      </th>
                      <th className="px-gutter-md py-gutter-sm font-label text-label-md text-on-surface-variant">
                        Current Owner
                      </th>
                      <th className="px-gutter-md py-gutter-sm font-label text-label-md text-on-surface-variant">
                        Status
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
                    {filteredTasks.map((t) => {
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
                            <div className="flex items-center gap-gutter-sm">
                              <span className="font-mono text-mono-sm text-outline">{t.code}</span>
                              <span className="font-label text-label-lg text-on-surface">
                                {t.serviceName}
                              </span>
                            </div>
                          </td>
                          <td className="px-gutter-md py-gutter-sm font-body text-body-md text-on-surface">
                            {t.ownerName || (
                              <span className="text-warning font-label text-label-md">Open Pool</span>
                            )}
                          </td>
                          <td className="px-gutter-md py-gutter-sm">
                            <StatusBadge status={t.status} isOverdue={overdue} />
                          </td>
                          <td className="px-gutter-md py-gutter-sm hidden md:table-cell">
                            <PriorityIndicator priority={t.priority} />
                          </td>
                          <td className="px-gutter-md py-gutter-sm font-body text-body-md text-on-surface tabular-nums">
                            {formatDate(t.dueDate)}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              )}
            </div>
          </Tabs.Content>

          <Tabs.Content value="documents" className="p-gutter-md">
            <DocumentLinksSection
              title="Client & Task Document Links"
              subtitle="Add Google Drive links or any web links for this NGO client, and manage links across its tasks."
              target={{ clientId: client.id }}
              documents={documents}
              onDocumentsChange={setDocuments}
              onMutated={() => router.refresh()}
              showScopeBadge
              emptyMessage="No document links added for this client yet. Add a document name and link above."
            />
          </Tabs.Content>

          <Tabs.Content value="activity" className="p-gutter-lg">
            {activities.length === 0 ? (
              <p className="text-center font-body text-body-md text-on-surface-variant">
                No recorded activity for this client yet.
              </p>
            ) : (
              <ol className="relative border-l border-outline-variant ml-3 space-y-gutter-lg pl-gutter-lg">
                {activities.map((a) => (
                  <li key={a.id} className="relative">
                    <span className="absolute -left-[21px] top-1.5 w-2.5 h-2.5 rounded-full bg-primary ring-4 ring-surface" />
                    <div className="flex flex-wrap items-center gap-gutter-sm">
                      <span className="font-label text-label-md text-on-surface">{a.actorName}</span>
                      <span className="font-mono text-mono-sm text-outline">{a.taskCode}</span>
                      <span className="font-body text-body-sm text-outline tabular-nums">
                        {formatRelativeTime(a.createdAt)}
                      </span>
                    </div>
                    <p className="mt-1 font-body text-body-md text-on-surface-variant">{a.note}</p>
                  </li>
                ))}
              </ol>
            )}
          </Tabs.Content>

          <Tabs.Content value="quotations" className="p-gutter-lg">
            <ClientQuotationsTab
              client={{
                id: client.id,
                name: client.name,
                clientType: client.clientType,
                orgType: client.orgType || 'TRUST',
                registrationNumber: client.registrationNumber,
                contactPerson: client.contactPerson,
                phone: client.phone,
                email: client.email,
                city: client.city,
              }}
              initialQuotations={quotations}
              services={services}
              employees={employees}
              billingProfile={billingProfile}
              isAdmin={isAdmin}
              createTrigger={quoteCreateTrigger}
            />
          </Tabs.Content>

          <Tabs.Content value="payments" className="p-gutter-lg">
            <ClientPaymentsTab
              clientId={client.id}
              clientName={client.name}
              initialPayments={payments}
              billingProfile={billingProfile}
              isAdmin={isAdmin}
              clientTasks={tasks.map((t) => ({
                id: t.id,
                code: t.code,
                clientId: client.id,
                dueDate: t.dueDate,
                serviceName: t.serviceName,
                servicePrice: t.servicePrice ?? null,
                serviceFeeStructure: t.serviceFeeStructure,
              }))}
            />
          </Tabs.Content>
        </Tabs.Root>
      </main>
    </>
  );
}
