'use client';

import React, { useEffect, useMemo, useState } from 'react';
import { AppLink as Link } from '@/components/ui/AppLink';
import { useRouter } from 'next/navigation';
import {
  Building2,
  Download,
  MoreHorizontal,
  PhoneCall,
  Plus,
  Search,
  UserCheck,
  Users,
} from 'lucide-react';
import * as DropdownMenu from '@radix-ui/react-dropdown-menu';
import { Button } from '@/components/ui/Button';
import { Input } from '@/components/ui/FormControls';
import { PageHeader } from '@/components/ui/PageHeader';
import { PaginationControls } from '@/components/ui/PaginationControls';
import { SlideOverDrawer } from '@/components/ui/Drawer';
import { SortableTableHeader } from '@/components/ui/SortableTableHeader';
import { useToast } from '@/components/ui/Toast';
import { WhatsAppIcon } from '@/components/ui/WhatsAppIcon';
import { useWhatsAppSender } from '@/components/ui/WhatsAppPicker';
import {
  ClientContactPerson,
  extractClientContacts,
  getWhatsAppRecipients,
} from '@/lib/clients/contact-helpers';
import {
  ClientSortBy,
  ClientTabScope,
  FollowUpFilter,
  SortDirection,
  filterAndSortClients,
  getClientDirectoryCounts,
  getClientDisplayTitle,
  getDefaultSortDirection,
  getFollowUpState,
  getTodayIstDayString,
} from '@/lib/clients/client-directory-helpers';
import {
  cn,
  formatRelativeTime,
  formatUtcDate,
  handleRowKeyDown,
  triggerCsvDownload,
} from '@/lib/utils';
import {
  AccountStatus,
  CLIENT_TYPE_LABELS,
  ClientType,
  INDIA_CITIES,
  LEAD_STAGE_LABELS,
  LEAD_STAGES,
  LeadStage,
  MONTH_OPTIONS,
  ORG_TYPES,
  ORG_TYPE_LABELS,
  OrgType,
} from '@/models/constants';
import { ClientCreateForm, CreatedClientDTO } from './ClientCreateForm';

export interface ClientRowDTO {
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
  openTodosCount?: number;
  contactPerson: string;
  phone: string;
  contacts?: ClientContactPerson[];
  email: string;
  city: string;
  status: AccountStatus;
  activeTasks: number;
  completedTasks: number;
  lastActivityAt: string | null;
}

export function AdminClientsView({
  initialClients,
  employees = [],
  initialRegMonth = 'all',
  initialCity = 'all',
  initialClientType = 'CLIENT',
  isAdmin = true,
  basePath = '/admin/clients',
}: {
  initialClients: ClientRowDTO[];
  employees?: Array<{ id: string; name: string }>;
  initialRegMonth?: string;
  initialCity?: string;
  initialClientType?: ClientTabScope;
  isAdmin?: boolean;
  basePath?: string;
}) {
  const router = useRouter();
  const { showToast } = useToast();
  const { openWhatsAppWithPicker } = useWhatsAppSender();

  const [clients, setClients] = useState<ClientRowDTO[]>(initialClients);
  useEffect(() => {
    setClients(initialClients);
  }, [initialClients]);

  const [activeTab, setActiveTab] = useState<ClientTabScope>(initialClientType);
  useEffect(() => {
    setActiveTab(initialClientType);
  }, [initialClientType]);

  const [search, setSearch] = useState('');
  const [typeFilter, setTypeFilter] = useState<'all' | OrgType>('all');
  const [cityFilter, setCityFilter] = useState<string>(initialCity);
  const [regMonthFilter, setRegMonthFilter] = useState<'all' | string>(initialRegMonth);
  const [followUpFilter, setFollowUpFilter] = useState<FollowUpFilter>('all');
  const [leadStageFilter, setLeadStageFilter] = useState<'all' | LeadStage>('all');
  const [leadOwnerFilter, setLeadOwnerFilter] = useState<string>('all');
  const [statusFilter, setStatusFilter] = useState<'all' | AccountStatus>('all');
  const initialSort: ClientSortBy = initialClientType === 'LEAD' ? 'followUp' : 'name';
  const [sortBy, setSortBy] = useState<ClientSortBy>(initialSort);
  const [sortDir, setSortDir] = useState<SortDirection>(() => getDefaultSortDirection(initialSort));

  useEffect(() => {
    setCityFilter(initialCity);
  }, [initialCity]);
  useEffect(() => {
    setRegMonthFilter(initialRegMonth);
  }, [initialRegMonth]);

  // Add Client / Lead Drawer & Pagination / Bulk Lead Selection
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [editingFollowUpId, setEditingFollowUpId] = useState<string | null>(null);
  const [savingFollowUpId, setSavingFollowUpId] = useState<string | null>(null);
  const [exportingCsv, setExportingCsv] = useState(false);

  const PAGE_SIZE = 50;
  const [page, setPage] = useState(1);

  const [selectedLeadIds, setSelectedLeadIds] = useState<Set<string>>(() => new Set());
  const [bulkOwner, setBulkOwner] = useState<string>('__keep__');
  const [bulkStage, setBulkStage] = useState<string>('__keep__');
  const [bulkFollowUpMode, setBulkFollowUpMode] = useState<'keep' | 'set' | 'clear'>('keep');
  const [bulkFollowUpDate, setBulkFollowUpDate] = useState<string>('');
  const [applyingBulk, setApplyingBulk] = useState(false);

  const todayIst = useMemo(() => getTodayIstDayString(), []);
  const counts = useMemo(() => getClientDirectoryCounts(clients), [clients]);

  const filtered = useMemo(
    () =>
      filterAndSortClients(
        clients,
        {
          tab: activeTab,
          search,
          orgType: typeFilter,
          city: cityFilter,
          regMonth: regMonthFilter,
          followUp: followUpFilter,
          leadStage: leadStageFilter,
          leadOwner: leadOwnerFilter,
          status: statusFilter,
          sortBy,
          sortDir,
        },
        todayIst
      ),
    [
      clients,
      activeTab,
      search,
      typeFilter,
      cityFilter,
      regMonthFilter,
      followUpFilter,
      leadStageFilter,
      leadOwnerFilter,
      statusFilter,
      sortBy,
      sortDir,
      todayIst,
    ]
  );

  useEffect(() => {
    setPage(1);
  }, [
    activeTab,
    search,
    typeFilter,
    cityFilter,
    regMonthFilter,
    followUpFilter,
    leadStageFilter,
    leadOwnerFilter,
    statusFilter,
    sortBy,
    sortDir,
  ]);

  const totalPages = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE));
  const safePage = Math.min(page, totalPages);
  const paginated = useMemo(
    () => filtered.slice((safePage - 1) * PAGE_SIZE, safePage * PAGE_SIZE),
    [filtered, safePage]
  );

  function handleColumnSort(col: ClientSortBy) {
    if (sortBy === col) {
      setSortDir((prev) => (prev === 'asc' ? 'desc' : 'asc'));
    } else {
      setSortBy(col);
      setSortDir(getDefaultSortDirection(col));
    }
  }

  function handleTabChange(nextTab: ClientTabScope) {
    setActiveTab(nextTab);
    setSelectedLeadIds(new Set());

    if (nextTab === 'LEAD') {
      setTypeFilter('all');
      setRegMonthFilter('all');
      if (sortBy === 'regDate' || sortBy === 'orgType' || sortBy === 'contact') {
        setSortBy('followUp');
        setSortDir(getDefaultSortDirection('followUp'));
      }
    } else {
      setFollowUpFilter('all');
      setLeadStageFilter('all');
      setLeadOwnerFilter('all');
      if (sortBy === 'followUp' || sortBy === 'mobile' || sortBy === 'ngo') {
        setSortBy('name');
        setSortDir(getDefaultSortDirection('name'));
      }
    }

    if (typeof window !== 'undefined') {
      const url = new URL(window.location.href);
      if (nextTab === 'CLIENT') {
        url.searchParams.delete('clientType');
      } else {
        url.searchParams.set('clientType', nextTab);
      }
      window.history.replaceState({}, '', `${url.pathname}${url.search}`);
    }
  }

  function handleClientCreated(client: CreatedClientDTO) {
    const created: ClientRowDTO = {
      id: client.id,
      name: client.name,
      clientType: client.clientType || 'CLIENT',
      orgType: client.orgType,
      registrationNumber: client.registrationNumber,
      organizationRegDate: client.organizationRegDate ?? null,
      leadFollowUpDate: client.leadFollowUpDate ?? null,
      leadStage: client.leadStage || 'NEW',
      leadOwnerId: client.leadOwnerId ?? null,
      leadOwnerName:
        employees.find((e) => e.id === client.leadOwnerId)?.name || null,
      interestedServices: client.interestedServices || [],
      openTodosCount: 0,
      contactPerson: client.contactPerson,
      phone: client.phone,
      contacts: client.contacts || [],
      email: client.email,
      city: client.city || '',
      status: client.status,
      activeTasks: 0,
      completedTasks: 0,
      lastActivityAt: new Date().toISOString(),
    };
    setClients((prev) => [created, ...prev]);
    setDrawerOpen(false);
    // Switch to the created item's tab so the user sees it right away
    if (activeTab !== 'all' && created.clientType !== activeTab) {
      handleTabChange(created.clientType);
    }
  }

  async function handleConvertToClient(client: ClientRowDTO) {
    const displayName = getClientDisplayTitle(client);
    try {
      const res = await fetch(`/api/clients/${client.id}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ clientType: 'CLIENT', leadFollowUpDate: null }),
      });
      if (!res.ok) {
        showToast('Failed to convert lead to client.', 'error');
        return;
      }
      setClients((prev) =>
        prev.map((c) =>
          c.id === client.id ? { ...c, clientType: 'CLIENT', leadFollowUpDate: null } : c
        )
      );
      showToast(`${displayName} converted to Client.`);
    } catch {
      showToast('Network error converting lead.', 'error');
    }
  }

  async function handleQuickFollowUpUpdate(client: ClientRowDTO, nextDate: string | null) {
    const displayName = getClientDisplayTitle(client);
    setSavingFollowUpId(client.id);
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
      setClients((prev) =>
        prev.map((c) => (c.id === client.id ? { ...c, leadFollowUpDate: nextIso } : c))
      );
      setEditingFollowUpId(null);
      showToast(
        nextIso
          ? `Follow-up for ${displayName} set to ${formatUtcDate(nextIso)}.`
          : `Cleared follow-up for ${displayName}.`
      );
    } catch {
      showToast('Network error updating follow-up date.', 'error');
    } finally {
      setSavingFollowUpId(null);
    }
  }

  async function handleArchiveClient(client: ClientRowDTO) {
    const displayName = getClientDisplayTitle(client);
    const nextStatus: AccountStatus = client.status === 'ACTIVE' ? 'INACTIVE' : 'ACTIVE';
    try {
      const res = await fetch(`/api/clients/${client.id}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ status: nextStatus }),
      });
      if (!res.ok) {
        showToast('Failed to update status.', 'error');
        return;
      }
      setClients((prev) =>
        prev.map((c) => (c.id === client.id ? { ...c, status: nextStatus } : c))
      );
      showToast(`${displayName} marked ${nextStatus === 'ACTIVE' ? 'Active' : 'Inactive'}.`);
    } catch {
      showToast('Network error.', 'error');
    }
  }

  async function handleExportCsv() {
    if (filtered.length === 0) return;
    setExportingCsv(true);
    try {
      const res = await fetch('/api/clients/export', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ ids: filtered.map((c) => c.id) }),
      });
      if (!res.ok) {
        showToast('Failed to export CSV.', 'error');
        return;
      }
      const csv = await res.text();
      const filename =
        activeTab === 'LEAD' ? 'ngo-workspace-leads.csv' : 'ngo-workspace-clients.csv';
      triggerCsvDownload(csv, filename);
      showToast(
        `Exported ${filtered.length} ${activeTab === 'LEAD' ? 'lead' : 'client'} record${
          filtered.length === 1 ? '' : 's'
        } to CSV.`
      );
    } catch {
      showToast('Network error exporting CSV.', 'error');
    } finally {
      setExportingCsv(false);
    }
  }

  async function handleBulkApply() {
    const ids = Array.from(selectedLeadIds);
    if (ids.length === 0) return;
    const payload: Record<string, unknown> = { ids };
    if (bulkOwner !== '__keep__') {
      payload.leadOwnerId = bulkOwner === '' ? null : bulkOwner;
    }
    if (bulkStage !== '__keep__') {
      payload.leadStage = bulkStage;
    }
    if (bulkFollowUpMode === 'clear') {
      payload.leadFollowUpDate = null;
    } else if (bulkFollowUpMode === 'set') {
      if (!bulkFollowUpDate) {
        showToast('Please select a follow-up date.', 'error');
        return;
      }
      payload.leadFollowUpDate = bulkFollowUpDate;
    }

    if (
      payload.leadOwnerId === undefined &&
      payload.leadStage === undefined &&
      payload.leadFollowUpDate === undefined
    ) {
      showToast('Select at least one change to apply.', 'error');
      return;
    }

    setApplyingBulk(true);
    try {
      const res = await fetch('/api/clients/bulk', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });
      const data = await res.json();
      if (!res.ok) {
        showToast(data.error?.message || 'Unable to bulk update leads.', 'error');
        return;
      }
      const idSet = new Set(ids);
      setClients((prev) =>
        prev.map((c) => {
          if (!idSet.has(c.id)) return c;
          return {
            ...c,
            ...(data.leadOwnerId !== undefined
              ? { leadOwnerId: data.leadOwnerId, leadOwnerName: data.leadOwnerName ?? null }
              : {}),
            ...(data.leadStage !== undefined ? { leadStage: data.leadStage } : {}),
            ...(data.leadFollowUpDate !== undefined
              ? { leadFollowUpDate: data.leadFollowUpDate }
              : {}),
          };
        })
      );
      setSelectedLeadIds(new Set());
      setBulkOwner('__keep__');
      setBulkStage('__keep__');
      setBulkFollowUpMode('keep');
      setBulkFollowUpDate('');
      showToast(`Updated ${ids.length} lead${ids.length === 1 ? '' : 's'}.`);
    } catch {
      showToast('Network error during bulk update.', 'error');
    } finally {
      setApplyingBulk(false);
    }
  }

  const hasActiveFilters =
    search.trim() !== '' ||
    typeFilter !== 'all' ||
    cityFilter !== 'all' ||
    regMonthFilter !== 'all' ||
    followUpFilter !== 'all' ||
    leadStageFilter !== 'all' ||
    leadOwnerFilter !== 'all' ||
    statusFilter !== 'all';

  function clearFilters() {
    setSearch('');
    setTypeFilter('all');
    setCityFilter('all');
    setRegMonthFilter('all');
    setFollowUpFilter('all');
    setLeadStageFilter('all');
    setLeadOwnerFilter('all');
    setStatusFilter('all');
    setSelectedLeadIds(new Set());
  }

  const isLeadView = activeTab === 'LEAD';
  const defaultDrawerType: ClientType = isLeadView ? 'LEAD' : 'CLIENT';

  const headerTabs = (
    <div className="flex items-center">
      <h1 className="sr-only">Clients and Leads Directory</h1>
      <div
        role="tablist"
        aria-label="Client directory view"
        className="inline-flex items-center p-1 rounded-lg bg-surface-container border border-outline-variant gap-1"
      >
        {(
          [
            { key: 'CLIENT' as const, label: 'Clients', count: counts.clientCount },
            { key: 'LEAD' as const, label: 'Leads', count: counts.leadCount },
            { key: 'all' as const, label: 'All', count: counts.allCount },
          ] satisfies { key: ClientTabScope; label: string; count: number }[]
        ).map((tab) => {
          const selected = activeTab === tab.key;
          return (
            <button
              key={tab.key}
              type="button"
              role="tab"
              aria-selected={selected}
              onClick={() => handleTabChange(tab.key)}
              className={cn(
                'inline-flex items-center gap-1.5 px-3 py-1 rounded-md font-label text-label-lg transition-colors whitespace-nowrap',
                selected
                  ? 'bg-primary text-on-primary shadow-sm'
                  : 'text-on-surface-variant hover:text-on-surface hover:bg-surface-container-high'
              )}
            >
              <span>{tab.label}</span>
              <span
                className={cn(
                  'inline-flex items-center justify-center min-w-[22px] px-1.5 py-0.5 rounded-full font-label text-label-sm tabular-nums',
                  selected
                    ? 'bg-primary-container text-on-primary-container'
                    : tab.key === 'LEAD' && tab.count > 0
                      ? 'bg-warning-container text-on-warning-container'
                      : 'bg-surface text-on-surface-variant border border-outline-variant'
                )}
              >
                {tab.count}
              </span>
            </button>
          );
        })}
      </div>
    </div>
  );

  return (
    <>
      <div className="flex flex-col lg:shrink-0 lg:h-screen lg:max-h-screen lg:overflow-hidden">
        <PageHeader
          tabs={headerTabs}
          actions={
            <div className="flex items-center gap-gutter-sm">
              {isLeadView && (
                <Link
                  href="/follow-ups"
                  className="inline-flex items-center gap-1.5 px-gutter-md py-1.5 rounded border border-outline-variant bg-surface text-on-surface hover:bg-surface-container-low font-label text-label-lg"
                >
                  <PhoneCall className="w-4 h-4 text-primary" aria-hidden="true" />
                  <span>Follow-Up Desk</span>
                </Link>
              )}
              <Button
                variant="secondary"
                onClick={handleExportCsv}
                loading={exportingCsv}
                disabled={filtered.length === 0}
              >
                <Download className="w-4 h-4 text-on-surface-variant" aria-hidden="true" />
                <span>Export CSV</span>
              </Button>
              <Button onClick={() => setDrawerOpen(true)}>
                <Plus className="w-4 h-4" aria-hidden="true" />
                <span>{isLeadView ? 'Add Lead' : 'Add Client'}</span>
              </Button>
            </div>
          }
        />

        {/* Toolbar */}
        <div className="px-gutter-lg lg:px-gutter-xl py-2 border-b border-outline-variant bg-surface-container-low space-y-2 shrink-0">
          <div className="flex flex-wrap items-center justify-between gap-gutter-sm">
            <div className="relative flex-1 min-w-[220px] max-w-md">
              <Search
                className="w-4 h-4 text-outline absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none"
                aria-hidden="true"
              />
              <Input
                type="search"
                controlSize="sm"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder={
                  isLeadView
                    ? 'Search lead name, mobile no., city, or NGO...'
                    : 'Search NGO, mobile no., reg. no., city, or contact...'
                }
                aria-label={isLeadView ? 'Search leads' : 'Search clients'}
                className="pl-8 pr-gutter-sm text-body-md"
              />
            </div>

            <div className="flex flex-wrap items-center gap-gutter-sm">
              {!isLeadView && (
                <select
                  aria-label="Filter by organization type"
                  value={typeFilter}
                  onChange={(e) => setTypeFilter(e.target.value as 'all' | OrgType)}
                  className="pl-gutter-sm pr-7 py-1.5 rounded border border-outline-variant bg-surface text-on-surface font-label text-label-md focus:border-primary focus:ring-1 focus:ring-primary"
                >
                  <option value="all">Org: All</option>
                  {ORG_TYPES.map((t) => (
                    <option key={t} value={t}>
                      {ORG_TYPE_LABELS[t]}
                    </option>
                  ))}
                </select>
              )}

              {isLeadView && (
                <>
                  <select
                    aria-label="Filter by follow-up status"
                    value={followUpFilter}
                    onChange={(e) => setFollowUpFilter(e.target.value as FollowUpFilter)}
                    className="pl-gutter-sm pr-7 py-1.5 rounded border border-outline-variant bg-surface text-on-surface font-label text-label-md focus:border-primary focus:ring-1 focus:ring-primary"
                  >
                    <option value="all">Follow-up: All</option>
                    <option value="overdue">Overdue</option>
                    <option value="today">Due Today</option>
                    <option value="upcoming">Upcoming</option>
                    <option value="unscheduled">Not Set</option>
                  </select>

                  <select
                    aria-label="Filter by lead stage"
                    value={leadStageFilter}
                    onChange={(e) => setLeadStageFilter(e.target.value as 'all' | LeadStage)}
                    className="pl-gutter-sm pr-7 py-1.5 rounded border border-outline-variant bg-surface text-on-surface font-label text-label-md focus:border-primary focus:ring-1 focus:ring-primary"
                  >
                    <option value="all">Stage: All</option>
                    {LEAD_STAGES.map((st) => (
                      <option key={st} value={st}>
                        {LEAD_STAGE_LABELS[st]}
                      </option>
                    ))}
                  </select>

                  {employees.length > 0 && (
                    <select
                      aria-label="Filter by lead owner"
                      value={leadOwnerFilter}
                      onChange={(e) => setLeadOwnerFilter(e.target.value)}
                      className="pl-gutter-sm pr-7 py-1.5 rounded border border-outline-variant bg-surface text-on-surface font-label text-label-md focus:border-primary focus:ring-1 focus:ring-primary max-w-[165px]"
                    >
                      <option value="all">Caller: All</option>
                      <option value="unassigned">Unassigned</option>
                      {employees.map((emp) => (
                        <option key={emp.id} value={emp.id}>
                          {emp.name}
                        </option>
                      ))}
                    </select>
                  )}
                </>
              )}

              <select
                aria-label="Filter by city"
                value={cityFilter}
                onChange={(e) => setCityFilter(e.target.value)}
                className="pl-gutter-sm pr-7 py-1.5 rounded border border-outline-variant bg-surface text-on-surface font-label text-label-md focus:border-primary focus:ring-1 focus:ring-primary max-w-[165px]"
              >
                <option value="all">City: All</option>
                {INDIA_CITIES.map((city) => (
                  <option key={city} value={city}>
                    {city}
                  </option>
                ))}
              </select>

              {!isLeadView && (
                <select
                  aria-label="Filter by registration month"
                  value={regMonthFilter}
                  onChange={(e) => setRegMonthFilter(e.target.value)}
                  className="pl-gutter-sm pr-7 py-1.5 rounded border border-outline-variant bg-surface text-on-surface font-label text-label-md focus:border-primary focus:ring-1 focus:ring-primary"
                >
                  <option value="all">Reg: All</option>
                  {MONTH_OPTIONS.map((m) => (
                    <option key={m.value} value={m.value}>
                      Reg: {m.short}
                    </option>
                  ))}
                </select>
              )}

              <select
                aria-label="Filter by status"
                value={statusFilter}
                onChange={(e) => setStatusFilter(e.target.value as 'all' | AccountStatus)}
                className="pl-gutter-sm pr-7 py-1.5 rounded border border-outline-variant bg-surface text-on-surface font-label text-label-md focus:border-primary focus:ring-1 focus:ring-primary"
              >
                <option value="all">Status: All</option>
                <option value="ACTIVE">Active</option>
                <option value="INACTIVE">Inactive</option>
              </select>

              <select
                aria-label="Sort directory"
                value={sortBy}
                onChange={(e) => {
                  const next = e.target.value as ClientSortBy;
                  setSortBy(next);
                  setSortDir(getDefaultSortDirection(next));
                }}
                className="pl-gutter-sm pr-7 py-1.5 rounded border border-outline-variant bg-surface text-on-surface font-label text-label-md focus:border-primary focus:ring-1 focus:ring-primary"
              >
                <option value="name">Sort: Name</option>
                {isLeadView ? (
                  <>
                    <option value="mobile">Sort: Mobile / Email</option>
                    <option value="city">Sort: City</option>
                    <option value="followUp">Sort: Follow-Up Date</option>
                    <option value="ngo">Sort: NGO / Type</option>
                  </>
                ) : (
                  <>
                    <option value="orgType">Sort: Type</option>
                    <option value="city">Sort: City</option>
                    <option value="regDate">Sort: Reg. Date</option>
                    <option value="contact">Sort: Contact</option>
                  </>
                )}
                <option value="active">Sort: Tasks</option>
                <option value="activity">Sort: Last Activity</option>
              </select>

              {hasActiveFilters && (
                <button
                  type="button"
                  onClick={clearFilters}
                  className="font-label text-label-md text-primary hover:underline px-1"
                >
                  Clear
                </button>
              )}
            </div>
          </div>

          {/* Bulk Lead Action Bar */}
          {isLeadView && selectedLeadIds.size > 0 && (
            <div className="pt-2 border-t border-outline-variant flex flex-wrap items-center justify-between gap-2">
              <div className="flex flex-wrap items-center gap-2">
                <span className="px-2 py-0.5 rounded bg-primary-container text-on-primary-container font-label text-label-sm tabular-nums">
                  {selectedLeadIds.size} selected
                </span>
                {filtered.length > paginated.length &&
                  selectedLeadIds.size < filtered.length && (
                    <button
                      type="button"
                      onClick={() => setSelectedLeadIds(new Set(filtered.map((c) => c.id)))}
                      className="font-label text-label-sm text-primary hover:underline"
                    >
                      Select all {filtered.length}
                    </button>
                  )}
                <button
                  type="button"
                  onClick={() => setSelectedLeadIds(new Set())}
                  className="font-label text-label-sm text-outline hover:text-on-surface"
                >
                  Clear
                </button>
              </div>

              <div className="flex flex-wrap items-center gap-1.5">
                {employees.length > 0 && (
                  <select
                    aria-label="Bulk assign caller"
                    value={bulkOwner}
                    onChange={(e) => setBulkOwner(e.target.value)}
                    className="px-2 py-1 rounded border border-outline-variant bg-surface font-label text-label-sm text-on-surface"
                  >
                    <option value="__keep__">Caller: Keep</option>
                    <option value="">Unassign Caller</option>
                    {employees.map((emp) => (
                      <option key={emp.id} value={emp.id}>
                        {emp.name}
                      </option>
                    ))}
                  </select>
                )}

                <select
                  aria-label="Bulk set stage"
                  value={bulkStage}
                  onChange={(e) => setBulkStage(e.target.value)}
                  className="px-2 py-1 rounded border border-outline-variant bg-surface font-label text-label-sm text-on-surface"
                >
                  <option value="__keep__">Stage: Keep</option>
                  {LEAD_STAGES.map((st) => (
                    <option key={st} value={st}>
                      {LEAD_STAGE_LABELS[st]}
                    </option>
                  ))}
                </select>

                <select
                  aria-label="Bulk follow-up action"
                  value={bulkFollowUpMode}
                  onChange={(e) =>
                    setBulkFollowUpMode(e.target.value as 'keep' | 'set' | 'clear')
                  }
                  className="px-2 py-1 rounded border border-outline-variant bg-surface font-label text-label-sm text-on-surface"
                >
                  <option value="keep">Follow-Up: Keep</option>
                  <option value="set">Set Date...</option>
                  <option value="clear">Clear Date</option>
                </select>

                {bulkFollowUpMode === 'set' && (
                  <input
                    type="date"
                    aria-label="Bulk follow-up date"
                    value={bulkFollowUpDate}
                    onChange={(e) => setBulkFollowUpDate(e.target.value)}
                    className="px-2 py-1 rounded border border-outline-variant bg-surface font-body text-body-sm text-on-surface tabular-nums"
                  />
                )}

                <Button
                  type="button"
                  size="sm"
                  loading={applyingBulk}
                  onClick={handleBulkApply}
                >
                  Apply
                </Button>
              </div>
            </div>
          )}
        </div>

        {/* Directory Table */}
        <main className="flex-1 min-h-0 min-w-0 overflow-auto bg-surface">
          {filtered.length === 0 ? (
            <div className="p-section text-center space-y-gutter-md max-w-md mx-auto">
              <div className="w-10 h-10 rounded-full bg-surface-container text-on-surface-variant flex items-center justify-center mx-auto">
                {isLeadView ? <Users className="w-5 h-5" /> : <Building2 className="w-5 h-5" />}
              </div>
              <div className="space-y-gutter-xs">
                <p className="font-headline text-headline-sm text-on-surface">
                  {hasActiveFilters
                    ? `No ${isLeadView ? 'leads' : 'records'} match these filters`
                    : isLeadView
                      ? 'No leads yet'
                      : activeTab === 'CLIENT'
                        ? 'No NGO clients yet'
                        : 'No NGO clients or leads yet'}
                </p>
                <p className="font-body text-body-md text-on-surface-variant">
                  {hasActiveFilters
                    ? 'Clear your active search or filters to view all records in this tab.'
                    : isLeadView
                      ? 'Add a new inquiry lead or select one directly when creating a task.'
                      : 'Add your first NGO organization or lead to start managing records.'}
                </p>
              </div>
              {hasActiveFilters ? (
                <Button variant="secondary" onClick={clearFilters}>
                  Clear filters
                </Button>
              ) : (
                <Button onClick={() => setDrawerOpen(true)}>
                  <Plus className="w-4 h-4" />
                  <span>{isLeadView ? 'Add Lead' : 'Add Client'}</span>
                </Button>
              )}
            </div>
          ) : (
            <table className="w-full border-collapse text-left">
              <thead className="bg-surface-container-low border-b border-outline-variant sticky top-0 z-10">
                <tr>
                  {isLeadView && (
                    <th className="pl-gutter-sm pr-1 py-2.5 w-8">
                      <input
                        type="checkbox"
                        aria-label="Select all leads on this page"
                        checked={
                          paginated.length > 0 &&
                          paginated.every((c) => selectedLeadIds.has(c.id))
                        }
                        onChange={(e) => {
                          const next = new Set(selectedLeadIds);
                          if (e.target.checked) {
                            paginated.forEach((c) => next.add(c.id));
                          } else {
                            paginated.forEach((c) => next.delete(c.id));
                          }
                          setSelectedLeadIds(next);
                        }}
                        className="rounded border-outline-variant text-primary focus:ring-primary"
                      />
                    </th>
                  )}
                  <SortableHeader
                    label={isLeadView ? 'Lead / Contact Person' : 'NGO / Organization'}
                    sortKey="name"
                    activeSortBy={sortBy}
                    sortDir={sortDir}
                    onSort={handleColumnSort}
                    className="min-w-[190px]"
                  />
                  {isLeadView ? (
                    <>
                      <SortableHeader
                        label="Mobile / Email"
                        sortKey="mobile"
                        activeSortBy={sortBy}
                        sortDir={sortDir}
                        onSort={handleColumnSort}
                        className="hidden md:table-cell"
                      />
                      <SortableHeader
                        label="City"
                        sortKey="city"
                        activeSortBy={sortBy}
                        sortDir={sortDir}
                        onSort={handleColumnSort}
                        className="hidden lg:table-cell"
                      />
                      <SortableHeader
                        label="Follow-Up"
                        sortKey="followUp"
                        activeSortBy={sortBy}
                        sortDir={sortDir}
                        onSort={handleColumnSort}
                      />
                      <SortableHeader
                        label="NGO / Type"
                        sortKey="ngo"
                        activeSortBy={sortBy}
                        sortDir={sortDir}
                        onSort={handleColumnSort}
                        className="hidden xl:table-cell"
                      />
                    </>
                  ) : (
                    <>
                      <SortableHeader
                        label="Type"
                        sortKey="orgType"
                        activeSortBy={sortBy}
                        sortDir={sortDir}
                        onSort={handleColumnSort}
                      />
                      <SortableHeader
                        label="City"
                        sortKey="city"
                        activeSortBy={sortBy}
                        sortDir={sortDir}
                        onSort={handleColumnSort}
                        className="hidden xl:table-cell"
                      />
                      <SortableHeader
                        label="Reg. Date"
                        sortKey="regDate"
                        activeSortBy={sortBy}
                        sortDir={sortDir}
                        onSort={handleColumnSort}
                        className="hidden lg:table-cell"
                      />
                      <SortableHeader
                        label="Contact"
                        sortKey="contact"
                        activeSortBy={sortBy}
                        sortDir={sortDir}
                        onSort={handleColumnSort}
                        className="hidden md:table-cell"
                      />
                    </>
                  )}
                  <SortableHeader
                    label="Tasks"
                    sortKey="active"
                    activeSortBy={sortBy}
                    sortDir={sortDir}
                    onSort={handleColumnSort}
                  />
                  <SortableHeader
                    label="Last Activity"
                    sortKey="activity"
                    activeSortBy={sortBy}
                    sortDir={sortDir}
                    onSort={handleColumnSort}
                    className="hidden xl:table-cell"
                  />
                  <th className="px-gutter-xs py-2.5 text-right w-28">
                    <span className="sr-only">Actions</span>
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-outline-variant">
                {paginated.map((client) => {
                  const displayName = getClientDisplayTitle(client);
                  const isLeadRow = (client.clientType || 'CLIENT') === 'LEAD';
                  const followUpState = getFollowUpState(client.leadFollowUpDate, todayIst);
                  const waRecipients = getWhatsAppRecipients(client);
                  const hasWhatsApp = waRecipients.length > 0;
                  const rowContacts = extractClientContacts(client);
                  const primaryContact = rowContacts[0];
                  const extraContactsCount = Math.max(0, rowContacts.length - 1);
                  const clientWaMessage = `Hello ${displayName}, reaching out from NGOJankari regarding your NGO inquiry.`;

                  return (
                    <tr
                      key={client.id}
                      tabIndex={0}
                      onClick={() => router.push(`${basePath}/${client.id}`)}
                      onKeyDown={(e) =>
                        handleRowKeyDown(e, () => router.push(`${basePath}/${client.id}`))
                      }
                      className={cn(
                        'hover:bg-surface-container-low focus-visible:outline-none focus-visible:bg-surface-container-low cursor-pointer transition-colors duration-state-change',
                        client.status === 'INACTIVE' && 'opacity-75',
                        isLeadView && selectedLeadIds.has(client.id) && 'bg-primary-container/10'
                      )}
                    >
                      {isLeadView && (
                        <td
                          className="pl-gutter-sm pr-1 py-2.5 w-8"
                          onClick={(e) => e.stopPropagation()}
                        >
                          <input
                            type="checkbox"
                            aria-label={`Select ${displayName}`}
                            checked={selectedLeadIds.has(client.id)}
                            onChange={(e) => {
                              const next = new Set(selectedLeadIds);
                              if (e.target.checked) next.add(client.id);
                              else next.delete(client.id);
                              setSelectedLeadIds(next);
                            }}
                            className="rounded border-outline-variant text-primary focus:ring-primary"
                          />
                        </td>
                      )}
                      {/* Primary Identity Column */}
                      <td className="px-gutter-sm py-2.5 max-w-[270px]">
                        <div className="flex flex-col min-w-0">
                          <div className="flex flex-wrap items-center gap-gutter-xs">
                            <span className="font-label text-label-lg text-on-surface truncate">
                              {displayName}
                            </span>
                            {activeTab === 'all' && (
                              <span
                                className={cn(
                                  'px-1.5 py-0.5 rounded font-label text-label-sm border shrink-0',
                                  isLeadRow
                                    ? 'bg-warning-container text-on-warning-container border-warning/30'
                                    : 'bg-primary-container text-on-primary-container border-primary/20'
                                )}
                              >
                                {CLIENT_TYPE_LABELS[client.clientType || 'CLIENT']}
                              </span>
                            )}
                            {isLeadRow && (client.leadStage || 'NEW') !== 'NEW' && (
                              <span
                                className={cn(
                                  'px-1.5 py-0.5 rounded font-label text-[11px] border shrink-0',
                                  client.leadStage === 'HOT' || client.leadStage === 'QUOTED'
                                    ? 'bg-primary-container text-on-primary-container border-primary/30'
                                    : client.leadStage === 'COLD'
                                      ? 'bg-surface-container text-outline border-outline-variant'
                                      : 'bg-surface-container text-on-surface-variant border-outline-variant'
                                )}
                              >
                                {LEAD_STAGE_LABELS[client.leadStage || 'NEW']}
                              </span>
                            )}
                            {typeof client.openTodosCount === 'number' && client.openTodosCount > 0 && (
                              <span className="px-1.5 py-0.5 rounded bg-warning-container/70 text-on-warning-container font-mono text-[10px] shrink-0">
                                {client.openTodosCount} todo{client.openTodosCount === 1 ? '' : 's'}
                              </span>
                            )}
                            {client.status === 'INACTIVE' && (
                              <span className="px-1.5 py-0.5 rounded bg-surface-container text-on-surface-variant border border-outline-variant font-label text-label-sm shrink-0">
                                Inactive
                              </span>
                            )}
                          </div>

                          <div className="flex flex-wrap items-center gap-1.5 font-body text-body-sm text-outline">
                            {isLeadView ? (
                              <>
                                {client.leadOwnerName && (
                                  <span>Caller: {client.leadOwnerName}</span>
                                )}
                                {client.phone && (
                                  <span className="md:hidden font-mono text-mono-sm text-on-surface-variant">
                                    {client.phone}
                                  </span>
                                )}
                                {client.city && (
                                  <span className="lg:hidden">
                                    {client.phone ? `· ${client.city}` : client.city}
                                  </span>
                                )}
                                {client.name && (
                                  <span className="xl:hidden truncate">{client.name}</span>
                                )}
                              </>
                            ) : (
                              <>
                                {client.registrationNumber && (
                                  <span className="font-mono text-mono-sm text-outline">
                                    {client.registrationNumber}
                                  </span>
                                )}
                                {client.city && (
                                  <span className="xl:hidden">
                                    {client.registrationNumber ? `· ${client.city}` : client.city}
                                  </span>
                                )}
                                {isLeadRow && client.leadFollowUpDate && (
                                  <span
                                    className={cn(
                                      'font-body text-body-sm',
                                      followUpState === 'overdue'
                                        ? 'text-error font-medium'
                                        : 'text-on-warning-container'
                                    )}
                                  >
                                    Follow-up: {formatUtcDate(client.leadFollowUpDate)}
                                  </span>
                                )}
                              </>
                            )}
                          </div>
                        </div>
                      </td>

                      {isLeadView ? (
                        <>
                          {/* Lead Mobile / Email */}
                          <td className="px-gutter-sm py-2.5 whitespace-nowrap hidden md:table-cell max-w-[210px]">
                            <div className="flex flex-col min-w-0">
                              <span className="font-mono text-mono-sm text-on-surface">
                                {client.phone || '—'}
                              </span>
                              {client.email && (
                                <span className="font-body text-body-sm text-outline truncate">
                                  {client.email}
                                </span>
                              )}
                            </div>
                          </td>

                          {/* Lead City */}
                          <td className="px-gutter-sm py-2.5 whitespace-nowrap hidden lg:table-cell">
                            <span className="font-body text-body-md text-on-surface">
                              {client.city || '—'}
                            </span>
                          </td>

                          {/* Lead Follow-Up (inline quick date editor) */}
                          <td
                            className="px-gutter-sm py-2.5 whitespace-nowrap tabular-nums"
                            onClick={(e) => e.stopPropagation()}
                          >
                            {editingFollowUpId === client.id ? (
                              <div className="inline-flex items-center gap-1">
                                <input
                                  type="date"
                                  autoFocus
                                  disabled={savingFollowUpId === client.id}
                                  defaultValue={
                                    client.leadFollowUpDate
                                      ? client.leadFollowUpDate.slice(0, 10)
                                      : todayIst
                                  }
                                  onChange={(e) => {
                                    if (e.target.value) {
                                      handleQuickFollowUpUpdate(client, e.target.value);
                                    }
                                  }}
                                  className="px-1.5 py-0.5 rounded border border-outline-variant bg-surface text-on-surface font-body text-body-sm"
                                />
                                {client.leadFollowUpDate && (
                                  <button
                                    type="button"
                                    disabled={savingFollowUpId === client.id}
                                    onClick={() => handleQuickFollowUpUpdate(client, null)}
                                    className="font-label text-label-sm text-outline hover:text-error px-1"
                                  >
                                    Clear
                                  </button>
                                )}
                                <button
                                  type="button"
                                  onClick={() => setEditingFollowUpId(null)}
                                  className="font-label text-label-sm text-outline hover:text-on-surface px-1"
                                >
                                  Done
                                </button>
                              </div>
                            ) : (
                              <button
                                type="button"
                                onClick={() => setEditingFollowUpId(client.id)}
                                title="Click to set or reschedule follow-up date"
                                className="inline-flex items-center gap-1.5 rounded px-1 py-0.5 -ml-1 hover:bg-surface-container transition-colors"
                              >
                                {client.leadFollowUpDate ? (
                                  <>
                                    <span className="font-body text-body-md text-on-surface">
                                      {formatUtcDate(client.leadFollowUpDate)}
                                    </span>
                                    {followUpState === 'overdue' && (
                                      <span className="px-1.5 py-0.5 rounded bg-error-container text-on-error-container font-label text-label-sm">
                                        Overdue
                                      </span>
                                    )}
                                    {followUpState === 'today' && (
                                      <span className="px-1.5 py-0.5 rounded bg-warning-container text-on-warning-container font-label text-label-sm">
                                        Today
                                      </span>
                                    )}
                                  </>
                                ) : (
                                  <span className="font-body text-body-sm text-outline hover:text-primary">
                                    + Set date
                                  </span>
                                )}
                              </button>
                            )}
                          </td>

                          {/* Lead Optional NGO / Type */}
                          <td className="px-gutter-sm py-2.5 whitespace-nowrap hidden xl:table-cell max-w-[200px]">
                            {client.name || client.orgType ? (
                              <div className="flex items-center gap-1.5 min-w-0">
                                {client.orgType && (
                                  <span className="inline-flex items-center px-gutter-sm py-0.5 rounded bg-surface-container text-on-surface-variant border border-outline-variant font-label text-label-sm shrink-0">
                                    {ORG_TYPE_LABELS[client.orgType]}
                                  </span>
                                )}
                                {client.name && (
                                  <span className="font-body text-body-sm text-on-surface-variant truncate">
                                    {client.name}
                                  </span>
                                )}
                              </div>
                            ) : (
                              <span className="font-body text-body-sm text-outline">—</span>
                            )}
                          </td>
                        </>
                      ) : (
                        <>
                          {/* Org Type */}
                          <td className="px-gutter-sm py-2.5 whitespace-nowrap">
                            {client.orgType ? (
                              <span className="inline-flex items-center px-gutter-sm py-0.5 rounded bg-surface-container text-on-surface-variant border border-outline-variant font-label text-label-sm">
                                {ORG_TYPE_LABELS[client.orgType]}
                              </span>
                            ) : (
                              <span className="font-body text-body-sm text-outline">—</span>
                            )}
                          </td>

                          {/* City */}
                          <td className="px-gutter-sm py-2.5 whitespace-nowrap hidden xl:table-cell">
                            <span className="font-body text-body-md text-on-surface">
                              {client.city || '—'}
                            </span>
                          </td>

                          {/* Reg Date */}
                          <td className="px-gutter-sm py-2.5 whitespace-nowrap tabular-nums hidden lg:table-cell">
                            <span className="font-body text-body-md text-on-surface-variant">
                              {formatUtcDate(client.organizationRegDate)}
                            </span>
                          </td>

                          {/* Contact Person & Phone */}
                          <td className="px-gutter-sm py-2.5 whitespace-nowrap hidden md:table-cell max-w-[220px]">
                            <div className="flex flex-col min-w-0">
                              <div className="flex items-center gap-1 min-w-0">
                                <span className="font-body text-body-md text-on-surface truncate">
                                  {primaryContact?.name || client.contactPerson || client.phone || '—'}
                                </span>
                                {primaryContact?.role && (
                                  <span className="px-1 py-0.2 rounded bg-surface-container text-on-surface-variant font-label text-[10px] shrink-0">
                                    {primaryContact.role}
                                  </span>
                                )}
                                {extraContactsCount > 0 && (
                                  <span className="px-1 py-0.2 rounded bg-primary-container/50 text-on-primary-container font-label text-[10px] shrink-0">
                                    +{extraContactsCount}
                                  </span>
                                )}
                              </div>
                              {(client.phone && client.contactPerson) || client.email ? (
                                <span className="font-body text-body-sm text-outline truncate">
                                  {[
                                    client.contactPerson && client.phone ? client.phone : '',
                                    client.email,
                                  ]
                                    .filter(Boolean)
                                    .join(' · ')}
                                </span>
                              ) : null}
                            </div>
                          </td>
                        </>
                      )}

                      {/* Tasks */}
                      <td className="px-gutter-sm py-2.5 whitespace-nowrap tabular-nums">
                        <div className="flex items-center gap-1.5">
                          <span className="inline-flex items-center justify-center px-2 py-0.5 rounded bg-info-container text-on-info-container font-label text-label-sm">
                            {client.activeTasks} active
                          </span>
                          <span className="hidden sm:inline font-body text-body-sm text-on-surface-variant">
                            · {client.completedTasks} done
                          </span>
                        </div>
                      </td>

                      {/* Last Activity */}
                      <td className="px-gutter-sm py-2.5 whitespace-nowrap tabular-nums hidden xl:table-cell">
                        <span className="font-body text-body-sm text-outline">
                          {formatRelativeTime(client.lastActivityAt)}
                        </span>
                      </td>

                      {/* Actions */}
                      <td
                        className="px-gutter-xs py-2.5 text-right"
                        onClick={(e) => e.stopPropagation()}
                      >
                        <div className="inline-flex items-center justify-end gap-1">
                          {hasWhatsApp && isLeadRow && (
                            <button
                              type="button"
                              onClick={() =>
                                openWhatsAppWithPicker({
                                  clientName: displayName,
                                  contacts: client,
                                  message: clientWaMessage,
                                  title: `WhatsApp · ${displayName}`,
                                })
                              }
                              title={`WhatsApp ${displayName}`}
                              aria-label={`WhatsApp ${displayName}`}
                              className="hidden sm:inline-flex items-center justify-center w-7 h-7 rounded border border-success/40 bg-success-container/30 text-success hover:bg-success hover:text-on-success transition-colors"
                            >
                              <WhatsAppIcon className="w-3.5 h-3.5" />
                            </button>
                          )}

                          {client.status === 'ACTIVE' && (
                            <Link
                              href={`/tasks/new?clientId=${client.id}`}
                              title={`Create task for ${displayName}`}
                              className="hidden sm:inline-flex items-center gap-0.5 px-2 py-0.5 rounded border border-primary/40 bg-primary-container/40 text-primary hover:bg-primary hover:text-on-primary font-label text-label-sm transition-colors whitespace-nowrap"
                            >
                              <Plus className="w-3 h-3" aria-hidden="true" />
                              <span>Task</span>
                            </Link>
                          )}

                          {isLeadRow && isLeadView && (
                            <button
                              type="button"
                              onClick={() => handleConvertToClient(client)}
                              title={`Convert ${displayName} to Client`}
                              className="hidden xl:inline-flex items-center gap-1 px-2 py-0.5 rounded border border-outline-variant bg-surface text-on-surface-variant hover:border-primary hover:text-primary font-label text-label-sm transition-colors whitespace-nowrap"
                            >
                              <UserCheck className="w-3 h-3" aria-hidden="true" />
                              <span>Convert</span>
                            </button>
                          )}

                          <DropdownMenu.Root>
                            <DropdownMenu.Trigger asChild>
                              <button
                                type="button"
                                aria-label={`Actions for ${displayName}`}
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
                                    href={`${basePath}/${client.id}`}
                                    className="block px-gutter-md py-1.5 font-body text-body-md text-on-surface hover:bg-surface-container-low outline-none"
                                  >
                                    {isLeadRow ? 'View Lead' : 'View Client'}
                                  </Link>
                                </DropdownMenu.Item>
                                {client.status === 'ACTIVE' && (
                                  <DropdownMenu.Item asChild>
                                    <Link
                                      href={`/tasks/new?clientId=${client.id}`}
                                      className="block px-gutter-md py-1.5 font-body text-body-md text-on-surface hover:bg-surface-container-low outline-none"
                                    >
                                      Create Task
                                    </Link>
                                  </DropdownMenu.Item>
                                )}
                                {hasWhatsApp && (
                                  <DropdownMenu.Item
                                    onSelect={() =>
                                      openWhatsAppWithPicker({
                                        clientName: displayName,
                                        contacts: client,
                                        message: clientWaMessage,
                                        title: `WhatsApp · ${displayName}`,
                                      })
                                    }
                                    className="flex items-center gap-1.5 px-gutter-md py-1.5 font-body text-body-md text-success hover:bg-surface-container-low cursor-pointer outline-none"
                                  >
                                    <WhatsAppIcon className="w-3.5 h-3.5" />
                                    <span>WhatsApp Chat</span>
                                  </DropdownMenu.Item>
                                )}
                                {isLeadRow && (
                                  <DropdownMenu.Item
                                    onSelect={() => handleConvertToClient(client)}
                                    className="flex items-center gap-1.5 px-gutter-md py-1.5 font-body text-body-md text-primary hover:bg-primary-container/30 cursor-pointer outline-none"
                                  >
                                    <UserCheck className="w-3.5 h-3.5" aria-hidden="true" />
                                    <span>Convert to Client</span>
                                  </DropdownMenu.Item>
                                )}
                                <DropdownMenu.Separator className="my-1 border-t border-outline-variant" />
                                <DropdownMenu.Item
                                  onSelect={() => handleArchiveClient(client)}
                                  className="px-gutter-md py-1.5 font-body text-body-md text-error hover:bg-error-container/40 cursor-pointer outline-none"
                                >
                                  {client.status === 'ACTIVE'
                                    ? isLeadRow
                                      ? 'Archive Lead'
                                      : 'Archive Client'
                                    : isLeadRow
                                      ? 'Restore Lead'
                                      : 'Restore Client'}
                                </DropdownMenu.Item>
                              </DropdownMenu.Content>
                            </DropdownMenu.Portal>
                          </DropdownMenu.Root>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          )}
        </main>
        <PaginationControls
          pagination={{
            page: safePage,
            limit: PAGE_SIZE,
            totalItems: filtered.length,
            totalPages,
          }}
          itemLabel={isLeadView ? 'leads' : activeTab === 'CLIENT' ? 'clients' : 'records'}
          onPageChange={setPage}
        />
      </div>

      {/* Add Client / Lead Slide-Over Drawer */}
      <SlideOverDrawer
        open={drawerOpen}
        onOpenChange={setDrawerOpen}
        title={isLeadView ? 'Add Lead' : 'Add Client'}
        subtitle={
          isLeadView
            ? 'Capture a new prospect or inquiry lead.'
            : 'Register an NGO client or lead record.'
        }
      >
        <ClientCreateForm
          key={defaultDrawerType}
          isAdmin={isAdmin}
          defaultClientType={defaultDrawerType}
          submitLabel={isLeadView ? 'Add Lead' : 'Add Client'}
          onCreated={handleClientCreated}
          onCancel={() => setDrawerOpen(false)}
        />
      </SlideOverDrawer>
    </>
  );
}

function SortableHeader({
  label,
  sortKey,
  activeSortBy,
  sortDir,
  onSort,
  className,
}: {
  label: ClientSortBy extends string ? string : never;
  sortKey: ClientSortBy;
  activeSortBy: ClientSortBy;
  sortDir: SortDirection;
  onSort: (key: ClientSortBy) => void;
  className?: string;
}) {
  return (
    <SortableTableHeader
      label={label}
      sortKey={sortKey}
      activeSortKey={activeSortBy}
      sortDir={sortDir}
      onSort={onSort}
      className={cn('px-gutter-sm py-2.5 font-label text-label-md text-on-surface-variant', className)}
    />
  );
}
