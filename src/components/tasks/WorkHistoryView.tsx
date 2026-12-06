'use client';

import React, { useMemo, useState } from 'react';
import Link from 'next/link';
import * as Tabs from '@radix-ui/react-tabs';
import { ExternalLink, Search } from 'lucide-react';
import { SlideOverDrawer } from '@/components/ui/Drawer';
import { PageHeader } from '@/components/ui/PageHeader';
import { Select } from '@/components/ui/FormControls';
import { cn, formatDate, handleRowKeyDown } from '@/lib/utils';

export interface WorkHistoryItemDTO {
  id: string;
  code: string;
  title: string;
  clientName: string;
  serviceName: string;
  contribution: string;
  outcome: 'COMPLETED' | 'RELEASED';
  date: string;
}

export function WorkHistoryView({
  items,
  totalWorkedCount,
}: {
  items: WorkHistoryItemDTO[];
  totalWorkedCount: number;
}) {
  const [period, setPeriod] = useState<'30d' | '90d' | 'all'>('90d');
  const [tab, setTab] = useState<'all' | 'completed' | 'handover'>('all');
  const [search, setSearch] = useState('');
  const [selected, setSelected] = useState<WorkHistoryItemDTO | null>(null);

  const periodFiltered = useMemo(() => {
    if (period === 'all') return items;
    const days = period === '30d' ? 30 : 90;
    const cutoff = Date.now() - days * 86400_000;
    return items.filter((i) => new Date(i.date).getTime() >= cutoff);
  }, [items, period]);

  const completedCount = useMemo(
    () => periodFiltered.filter((i) => i.outcome === 'COMPLETED').length,
    [periodFiltered]
  );
  const handoverCount = useMemo(
    () => periodFiltered.filter((i) => i.outcome === 'RELEASED').length,
    [periodFiltered]
  );

  const visible = useMemo(() => {
    const q = search.trim().toLowerCase();
    return periodFiltered.filter((i) => {
      if (tab === 'completed' && i.outcome !== 'COMPLETED') return false;
      if (tab === 'handover' && i.outcome !== 'RELEASED') return false;
      if (q && !`${i.code} ${i.title} ${i.clientName} ${i.serviceName}`.toLowerCase().includes(q)) {
        return false;
      }
      return true;
    });
  }, [periodFiltered, tab, search]);

  return (
    <>
      <PageHeader
        title="My Work History"
        subtitle="Completed tasks, released handovers, and activity log."
        actions={
          <Select
            controlSize="sm"
            className="w-auto py-1.5"
            aria-label="Filter history by date range"
            value={period}
            onChange={(e) => setPeriod(e.target.value as '30d' | '90d' | 'all')}
          >
            <option value="30d">Last 30 Days</option>
            <option value="90d">Last 90 Days</option>
            <option value="all">All Time</option>
          </Select>
        }
      />

      <main className="flex-1 p-gutter-lg lg:p-gutter-xl space-y-gutter-lg overflow-y-auto">
        <section className="grid grid-cols-1 sm:grid-cols-3 gap-gutter-md">
          <div className="rounded-lg border border-outline-variant bg-surface p-gutter-md">
            <span className="font-label text-label-md text-on-surface-variant">
              Completed by Me
            </span>
            <p className="mt-gutter-xs font-headline text-headline-lg text-success tabular-nums">
              {completedCount}
            </p>
          </div>
          <div className="rounded-lg border border-outline-variant bg-surface p-gutter-md">
            <span className="font-label text-label-md text-on-surface-variant">
              Handovers Contributed
            </span>
            <p className="mt-gutter-xs font-headline text-headline-lg text-warning tabular-nums">
              {handoverCount}
            </p>
          </div>
          <div className="rounded-lg border border-outline-variant bg-surface p-gutter-md">
            <span className="font-label text-label-md text-on-surface-variant">
              Total Tasks Worked On
            </span>
            <p className="mt-gutter-xs font-headline text-headline-lg text-on-surface tabular-nums">
              {totalWorkedCount}
            </p>
          </div>
        </section>

        <Tabs.Root
          value={tab}
          onValueChange={(v) => setTab(v as typeof tab)}
          className="rounded-lg border border-outline-variant bg-surface overflow-hidden"
        >
          <Tabs.List className="px-gutter-lg border-b border-outline-variant bg-surface-container-low flex items-center gap-gutter-lg overflow-x-auto">
            <Tabs.Trigger
              value="all"
              className="py-gutter-md border-b-2 border-transparent data-[state=active]:border-primary data-[state=active]:text-primary text-on-surface-variant hover:text-on-surface font-label text-label-lg whitespace-nowrap"
            >
              All History
            </Tabs.Trigger>
            <Tabs.Trigger
              value="completed"
              className="py-gutter-md border-b-2 border-transparent data-[state=active]:border-primary data-[state=active]:text-primary text-on-surface-variant hover:text-on-surface font-label text-label-lg whitespace-nowrap"
            >
              Completed Tasks
            </Tabs.Trigger>
            <Tabs.Trigger
              value="handover"
              className="py-gutter-md border-b-2 border-transparent data-[state=active]:border-primary data-[state=active]:text-primary text-on-surface-variant hover:text-on-surface font-label text-label-lg whitespace-nowrap"
            >
              Released &amp; Handovers
            </Tabs.Trigger>
          </Tabs.List>

          <div className="px-gutter-lg py-gutter-sm border-b border-outline-variant">
            <div className="relative w-full sm:w-80">
              <Search className="w-4 h-4 text-outline absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="search"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search NGO, task ID, or service..."
                className="w-full pl-8 pr-gutter-sm py-1 rounded border border-outline-variant bg-surface text-on-surface font-body text-body-md"
              />
            </div>
          </div>

          <div className="overflow-x-auto">
            {visible.length === 0 ? (
              <div className="p-gutter-xl text-center font-body text-body-md text-on-surface-variant">
                No history records match your current filter.
              </div>
            ) : (
              <table className="w-full border-collapse text-left">
                <thead className="bg-surface-container-low border-b border-outline-variant">
                  <tr>
                    <th className="px-gutter-md py-gutter-sm font-label text-label-md text-on-surface-variant">
                      NGO / Client
                    </th>
                    <th className="px-gutter-md py-gutter-sm font-label text-label-md text-on-surface-variant">
                      Service Type
                    </th>
                    <th className="px-gutter-md py-gutter-sm font-label text-label-md text-on-surface-variant hidden md:table-cell">
                      My Contribution
                    </th>
                    <th className="px-gutter-md py-gutter-sm font-label text-label-md text-on-surface-variant">
                      Outcome
                    </th>
                    <th className="px-gutter-md py-gutter-sm font-label text-label-md text-on-surface-variant hidden sm:table-cell">
                      Date
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-outline-variant">
                  {visible.map((row) => (
                    <tr
                      key={`${row.id}-${row.outcome}-${row.date}`}
                      tabIndex={0}
                      onClick={() => setSelected(row)}
                      onKeyDown={(e) => handleRowKeyDown(e, () => setSelected(row))}
                      className="hover:bg-surface-container-low cursor-pointer"
                    >
                      <td className="px-gutter-md py-gutter-sm">
                        <div className="flex flex-col">
                          <span className="font-label text-label-lg text-on-surface">
                            {row.clientName}
                          </span>
                          <span className="font-mono text-mono-sm text-outline">
                            {row.code} · {row.title}
                          </span>
                        </div>
                      </td>
                      <td className="px-gutter-md py-gutter-sm font-body text-body-md text-on-surface">
                        {row.serviceName}
                      </td>
                      <td className="px-gutter-md py-gutter-sm hidden md:table-cell font-body text-body-md text-on-surface-variant max-w-md truncate">
                        {row.contribution}
                      </td>
                      <td className="px-gutter-md py-gutter-sm whitespace-nowrap">
                        <span
                          className={cn(
                            'inline-flex items-center gap-gutter-xs px-gutter-sm py-0.5 rounded-full font-label text-label-md',
                            row.outcome === 'COMPLETED'
                              ? 'bg-success-container text-on-success-container'
                              : 'bg-warning-container text-on-warning-container'
                          )}
                        >
                          <span
                            className={cn(
                              'w-1.5 h-1.5 rounded-full',
                              row.outcome === 'COMPLETED' ? 'bg-success' : 'bg-warning'
                            )}
                          />
                          {row.outcome === 'COMPLETED' ? 'Completed' : 'Released'}
                        </span>
                      </td>
                      <td className="px-gutter-md py-gutter-sm whitespace-nowrap tabular-nums hidden sm:table-cell font-body text-body-md text-on-surface-variant">
                        {formatDate(row.date)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </div>
        </Tabs.Root>
      </main>

      <SlideOverDrawer
        open={Boolean(selected)}
        onOpenChange={(o) => !o && setSelected(null)}
        title={selected ? `${selected.code} · ${selected.title}` : ''}
        subtitle={selected ? `${selected.clientName} · ${selected.serviceName}` : undefined}
        headerActions={
          selected && (
            <Link
              href={`/tasks/${selected.id}`}
              className="inline-flex items-center gap-1 px-gutter-sm py-1 rounded border border-outline-variant text-on-surface hover:bg-surface-container-low font-label text-label-md"
            >
              <span>Open</span>
              <ExternalLink className="w-3.5 h-3.5" />
            </Link>
          )
        }
      >
        {selected && (
          <div className="space-y-gutter-md">
            <div className="p-gutter-md rounded border border-outline-variant bg-surface-container-low space-y-1">
              <span className="font-label text-label-sm text-outline uppercase">Outcome</span>
              <p className="font-label text-label-lg text-on-surface">
                {selected.outcome === 'COMPLETED' ? 'Completed' : 'Released with Handover'} ·{' '}
                {formatDate(selected.date)}
              </p>
            </div>
            <div className="space-y-1">
              <span className="font-label text-label-sm text-outline uppercase">
                Recorded Contribution
              </span>
              <p className="font-body text-body-md text-on-surface-variant">
                {selected.contribution}
              </p>
            </div>
          </div>
        )}
      </SlideOverDrawer>
    </>
  );
}
