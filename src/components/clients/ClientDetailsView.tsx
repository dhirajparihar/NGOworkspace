'use client';

import React, { useMemo, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import * as Tabs from '@radix-ui/react-tabs';
import {
  Check,
  ChevronRight,
  Copy,
  Download,
  Edit,
  Eye,
  EyeOff,
  FileText,
  Lock,
  Plus,
  RefreshCw,
  Search,
  UserCheck,
} from 'lucide-react';
import { Button } from '@/components/ui/Button';
import { StatusBadge, PriorityIndicator } from '@/components/ui/Badge';
import { Modal } from '@/components/ui/Modal';
import { useToast } from '@/components/ui/Toast';
import { cn, formatDate, formatRelativeTime, formatUtcDate } from '@/lib/utils';
import {
  AccountStatus,
  CLIENT_TYPES,
  CLIENT_TYPE_LABELS,
  ClientType,
  ORG_TYPES,
  ORG_TYPE_LABELS,
  OrgType,
  TaskPriority,
  TaskStatus,
} from '@/models/constants';
import { MpCityCombobox } from './MpCityCombobox';
import { ClientCredentialsEditor, CredentialDraftItem } from './ClientCredentialsEditor';

export interface ClientDetailDTO {
  id: string;
  name: string;
  clientType: ClientType;
  orgType: OrgType;
  registrationNumber: string;
  organizationRegDate: string | null;
  leadFollowUpDate?: string | null;
  contactPerson: string;
  phone: string;
  email: string;
  city: string;
  credentialId: string;
  credentialPassword: string;
  credentials?: CredentialDraftItem[];
  notes: string;
  status: AccountStatus;
  portalToken: string;
  portalEnabled: boolean;
}

export interface ClientTaskDTO {
  id: string;
  code: string;
  title: string;
  serviceName: string;
  ownerName: string | null;
  status: TaskStatus;
  priority: TaskPriority;
  dueDate: string;
  lastUpdatedAt: string;
}

export interface ClientDocDTO {
  id: string;
  fileName: string;
  docType: string;
  uploadedByLabel: string;
  uploadedViaPortal: boolean;
  createdAt: string;
}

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
  documents,
  activities,
  appOrigin,
}: {
  initialClient: ClientDetailDTO;
  tasks: ClientTaskDTO[];
  documents: ClientDocDTO[];
  activities: ClientActivityDTO[];
  appOrigin: string;
}) {
  const router = useRouter();
  const { showToast } = useToast();

  const [client, setClient] = useState<ClientDetailDTO>(initialClient);
  const [kpiFilter, setKpiFilter] = useState<'all' | 'active' | 'completed' | 'overdue'>('all');
  const [taskSearch, setTaskSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<'all' | TaskStatus>('all');
  const [copied, setCopied] = useState(false);
  const [visiblePasswords, setVisiblePasswords] = useState<Record<number, boolean>>({});
  const [convertingLead, setConvertingLead] = useState(false);

  // Edit modal
  const [editOpen, setEditOpen] = useState(false);
  const [savingEdit, setSavingEdit] = useState(false);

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

  const [editForm, setEditForm] = useState({
    name: client.name,
    clientType: client.clientType || ('CLIENT' as ClientType),
    orgType: client.orgType,
    registrationNumber: client.registrationNumber,
    organizationRegDate: client.organizationRegDate
      ? client.organizationRegDate.slice(0, 10)
      : '',
    leadFollowUpDate: client.leadFollowUpDate ? client.leadFollowUpDate.slice(0, 10) : '',
    contactPerson: client.contactPerson,
    phone: client.phone,
    email: client.email,
    city: client.city || '',
    credentials: toCredentialDrafts(client),
    notes: client.notes,
  });

  function openEditModal() {
    setEditForm({
      name: client.name,
      clientType: client.clientType || 'CLIENT',
      orgType: client.orgType,
      registrationNumber: client.registrationNumber,
      organizationRegDate: client.organizationRegDate
        ? client.organizationRegDate.slice(0, 10)
        : '',
      leadFollowUpDate: client.leadFollowUpDate ? client.leadFollowUpDate.slice(0, 10) : '',
      contactPerson: client.contactPerson,
      phone: client.phone,
      email: client.email,
      city: client.city || '',
      credentials: toCredentialDrafts(client),
      notes: client.notes,
    });
    setEditOpen(true);
  }

  const nowMs = Date.now();
  const summary = useMemo(() => {
    const total = tasks.length;
    const completed = tasks.filter((t) => t.status === 'COMPLETED').length;
    const active = total - completed;
    const overdue = tasks.filter(
      (t) => t.status !== 'COMPLETED' && new Date(t.dueDate).getTime() < nowMs
    ).length;
    return { total, active, completed, overdue };
  }, [tasks, nowMs]);

  const filteredTasks = useMemo(() => {
    const q = taskSearch.trim().toLowerCase();
    return tasks.filter((t) => {
      const isOverdue = t.status !== 'COMPLETED' && new Date(t.dueDate).getTime() < nowMs;
      if (kpiFilter === 'active' && t.status === 'COMPLETED') return false;
      if (kpiFilter === 'completed' && t.status !== 'COMPLETED') return false;
      if (kpiFilter === 'overdue' && !isOverdue) return false;
      if (statusFilter !== 'all' && t.status !== statusFilter) return false;
      if (q) {
        const hay = `${t.code} ${t.title} ${t.serviceName} ${t.ownerName || ''}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [tasks, kpiFilter, statusFilter, taskSearch, nowMs]);

  const portalUrl = `${appOrigin}/portal/${client.portalToken}`;

  async function copyPortalUrl() {
    await navigator.clipboard.writeText(portalUrl);
    setCopied(true);
    showToast('Client portal link copied to clipboard.');
    setTimeout(() => setCopied(false), 2000);
  }

  async function togglePortalEnabled() {
    const next = !client.portalEnabled;
    const res = await fetch(`/api/clients/${client.id}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ portalEnabled: next }),
    });
    if (res.ok) {
      setClient((prev) => ({ ...prev, portalEnabled: next }));
      showToast(next ? 'Client portal link enabled.' : 'Client portal link disabled.');
    }
  }

  async function regeneratePortalLink() {
    const res = await fetch(`/api/clients/${client.id}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ regeneratePortalToken: true }),
    });
    if (res.ok) {
      const data = await res.json();
      setClient((prev) => ({ ...prev, portalToken: data.client.portalToken }));
      showToast('Generated a new portal link; previous link is now revoked.');
    }
  }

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
          orgType: editForm.orgType,
          registrationNumber: editForm.registrationNumber,
          organizationRegDate: editForm.organizationRegDate || null,
          leadFollowUpDate:
            editForm.clientType === 'LEAD' ? editForm.leadFollowUpDate || null : null,
          contactPerson: editForm.contactPerson,
          phone: editForm.phone,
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
      setEditOpen(false);
      showToast('Client details updated.');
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
            <Link href="/admin/clients" className="font-label text-label-md hover:text-primary">
              Clients
            </Link>
            <ChevronRight className="w-3.5 h-3.5 text-outline" aria-hidden="true" />
            <span className="font-label text-label-md text-on-surface truncate">{client.name}</span>
          </nav>
          <div className="flex flex-wrap items-center gap-gutter-sm">
            <h1 className="font-headline text-headline-lg text-on-surface">{client.name}</h1>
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
            <span className="inline-flex items-center px-gutter-sm py-0.5 rounded bg-surface-container text-on-surface-variant border border-outline-variant font-label text-label-sm">
              {ORG_TYPE_LABELS[client.orgType]}
            </span>
            {client.registrationNumber && (
              <span className="font-mono text-mono-sm text-on-surface-variant">
                {client.registrationNumber}
              </span>
            )}
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-gutter-sm">
          <Button variant="secondary" onClick={openEditModal}>
            <Edit className="w-4 h-4 text-on-surface-variant" />
            <span>Edit Details</span>
          </Button>
          {(client.clientType || 'CLIENT') === 'CLIENT' ? (
            <Link
              href={`/tasks/new?clientId=${client.id}`}
              className="inline-flex items-center gap-gutter-xs px-gutter-md py-1.5 rounded bg-primary text-on-primary font-label text-label-lg hover:opacity-90"
            >
              <Plus className="w-4 h-4" aria-hidden="true" />
              <span>Create Task</span>
            </Link>
          ) : (
            <Button onClick={handleConvertToClient} loading={convertingLead}>
              <UserCheck className="w-4 h-4" aria-hidden="true" />
              <span>Convert to Client</span>
            </Button>
          )}
        </div>
      </header>

      <main className="flex-1 p-gutter-lg lg:p-gutter-xl space-y-gutter-lg overflow-y-auto">
        {/* Client Info */}
        <section
          aria-label="Client information"
          className="border border-outline-variant rounded-md bg-surface px-gutter-lg py-gutter-md space-y-gutter-md"
        >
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
                {ORG_TYPE_LABELS[client.orgType]}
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
              <dt className="font-label text-label-sm text-on-surface-variant">City (MP)</dt>
              <dd className="mt-0.5 font-body text-body-md text-on-surface">
                {client.city || '—'}
              </dd>
            </div>
            <div>
              <dt className="font-label text-label-sm text-on-surface-variant">Contact Person</dt>
              <dd className="mt-0.5 font-body text-body-md text-on-surface">
                {client.contactPerson || '—'}
              </dd>
            </div>
            <div>
              <dt className="font-label text-label-sm text-on-surface-variant">Phone Number</dt>
              <dd className="mt-0.5 font-body text-body-md text-on-surface tabular-nums">
                {client.phone || '—'}
              </dd>
            </div>
            <div>
              <dt className="font-label text-label-sm text-on-surface-variant">Email Address</dt>
              <dd className="mt-0.5 font-body text-body-md text-primary">{client.email || '—'}</dd>
            </div>
            {(client.clientType === 'LEAD' || client.leadFollowUpDate) && (
              <div>
                <dt className="font-label text-label-sm text-on-surface-variant">
                  Lead Follow-Up Date
                </dt>
                <dd className="mt-0.5 font-body text-body-md text-on-surface tabular-nums">
                  {formatUtcDate(client.leadFollowUpDate)}
                </dd>
              </div>
            )}
          </dl>

          <div className="pt-gutter-sm border-t border-outline-variant space-y-gutter-sm">
            <div className="flex items-center gap-1.5 font-label text-label-sm text-on-surface-variant">
              <Lock className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Client Credentials (Admin Only · Encrypted)</span>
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
                                    setVisiblePasswords((prev) => ({ ...prev, [idx]: !prev[idx] }))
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
        </section>

        {/* External Client Upload & Status Portal Link */}
        <section
          aria-label="External client upload link"
          className="border border-outline-variant rounded-md bg-surface px-gutter-lg py-gutter-md flex flex-col xl:flex-row xl:items-center justify-between gap-gutter-md"
        >
          <div className="space-y-1 min-w-0">
            <div className="flex items-center gap-gutter-sm">
              <h2 className="font-headline text-headline-sm text-on-surface">
                Client Upload &amp; Status Portal Link
              </h2>
              <span
                className={cn(
                  'inline-flex items-center gap-gutter-xs px-gutter-sm py-0.5 rounded-full font-label text-label-sm',
                  client.portalEnabled
                    ? 'bg-success-container text-on-success-container'
                    : 'bg-surface-container text-on-surface-variant border border-outline-variant'
                )}
              >
                <span
                  className={cn(
                    'w-1.5 h-1.5 rounded-full',
                    client.portalEnabled ? 'bg-success' : 'bg-outline'
                  )}
                />
                {client.portalEnabled ? 'Active' : 'Disabled'}
              </span>
            </div>
            <p className="font-body text-body-sm text-on-surface-variant">
              Share with {client.contactPerson || 'the NGO contact'} to view open deliverables and
              upload requested compliance documents without a login.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-gutter-sm shrink-0">
            <input
              type="text"
              readOnly
              value={portalUrl}
              aria-label="External client upload link"
              className="w-full sm:w-72 px-gutter-sm py-1.5 rounded border border-outline-variant bg-surface-container-low font-mono text-mono-sm text-on-surface"
            />
            <Button variant="secondary" size="sm" onClick={copyPortalUrl}>
              {copied ? <Check className="w-3.5 h-3.5 text-success" /> : <Copy className="w-3.5 h-3.5" />}
              <span>{copied ? 'Copied' : 'Copy Link'}</span>
            </Button>
            <Button variant="secondary" size="sm" onClick={togglePortalEnabled}>
              {client.portalEnabled ? 'Disable' : 'Enable'}
            </Button>
            <Button
              variant="ghost"
              size="sm"
              onClick={regeneratePortalLink}
              title="Revoke current link and generate a new one"
            >
              <RefreshCw className="w-3.5 h-3.5" />
              <span>Rotate</span>
            </Button>
          </div>
        </section>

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
              <span className="font-label text-label-sm text-on-surface-variant">{m.label}</span>
              <p className={cn('mt-gutter-xs font-headline text-headline-lg tabular-nums', m.tone)}>
                {m.value}
              </p>
            </button>
          ))}
        </section>

        {/* Content Tabs */}
        <Tabs.Root
          defaultValue="tasks"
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
                        Task
                      </th>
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
                      const overdue =
                        t.status !== 'COMPLETED' && new Date(t.dueDate).getTime() < nowMs;
                      return (
                        <tr
                          key={t.id}
                          onClick={() => router.push(`/tasks/${t.id}`)}
                          className="hover:bg-surface-container-low cursor-pointer"
                        >
                          <td className="px-gutter-md py-gutter-sm">
                            <div className="flex items-center gap-gutter-sm">
                              <span className="font-mono text-mono-sm text-outline">{t.code}</span>
                              <span className="font-label text-label-lg text-on-surface">
                                {t.title}
                              </span>
                            </div>
                          </td>
                          <td className="px-gutter-md py-gutter-sm font-body text-body-md text-on-surface-variant">
                            {t.serviceName}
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

          <Tabs.Content value="documents">
            {documents.length === 0 ? (
              <div className="p-gutter-xl text-center font-body text-body-md text-on-surface-variant">
                No documents uploaded for this client yet.
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full border-collapse text-left">
                  <thead className="bg-surface-container-low border-b border-outline-variant">
                    <tr>
                      <th className="px-gutter-md py-gutter-sm font-label text-label-md text-on-surface-variant">
                        File Name
                      </th>
                      <th className="px-gutter-md py-gutter-sm font-label text-label-md text-on-surface-variant hidden sm:table-cell">
                        Document Type
                      </th>
                      <th className="px-gutter-md py-gutter-sm font-label text-label-md text-on-surface-variant">
                        Uploaded By
                      </th>
                      <th className="px-gutter-md py-gutter-sm font-label text-label-md text-on-surface-variant">
                        Upload Date
                      </th>
                      <th className="px-gutter-md py-gutter-sm text-right font-label text-label-md text-on-surface-variant">
                        Action
                      </th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-outline-variant">
                    {documents.map((doc) => (
                      <tr key={doc.id} className="hover:bg-surface-container-low">
                        <td className="px-gutter-md py-gutter-sm flex items-center gap-gutter-sm">
                          <FileText className="w-4 h-4 text-primary shrink-0" />
                          <span className="font-label text-label-lg text-on-surface">
                            {doc.fileName}
                          </span>
                        </td>
                        <td className="px-gutter-md py-gutter-sm hidden sm:table-cell">
                          <span className="inline-flex items-center px-gutter-sm py-0.5 rounded bg-surface-container text-on-surface-variant border border-outline-variant font-label text-label-sm">
                            {doc.docType || 'Deliverable'}
                          </span>
                        </td>
                        <td className="px-gutter-md py-gutter-sm font-body text-body-md text-on-surface-variant">
                          {doc.uploadedByLabel}
                          {doc.uploadedViaPortal && ' (Client Portal)'}
                        </td>
                        <td className="px-gutter-md py-gutter-sm font-body text-body-sm text-outline tabular-nums">
                          {formatDate(doc.createdAt)}
                        </td>
                        <td className="px-gutter-md py-gutter-sm text-right">
                          <a
                            href={`/api/documents/${doc.id}/download`}
                            download={doc.fileName}
                            className="inline-flex items-center gap-gutter-xs px-gutter-sm py-1 rounded border border-outline-variant bg-surface text-on-surface hover:bg-surface-container-low font-label text-label-md"
                          >
                            <Download className="w-3.5 h-3.5" />
                            <span>Download</span>
                          </a>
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
        </Tabs.Root>
      </main>

      <Modal open={editOpen} onOpenChange={setEditOpen} title="Edit Client Details">
        <form onSubmit={handleSaveEdit} className="space-y-gutter-md">
          <div className="space-y-1">
            <label className="block font-label text-label-md text-on-surface">
              Organization Name
            </label>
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
              <label className="block font-label text-label-md text-on-surface">Client Type</label>
              <select
                value={editForm.clientType}
                onChange={(e) =>
                  setEditForm({ ...editForm, clientType: e.target.value as ClientType })
                }
                className="w-full rounded border border-outline-variant bg-surface px-gutter-md py-1.5 font-body text-body-md text-on-surface"
              >
                {CLIENT_TYPES.map((t) => (
                  <option key={t} value={t}>
                    {CLIENT_TYPE_LABELS[t]}
                  </option>
                ))}
              </select>
            </div>
            <div className="space-y-1">
              <label className="block font-label text-label-md text-on-surface">
                Organization Type
              </label>
              <select
                value={editForm.orgType}
                onChange={(e) => setEditForm({ ...editForm, orgType: e.target.value as OrgType })}
                className="w-full rounded border border-outline-variant bg-surface px-gutter-md py-1.5 font-body text-body-md text-on-surface"
              >
                {ORG_TYPES.map((t) => (
                  <option key={t} value={t}>
                    {ORG_TYPE_LABELS[t]}
                  </option>
                ))}
              </select>
            </div>
          </div>
          {editForm.clientType === 'LEAD' && (
            <div className="space-y-1">
              <label className="block font-label text-label-md text-on-surface">
                Lead Follow-Up Date
              </label>
              <input
                type="date"
                value={editForm.leadFollowUpDate}
                onChange={(e) => setEditForm({ ...editForm, leadFollowUpDate: e.target.value })}
                className="w-full rounded border border-outline-variant bg-surface px-gutter-md py-1.5 font-body text-body-md text-on-surface"
              />
            </div>
          )}
          <div className="grid grid-cols-2 gap-gutter-md">
            <div className="space-y-1">
              <label className="block font-label text-label-md text-on-surface">
                City (Madhya Pradesh)
              </label>
              <MpCityCombobox
                value={editForm.city}
                onChange={(city) => setEditForm({ ...editForm, city })}
              />
            </div>
            <div className="space-y-1">
              <label className="block font-label text-label-md text-on-surface">
                Org. Reg. Date
              </label>
              <input
                type="date"
                value={editForm.organizationRegDate}
                onChange={(e) =>
                  setEditForm({ ...editForm, organizationRegDate: e.target.value })
                }
                className="w-full rounded border border-outline-variant bg-surface px-gutter-md py-1.5 font-body text-body-md text-on-surface"
              />
            </div>
          </div>
          <div className="grid grid-cols-2 gap-gutter-md">
            <div className="space-y-1">
              <label className="block font-label text-label-md text-on-surface">Reg. No.</label>
              <input
                type="text"
                value={editForm.registrationNumber}
                onChange={(e) =>
                  setEditForm({ ...editForm, registrationNumber: e.target.value })
                }
                className="w-full rounded border border-outline-variant bg-surface px-gutter-md py-1.5 font-mono text-mono-sm text-on-surface"
              />
            </div>
            <div className="space-y-1">
              <label className="block font-label text-label-md text-on-surface">
                Contact Person
              </label>
              <input
                type="text"
                value={editForm.contactPerson}
                onChange={(e) => setEditForm({ ...editForm, contactPerson: e.target.value })}
                className="w-full rounded border border-outline-variant bg-surface px-gutter-md py-1.5 font-body text-body-md text-on-surface"
              />
            </div>
          </div>
          <div className="grid grid-cols-2 gap-gutter-md">
            <div className="space-y-1">
              <label className="block font-label text-label-md text-on-surface">Phone</label>
              <input
                type="tel"
                value={editForm.phone}
                onChange={(e) => setEditForm({ ...editForm, phone: e.target.value })}
                className="w-full rounded border border-outline-variant bg-surface px-gutter-md py-1.5 font-body text-body-md text-on-surface"
              />
            </div>
            <div className="space-y-1">
              <label className="block font-label text-label-md text-on-surface">Email</label>
              <input
                type="email"
                value={editForm.email}
                onChange={(e) => setEditForm({ ...editForm, email: e.target.value })}
                className="w-full rounded border border-outline-variant bg-surface px-gutter-md py-1.5 font-body text-body-md text-on-surface"
              />
            </div>
          </div>
          <ClientCredentialsEditor
            credentials={editForm.credentials}
            onChange={(credentials) => setEditForm({ ...editForm, credentials })}
          />
          <div className="space-y-1">
            <label className="block font-label text-label-md text-on-surface">
              Additional Notes
            </label>
            <textarea
              rows={2}
              value={editForm.notes}
              onChange={(e) => setEditForm({ ...editForm, notes: e.target.value })}
              className="w-full rounded border border-outline-variant bg-surface px-gutter-md py-1.5 font-body text-body-md text-on-surface"
            />
          </div>
          <div className="flex justify-end gap-gutter-sm pt-gutter-sm">
            <Button type="button" variant="secondary" onClick={() => setEditOpen(false)}>
              Cancel
            </Button>
            <Button type="submit" loading={savingEdit}>
              Save Changes
            </Button>
          </div>
        </form>
      </Modal>
    </>
  );
}
