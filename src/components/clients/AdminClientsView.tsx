'use client';

import React, { useMemo, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import {
  Building2,
  MoreHorizontal,
  Plus,
  Search,
} from 'lucide-react';
import * as DropdownMenu from '@radix-ui/react-dropdown-menu';
import { Button } from '@/components/ui/Button';
import { Input } from '@/components/ui/FormControls';
import { PageHeader } from '@/components/ui/PageHeader';
import { NumericBadge } from '@/components/ui/Badge';
import { SlideOverDrawer } from '@/components/ui/Drawer';
import { useToast } from '@/components/ui/Toast';
import { formatRelativeTime } from '@/lib/utils';
import { AccountStatus, ORG_TYPES, ORG_TYPE_LABELS, OrgType } from '@/models/constants';
import { ClientCreateForm, CreatedClientDTO } from './ClientCreateForm';

export interface ClientRowDTO {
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
  activeTasks: number;
  completedTasks: number;
  lastActivityAt: string | null;
}

export function AdminClientsView({ initialClients }: { initialClients: ClientRowDTO[] }) {
  const router = useRouter();
  const { showToast } = useToast();

  const [clients, setClients] = useState<ClientRowDTO[]>(initialClients);
  const [search, setSearch] = useState('');
  const [typeFilter, setTypeFilter] = useState<'all' | OrgType>('all');
  const [statusFilter, setStatusFilter] = useState<'all' | AccountStatus>('all');
  const [sortBy, setSortBy] = useState<'name' | 'active' | 'activity'>('name');

  // Add Client Drawer
  const [drawerOpen, setDrawerOpen] = useState(false);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    const list = clients.filter((c) => {
      if (typeFilter !== 'all' && c.orgType !== typeFilter) return false;
      if (statusFilter !== 'all' && c.status !== statusFilter) return false;
      if (q) {
        const hay = `${c.name} ${c.registrationNumber} ${c.contactPerson} ${c.email}`.toLowerCase();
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
    return [...list].sort((a, b) => a.name.localeCompare(b.name));
  }, [clients, search, typeFilter, statusFilter, sortBy]);

  function handleClientCreated(client: CreatedClientDTO) {
    const created: ClientRowDTO = {
      ...client,
      activeTasks: 0,
      completedTasks: 0,
      lastActivityAt: new Date().toISOString(),
    };
    setClients((prev) => [created, ...prev]);
    setDrawerOpen(false);
    router.refresh();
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

  function clearFilters() {
    setSearch('');
    setTypeFilter('all');
    setStatusFilter('all');
  }

  return (
    <>
      <PageHeader
        title="Clients"
        badge={<NumericBadge count={clients.length} />}
        actions={
          <Button onClick={() => setDrawerOpen(true)}>
            <Plus className="w-4 h-4" aria-hidden="true" />
            <span>Add Client</span>
          </Button>
        }
      />

      {/* Toolbar */}
      <div className="px-gutter-lg lg:px-gutter-xl py-gutter-sm border-b border-outline-variant bg-surface-container-low flex flex-wrap items-center justify-between gap-gutter-sm">
        <div className="relative w-full sm:w-80">
          <Search
            className="w-4 h-4 text-outline absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none"
            aria-hidden="true"
          />
          <Input
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search NGO name, reg. no., or contact..."
            aria-label="Search clients"
            className="pl-8 pr-gutter-sm"
          />
        </div>

        <div className="flex flex-wrap items-center gap-gutter-sm">
          <select
            aria-label="Filter by organization type"
            value={typeFilter}
            onChange={(e) => setTypeFilter(e.target.value as 'all' | OrgType)}
            className="px-gutter-sm py-1.5 rounded border border-outline-variant bg-surface text-on-surface font-label text-label-md focus:border-primary focus:ring-1 focus:ring-primary"
          >
            <option value="all">All Types</option>
            {ORG_TYPES.map((t) => (
              <option key={t} value={t}>
                {ORG_TYPE_LABELS[t]}
              </option>
            ))}
          </select>

          <select
            aria-label="Filter by status"
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value as 'all' | AccountStatus)}
            className="px-gutter-sm py-1.5 rounded border border-outline-variant bg-surface text-on-surface font-label text-label-md focus:border-primary focus:ring-1 focus:ring-primary"
          >
            <option value="all">All Status</option>
            <option value="ACTIVE">Active</option>
            <option value="INACTIVE">Inactive</option>
          </select>

          <select
            aria-label="Sort clients"
            value={sortBy}
            onChange={(e) => setSortBy(e.target.value as 'name' | 'active' | 'activity')}
            className="px-gutter-sm py-1.5 rounded border border-outline-variant bg-surface text-on-surface font-label text-label-md focus:border-primary focus:ring-1 focus:ring-primary"
          >
            <option value="name">Sort: Name (A–Z)</option>
            <option value="active">Sort: Pending Tasks</option>
            <option value="activity">Sort: Last Activity</option>
          </select>
        </div>
      </div>

      {/* Directory Table */}
      <main className="flex-1 bg-surface overflow-x-auto">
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
                  ? 'Add your first NGO organization to start coordinating deliverables.'
                  : 'Clear your active search or filters to view all clients.'}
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
                <th className="min-w-[260px] px-gutter-md py-2.5 font-label text-label-md text-on-surface-variant whitespace-nowrap">
                  NGO / Organization Name
                </th>
                <th className="px-gutter-md py-2.5 font-label text-label-md text-on-surface-variant whitespace-nowrap">
                  Organization Type
                </th>
                <th className="px-gutter-md py-2.5 font-label text-label-md text-on-surface-variant whitespace-nowrap hidden md:table-cell">
                  Contact Person
                </th>
                <th className="px-gutter-md py-2.5 font-label text-label-md text-on-surface-variant whitespace-nowrap text-right">
                  Active Tasks
                </th>
                <th className="px-gutter-md py-2.5 font-label text-label-md text-on-surface-variant whitespace-nowrap text-right hidden sm:table-cell">
                  Completed Tasks
                </th>
                <th className="px-gutter-md py-2.5 font-label text-label-md text-on-surface-variant whitespace-nowrap hidden xl:table-cell">
                  Last Activity
                </th>
                <th className="px-gutter-sm py-gutter-sm text-right w-10">
                  <span className="sr-only">Actions</span>
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-outline-variant">
              {filtered.map((client) => (
                <tr
                  key={client.id}
                  onClick={() => router.push(`/admin/clients/${client.id}`)}
                  className="hover:bg-surface-container-low cursor-pointer transition-colors duration-state-change"
                >
                  <td className="px-gutter-md py-2.5">
                    <div className="flex flex-col">
                      <div className="flex items-center gap-gutter-xs">
                        <span className="font-label text-label-lg text-on-surface">
                          {client.name}
                        </span>
                        {client.status === 'INACTIVE' && (
                          <span className="px-1.5 py-0.5 rounded bg-surface-container text-outline border border-outline-variant font-label text-label-sm">
                            Inactive
                          </span>
                        )}
                      </div>
                      {client.registrationNumber && (
                        <span className="font-mono text-mono-sm text-outline">
                          {client.registrationNumber}
                        </span>
                      )}
                    </div>
                  </td>
                  <td className="px-gutter-md py-2.5 whitespace-nowrap">
                    <span className="inline-flex items-center px-gutter-sm py-0.5 rounded bg-surface-container text-on-surface-variant border border-outline-variant font-label text-label-sm">
                      {ORG_TYPE_LABELS[client.orgType]}
                    </span>
                  </td>
                  <td className="px-gutter-md py-2.5 whitespace-nowrap hidden md:table-cell">
                    <div className="flex flex-col">
                      <span className="font-body text-body-md text-on-surface">
                        {client.contactPerson || '—'}
                      </span>
                      {client.email && (
                        <span className="font-body text-body-sm text-outline">{client.email}</span>
                      )}
                    </div>
                  </td>
                  <td className="px-gutter-md py-2.5 whitespace-nowrap text-right tabular-nums">
                    <span className="inline-flex items-center justify-center px-2 py-0.5 rounded bg-info-container text-on-info-container font-label text-label-md">
                      {client.activeTasks}
                    </span>
                  </td>
                  <td className="px-gutter-md py-2.5 whitespace-nowrap text-right tabular-nums hidden sm:table-cell">
                    <span className="font-body text-body-md text-primary">
                      {client.completedTasks}
                    </span>
                  </td>
                  <td className="px-gutter-md py-2.5 whitespace-nowrap tabular-nums hidden xl:table-cell">
                    <span className="font-body text-body-sm text-outline">
                      {formatRelativeTime(client.lastActivityAt)}
                    </span>
                  </td>
                  <td
                    className="px-gutter-sm py-gutter-sm text-right"
                    onClick={(e) => e.stopPropagation()}
                  >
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
                          className="z-50 w-44 rounded-md bg-surface border border-outline-variant shadow-overlay py-1"
                        >
                          <DropdownMenu.Item asChild>
                            <Link
                              href={`/admin/clients/${client.id}`}
                              className="block px-gutter-md py-1.5 font-body text-body-md text-on-surface hover:bg-surface-container-low outline-none"
                            >
                              View Client
                            </Link>
                          </DropdownMenu.Item>
                          <DropdownMenu.Item asChild>
                            <Link
                              href={`/tasks/new?clientId=${client.id}`}
                              className="block px-gutter-md py-1.5 font-body text-body-md text-on-surface hover:bg-surface-container-low outline-none"
                            >
                              Create Task
                            </Link>
                          </DropdownMenu.Item>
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
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </main>

      {/* Add Client Slide-Over Drawer */}
      <SlideOverDrawer
        open={drawerOpen}
        onOpenChange={setDrawerOpen}
        title="Add Client"
        subtitle="Register an NGO organization and generate its upload portal link."
      >
        <ClientCreateForm
          onCreated={handleClientCreated}
          onCancel={() => setDrawerOpen(false)}
        />
      </SlideOverDrawer>
    </>
  );
}
