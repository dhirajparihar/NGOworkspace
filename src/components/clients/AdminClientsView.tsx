'use client';

import React, { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import {
  Building2,
  Download,
  MoreHorizontal,
  Plus,
  Search,
  UserCheck,
  Users,
} from 'lucide-react';
import * as DropdownMenu from '@radix-ui/react-dropdown-menu';
import { Button } from '@/components/ui/Button';
import { Input } from '@/components/ui/FormControls';
import { PageHeader } from '@/components/ui/PageHeader';
import { SlideOverDrawer } from '@/components/ui/Drawer';
import { useToast } from '@/components/ui/Toast';
import { WhatsAppIcon } from '@/components/ui/WhatsAppIcon';
import {
  ClientSortBy,
  ClientTabScope,
  FollowUpFilter,
  filterAndSortClients,
  getClientDirectoryCounts,
  getClientDisplayTitle,
  getFollowUpState,
  getTodayIstDayString,
} from '@/lib/clients/client-directory-helpers';
import {
  cn,
  formatRelativeTime,
  formatUtcDate,
  handleRowKeyDown,
  normalizeWhatsAppPhone,
  triggerCsvDownload,
} from '@/lib/utils';
import { ClientCsvCredential, formatClientsCsv } from '@/lib/utils/client-csv';
import {
  AccountStatus,
  CLIENT_TYPE_LABELS,
  ClientType,
  INDIA_CITIES,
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
  contactPerson: string;
  phone: string;
  email: string;
  city: string;
  credentials?: ClientCsvCredential[];
  notes: string;
  status: AccountStatus;
  activeTasks: number;
  completedTasks: number;
  lastActivityAt: string | null;
}

export function AdminClientsView({
  initialClients,
  initialRegMonth = 'all',
  initialCity = 'all',
  initialClientType = 'CLIENT',
  isAdmin = true,
  basePath = '/admin/clients',
}: {
  initialClients: ClientRowDTO[];
  initialRegMonth?: string;
  initialCity?: string;
  initialClientType?: ClientTabScope;
  isAdmin?: boolean;
  basePath?: string;
}) {
  const router = useRouter();
  const { showToast } = useToast();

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
  const [statusFilter, setStatusFilter] = useState<'all' | AccountStatus>('all');
  const [sortBy, setSortBy] = useState<ClientSortBy>(
    initialClientType === 'LEAD' ? 'followUp' : 'name'
  );

  useEffect(() => {
    setCityFilter(initialCity);
  }, [initialCity]);
  useEffect(() => {
    setRegMonthFilter(initialRegMonth);
  }, [initialRegMonth]);

  // Add Client / Lead Drawer
  const [drawerOpen, setDrawerOpen] = useState(false);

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
          status: statusFilter,
          sortBy,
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
      statusFilter,
      sortBy,
      todayIst,
    ]
  );

  function handleTabChange(nextTab: ClientTabScope) {
    setActiveTab(nextTab);

    if (nextTab === 'LEAD') {
      setTypeFilter('all');
      setRegMonthFilter('all');
      if (sortBy === 'regDate') setSortBy('followUp');
    } else {
      setFollowUpFilter('all');
      if (sortBy === 'followUp') setSortBy('name');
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
      contactPerson: client.contactPerson,
      phone: client.phone,
      email: client.email,
      city: client.city || '',
      credentials: client.credentials || [],
      notes: client.notes,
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
    router.refresh();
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
      router.refresh();
    } catch {
      showToast('Network error converting lead.', 'error');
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

  function handleExportCsv() {
    const csv = formatClientsCsv(filtered);
    const filename =
      activeTab === 'LEAD' ? 'ngo-workspace-leads.csv' : 'ngo-workspace-clients.csv';
    triggerCsvDownload(csv, filename);
    showToast(
      `Exported ${filtered.length} ${activeTab === 'LEAD' ? 'lead' : 'client'} record${
        filtered.length === 1 ? '' : 's'
      } to CSV.`
    );
  }

  const hasActiveFilters =
    search.trim() !== '' ||
    typeFilter !== 'all' ||
    cityFilter !== 'all' ||
    regMonthFilter !== 'all' ||
    followUpFilter !== 'all' ||
    statusFilter !== 'all';

  function clearFilters() {
    setSearch('');
    setTypeFilter('all');
    setCityFilter('all');
    setRegMonthFilter('all');
    setFollowUpFilter('all');
    setStatusFilter('all');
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
              <Button variant="secondary" onClick={handleExportCsv} disabled={filtered.length === 0}>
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
                onChange={(e) => setSortBy(e.target.value as ClientSortBy)}
                className="pl-gutter-sm pr-7 py-1.5 rounded border border-outline-variant bg-surface text-on-surface font-label text-label-md focus:border-primary focus:ring-1 focus:ring-primary"
              >
                <option value="name">Sort: Name (A–Z)</option>
                {isLeadView ? (
                  <option value="followUp">Sort: Follow-Up Date</option>
                ) : (
                  <option value="regDate">Sort: Reg. Date (Newest)</option>
                )}
                <option value="active">Sort: Pending Tasks</option>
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
                  <th className="min-w-[190px] px-gutter-sm py-2.5 font-label text-label-md text-on-surface-variant whitespace-nowrap">
                    {isLeadView ? 'Lead / Contact Person' : 'NGO / Organization'}
                  </th>
                  {isLeadView ? (
                    <>
                      <th className="px-gutter-sm py-2.5 font-label text-label-md text-on-surface-variant whitespace-nowrap hidden md:table-cell">
                        Mobile / Email
                      </th>
                      <th className="px-gutter-sm py-2.5 font-label text-label-md text-on-surface-variant whitespace-nowrap hidden lg:table-cell">
                        City
                      </th>
                      <th className="px-gutter-sm py-2.5 font-label text-label-md text-on-surface-variant whitespace-nowrap">
                        Follow-Up
                      </th>
                      <th className="px-gutter-sm py-2.5 font-label text-label-md text-on-surface-variant whitespace-nowrap hidden xl:table-cell">
                        NGO / Type
                      </th>
                    </>
                  ) : (
                    <>
                      <th className="px-gutter-sm py-2.5 font-label text-label-md text-on-surface-variant whitespace-nowrap">
                        Type
                      </th>
                      <th className="px-gutter-sm py-2.5 font-label text-label-md text-on-surface-variant whitespace-nowrap hidden xl:table-cell">
                        City
                      </th>
                      <th className="px-gutter-sm py-2.5 font-label text-label-md text-on-surface-variant whitespace-nowrap hidden lg:table-cell">
                        Reg. Date
                      </th>
                      <th className="px-gutter-sm py-2.5 font-label text-label-md text-on-surface-variant whitespace-nowrap hidden md:table-cell">
                        Contact
                      </th>
                    </>
                  )}
                  <th className="px-gutter-sm py-2.5 font-label text-label-md text-on-surface-variant whitespace-nowrap">
                    Tasks
                  </th>
                  <th className="px-gutter-sm py-2.5 font-label text-label-md text-on-surface-variant whitespace-nowrap hidden xl:table-cell">
                    Last Activity
                  </th>
                  <th className="px-gutter-xs py-2.5 text-right w-28">
                    <span className="sr-only">Actions</span>
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-outline-variant">
                {filtered.map((client) => {
                  const displayName = getClientDisplayTitle(client);
                  const isLeadRow = (client.clientType || 'CLIENT') === 'LEAD';
                  const followUpState = getFollowUpState(client.leadFollowUpDate, todayIst);
                  const waPhone = normalizeWhatsAppPhone(client.phone);
                  const waHref = waPhone
                    ? `https://wa.me/${waPhone}?text=${encodeURIComponent(
                        `Hello ${displayName}, reaching out from NGOJankari regarding your NGO inquiry.`
                      )}`
                    : null;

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
                        client.status === 'INACTIVE' && 'opacity-75'
                      )}
                    >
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
                            {client.status === 'INACTIVE' && (
                              <span className="px-1.5 py-0.5 rounded bg-surface-container text-on-surface-variant border border-outline-variant font-label text-label-sm shrink-0">
                                Inactive
                              </span>
                            )}
                          </div>

                          <div className="flex flex-wrap items-center gap-1.5 font-body text-body-sm text-outline">
                            {isLeadView ? (
                              <>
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

                          {/* Lead Follow-Up */}
                          <td className="px-gutter-sm py-2.5 whitespace-nowrap tabular-nums">
                            {client.leadFollowUpDate ? (
                              <div className="inline-flex items-center gap-1.5">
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
                              </div>
                            ) : (
                              <span className="font-body text-body-sm text-outline">Not set</span>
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
                          <td className="px-gutter-sm py-2.5 whitespace-nowrap hidden md:table-cell max-w-[200px]">
                            <div className="flex flex-col min-w-0">
                              <span className="font-body text-body-md text-on-surface truncate">
                                {client.contactPerson || client.phone || '—'}
                              </span>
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
                          {waHref && isLeadRow && (
                            <a
                              href={waHref}
                              target="_blank"
                              rel="noopener noreferrer"
                              title={`WhatsApp ${displayName}`}
                              aria-label={`WhatsApp ${displayName}`}
                              className="hidden sm:inline-flex items-center justify-center w-7 h-7 rounded border border-success/40 bg-success-container/30 text-success hover:bg-success hover:text-on-success transition-colors"
                            >
                              <WhatsAppIcon className="w-3.5 h-3.5" />
                            </a>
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
                                {waHref && (
                                  <DropdownMenu.Item asChild>
                                    <a
                                      href={waHref}
                                      target="_blank"
                                      rel="noopener noreferrer"
                                      className="flex items-center gap-1.5 px-gutter-md py-1.5 font-body text-body-md text-success hover:bg-surface-container-low outline-none"
                                    >
                                      <WhatsAppIcon className="w-3.5 h-3.5" />
                                      <span>WhatsApp Chat</span>
                                    </a>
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
