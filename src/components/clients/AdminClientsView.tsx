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
} from 'lucide-react';
import * as DropdownMenu from '@radix-ui/react-dropdown-menu';
import { Button } from '@/components/ui/Button';
import { Input } from '@/components/ui/FormControls';
import { PageHeader } from '@/components/ui/PageHeader';
import { NumericBadge } from '@/components/ui/Badge';
import { SlideOverDrawer } from '@/components/ui/Drawer';
import { useToast } from '@/components/ui/Toast';
import {
  cn,
  formatRelativeTime,
  formatUtcDate,
  handleRowKeyDown,
  triggerCsvDownload,
} from '@/lib/utils';
import { ClientCsvCredential, formatClientsCsv } from '@/lib/utils/client-csv';
import {
  AccountStatus,
  CLIENT_TYPES,
  CLIENT_TYPE_LABELS,
  ClientType,
  MONTH_OPTIONS,
  INDIA_CITIES,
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
  initialClientType = 'all',
  isAdmin = true,
  basePath = '/admin/clients',
}: {
  initialClients: ClientRowDTO[];
  initialRegMonth?: string;
  initialCity?: string;
  initialClientType?: 'all' | ClientType;
  isAdmin?: boolean;
  basePath?: string;
}) {
  const router = useRouter();
  const { showToast } = useToast();

  const [clients, setClients] = useState<ClientRowDTO[]>(initialClients);
  useEffect(() => {
    setClients(initialClients);
  }, [initialClients]);
  const [search, setSearch] = useState('');
  const [clientTypeFilter, setClientTypeFilter] = useState<'all' | ClientType>(initialClientType);
  const [typeFilter, setTypeFilter] = useState<'all' | OrgType>('all');
  const [cityFilter, setCityFilter] = useState<string>(initialCity);
  const [regMonthFilter, setRegMonthFilter] = useState<'all' | string>(initialRegMonth);
  useEffect(() => {
    setClientTypeFilter(initialClientType);
  }, [initialClientType]);
  useEffect(() => {
    setCityFilter(initialCity);
  }, [initialCity]);
  useEffect(() => {
    setRegMonthFilter(initialRegMonth);
  }, [initialRegMonth]);
  const [statusFilter, setStatusFilter] = useState<'all' | AccountStatus>('all');
  const [sortBy, setSortBy] = useState<'name' | 'active' | 'activity' | 'regDate'>('name');

  // Add Client Drawer
  const [drawerOpen, setDrawerOpen] = useState(false);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    const list = clients.filter((c) => {
      if (clientTypeFilter !== 'all' && (c.clientType || 'CLIENT') !== clientTypeFilter) {
        return false;
      }
      if (typeFilter !== 'all' && c.orgType !== typeFilter) return false;
      if (cityFilter !== 'all' && (c.city || '') !== cityFilter) return false;
      if (statusFilter !== 'all' && c.status !== statusFilter) return false;
      if (regMonthFilter !== 'all') {
        if (!c.organizationRegDate) return false;
        const regMonth = new Date(c.organizationRegDate).getUTCMonth() + 1;
        if (String(regMonth) !== regMonthFilter) return false;
      }
      if (q) {
        const hay = `${c.name} ${c.registrationNumber} ${c.city} ${c.contactPerson} ${c.email}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });

    if (sortBy === 'active') {
      return [...list].sort((a, b) => b.activeTasks - a.activeTasks || a.name.localeCompare(b.name));
    }
    if (sortBy === 'activity') {
      return [...list].sort((a, b) => {
        const ta = a.lastActivityAt ? new Date(a.lastActivityAt).getTime() : 0;
        const tb = b.lastActivityAt ? new Date(b.lastActivityAt).getTime() : 0;
        return tb - ta;
      });
    }
    if (sortBy === 'regDate') {
      return [...list].sort((a, b) => {
        const ta = a.organizationRegDate ? new Date(a.organizationRegDate).getTime() : 0;
        const tb = b.organizationRegDate ? new Date(b.organizationRegDate).getTime() : 0;
        return tb - ta || a.name.localeCompare(b.name);
      });
    }
    return [...list].sort((a, b) => a.name.localeCompare(b.name));
  }, [clients, search, clientTypeFilter, typeFilter, cityFilter, regMonthFilter, statusFilter, sortBy]);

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
    router.refresh();
  }

  async function handleConvertToClient(client: ClientRowDTO) {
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
      showToast(`${client.name} converted to Client. Task creation is now enabled.`);
      router.refresh();
    } catch {
      showToast('Network error converting lead.', 'error');
    }
  }

  async function handleArchiveClient(client: ClientRowDTO) {
    const nextStatus: AccountStatus = client.status === 'ACTIVE' ? 'INACTIVE' : 'ACTIVE';
    try {
      const res = await fetch(`/api/clients/${client.id}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ status: nextStatus }),
      });
      if (!res.ok) {
        showToast('Failed to update client status.', 'error');
        return;
      }
      setClients((prev) =>
        prev.map((c) => (c.id === client.id ? { ...c, status: nextStatus } : c))
      );
      showToast(`${client.name} marked ${nextStatus === 'ACTIVE' ? 'Active' : 'Inactive'}.`);
    } catch {
      showToast('Network error.', 'error');
    }
  }

  function handleExportCsv() {
    const csv = formatClientsCsv(filtered);
    triggerCsvDownload(csv, 'ngo-workspace-clients.csv');
    showToast(`Exported ${filtered.length} client record${filtered.length === 1 ? '' : 's'} to CSV.`);
  }

  const hasActiveFilters =
    search.trim() !== '' ||
    clientTypeFilter !== 'all' ||
    typeFilter !== 'all' ||
    cityFilter !== 'all' ||
    regMonthFilter !== 'all' ||
    statusFilter !== 'all';

  function clearFilters() {
    setSearch('');
    setClientTypeFilter('all');
    setTypeFilter('all');
    setCityFilter('all');
    setRegMonthFilter('all');
    setStatusFilter('all');
  }

  return (
    <>
      <div className="flex flex-col lg:shrink-0 lg:h-screen lg:max-h-screen lg:overflow-hidden">
        <PageHeader
        title="Clients"
        badge={<NumericBadge count={filtered.length} />}
        actions={
          <div className="flex items-center gap-gutter-sm">
            <Button variant="secondary" onClick={handleExportCsv} disabled={filtered.length === 0}>
              <Download className="w-4 h-4 text-on-surface-variant" aria-hidden="true" />
              <span>Export CSV</span>
            </Button>
            <Button onClick={() => setDrawerOpen(true)}>
              <Plus className="w-4 h-4" aria-hidden="true" />
              <span>Add Client</span>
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
              placeholder="Search NGO, city, reg. no., or contact..."
              aria-label="Search clients"
              className="pl-8 pr-gutter-sm text-body-md"
            />
          </div>

          <div className="flex flex-wrap items-center gap-gutter-sm">
            <select
              aria-label="Filter by client type"
              value={clientTypeFilter}
              onChange={(e) => setClientTypeFilter(e.target.value as 'all' | ClientType)}
              className="pl-gutter-sm pr-7 py-1.5 rounded border border-outline-variant bg-surface text-on-surface font-label text-label-md focus:border-primary focus:ring-1 focus:ring-primary"
            >
              <option value="all">Type: All</option>
              {CLIENT_TYPES.map((t) => (
                <option key={t} value={t}>
                  {CLIENT_TYPE_LABELS[t]}
                </option>
              ))}
            </select>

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
              aria-label="Sort clients"
              value={sortBy}
              onChange={(e) =>
                setSortBy(e.target.value as 'name' | 'active' | 'activity' | 'regDate')
              }
              className="pl-gutter-sm pr-7 py-1.5 rounded border border-outline-variant bg-surface text-on-surface font-label text-label-md focus:border-primary focus:ring-1 focus:ring-primary"
            >
              <option value="name">Sort: Name (A–Z)</option>
              <option value="regDate">Sort: Reg. Date (Newest)</option>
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
              <Building2 className="w-5 h-5" />
            </div>
            <div className="space-y-gutter-xs">
              <p className="font-headline text-headline-sm text-on-surface">
                {clients.length === 0 ? 'No NGO clients yet' : 'No clients match these filters'}
              </p>
              <p className="font-body text-body-md text-on-surface-variant">
                {clients.length === 0
                  ? 'Add your first NGO organization or lead to start managing records.'
                  : 'Clear your active search or filters to view all records.'}
              </p>
            </div>
            {clients.length === 0 ? (
              <Button onClick={() => setDrawerOpen(true)}>
                <Plus className="w-4 h-4" />
                <span>Add Client</span>
              </Button>
            ) : (
              <Button variant="secondary" onClick={clearFilters}>
                Clear filters
              </Button>
            )}
          </div>
        ) : (
          <table className="w-full border-collapse text-left">
            <thead className="bg-surface-container-low border-b border-outline-variant sticky top-0 z-10">
              <tr>
                <th className="min-w-[190px] px-gutter-sm py-2.5 font-label text-label-md text-on-surface-variant whitespace-nowrap">
                  NGO / Organization
                </th>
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
                <th className="px-gutter-sm py-2.5 font-label text-label-md text-on-surface-variant whitespace-nowrap">
                  Tasks
                </th>
                <th className="px-gutter-sm py-2.5 font-label text-label-md text-on-surface-variant whitespace-nowrap hidden xl:table-cell">
                  Last Activity
                </th>
                <th className="px-gutter-xs py-2.5 text-right w-24">
                  <span className="sr-only">Actions</span>
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-outline-variant">
              {filtered.map((client) => (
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
                  <td className="px-gutter-sm py-2.5 max-w-[260px]">
                    <div className="flex flex-col min-w-0">
                      <div className="flex flex-wrap items-center gap-gutter-xs">
                        <span className="font-label text-label-lg text-on-surface truncate">
                          {client.name}
                        </span>
                        <span
                          className={cn(
                            'px-1.5 py-0.5 rounded font-label text-label-sm border shrink-0',
                            client.clientType === 'LEAD'
                              ? 'bg-warning-container text-on-warning-container border-warning/30'
                              : 'bg-primary-container text-on-primary-container border-primary/20'
                          )}
                        >
                          {CLIENT_TYPE_LABELS[client.clientType || 'CLIENT']}
                        </span>
                        {client.status === 'INACTIVE' && (
                          <span className="px-1.5 py-0.5 rounded bg-surface-container text-on-surface-variant border border-outline-variant font-label text-label-sm shrink-0">
                            Inactive
                          </span>
                        )}
                      </div>
                      <div className="flex flex-wrap items-center gap-1.5 font-body text-body-sm text-outline">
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
                        {client.clientType === 'LEAD' && client.leadFollowUpDate && (
                          <span className="font-body text-body-sm text-on-warning-container">
                            Follow-up: {formatUtcDate(client.leadFollowUpDate)}
                          </span>
                        )}
                      </div>
                    </div>
                  </td>
                  <td className="px-gutter-sm py-2.5 whitespace-nowrap">
                    {client.orgType ? (
                      <span className="inline-flex items-center px-gutter-sm py-0.5 rounded bg-surface-container text-on-surface-variant border border-outline-variant font-label text-label-sm">
                        {ORG_TYPE_LABELS[client.orgType]}
                      </span>
                    ) : (
                      <span className="font-body text-body-sm text-outline">—</span>
                    )}
                  </td>
                  <td className="px-gutter-sm py-2.5 whitespace-nowrap hidden xl:table-cell">
                    <span className="font-body text-body-md text-on-surface">
                      {client.city || '—'}
                    </span>
                  </td>
                  <td className="px-gutter-sm py-2.5 whitespace-nowrap tabular-nums hidden lg:table-cell">
                    <span className="font-body text-body-md text-on-surface-variant">
                      {formatUtcDate(client.organizationRegDate)}
                    </span>
                  </td>
                  <td className="px-gutter-sm py-2.5 whitespace-nowrap hidden md:table-cell max-w-[180px]">
                    <div className="flex flex-col min-w-0">
                      <span className="font-body text-body-md text-on-surface truncate">
                        {client.contactPerson || '—'}
                      </span>
                      {client.email && (
                        <span className="font-body text-body-sm text-outline truncate">
                          {client.email}
                        </span>
                      )}
                    </div>
                  </td>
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
                  <td className="px-gutter-sm py-2.5 whitespace-nowrap tabular-nums hidden xl:table-cell">
                    <span className="font-body text-body-sm text-outline">
                      {formatRelativeTime(client.lastActivityAt)}
                    </span>
                  </td>
                  <td
                    className="px-gutter-xs py-2.5 text-right"
                    onClick={(e) => e.stopPropagation()}
                  >
                    <div className="inline-flex items-center justify-end gap-1">
                      {(client.clientType || 'CLIENT') === 'CLIENT' && client.status === 'ACTIVE' && (
                        <Link
                          href={`/tasks/new?clientId=${client.id}`}
                          title={`Create task for ${client.name}`}
                          className="hidden sm:inline-flex items-center gap-0.5 px-2 py-0.5 rounded border border-primary/40 bg-primary-container/40 text-primary hover:bg-primary hover:text-on-primary font-label text-label-sm transition-colors whitespace-nowrap"
                        >
                          <Plus className="w-3 h-3" aria-hidden="true" />
                          <span>Task</span>
                        </Link>
                      )}
                      <DropdownMenu.Root>
                      <DropdownMenu.Trigger asChild>
                        <button
                          type="button"
                          aria-label={`Actions for ${client.name}`}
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
                              View Client
                            </Link>
                          </DropdownMenu.Item>
                          {(client.clientType || 'CLIENT') === 'CLIENT' ? (
                            <DropdownMenu.Item asChild>
                              <Link
                                href={`/tasks/new?clientId=${client.id}`}
                                className="block px-gutter-md py-1.5 font-body text-body-md text-on-surface hover:bg-surface-container-low outline-none"
                              >
                                Create Task
                              </Link>
                            </DropdownMenu.Item>
                          ) : (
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
                            {client.status === 'ACTIVE' ? 'Archive Client' : 'Restore Client'}
                          </DropdownMenu.Item>
                        </DropdownMenu.Content>
                      </DropdownMenu.Portal>
                    </DropdownMenu.Root>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </main>
      </div>

      {/* Add Client Slide-Over Drawer */}
      <SlideOverDrawer
        open={drawerOpen}
        onOpenChange={setDrawerOpen}
        title="Add Client / Lead"
        subtitle="Register an NGO client or lead record."
      >
        <ClientCreateForm
          isAdmin={isAdmin}
          onCreated={handleClientCreated}
          onCancel={() => setDrawerOpen(false)}
        />
      </SlideOverDrawer>
    </>
  );
}
