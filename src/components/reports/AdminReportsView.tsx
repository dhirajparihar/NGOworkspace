'use client';

import React, { useState } from 'react';
import { useRouter } from 'next/navigation';
import { AppLink as Link } from '@/components/ui/AppLink';
import { PageHeader } from '@/components/ui/PageHeader';
import { Select } from '@/components/ui/FormControls';
import { cn, formatInr } from '@/lib/utils';
import type { BillingAnalyticsDTO } from '@/lib/services/reports-billing-service';

export interface ReportsDataDTO {
  period: string;
  serviceId: string;
  services: Array<{ id: string; name: string }>;
  kpis: {
    completedCount: number;
    onTimeRate: number;
    onTimeCount: number;
    avgTurnaroundDays: number;
    pendingCount: number;
    overdueCount: number;
  };
  weeklyTrend: Array<{
    label: string;
    created: number;
    completed: number;
  }>;
  pendingBreakdown: Array<{
    label: string;
    count: number;
    tone: string;
    dotTone: string;
    href: string;
  }>;
  serviceWorkload: Array<{
    name: string;
    total: number;
    sharePct: number;
    avgTurnaroundDays: number;
  }>;
  employeeContributions: Array<{
    id: string;
    name: string;
    role: string;
    workedOn: number;
    completed: number;
    handovers: number;
    active: number;
    onTimeRate: number;
  }>;
  billing: BillingAnalyticsDTO;
}

export function AdminReportsView({ data }: { data: ReportsDataDTO }) {
  const router = useRouter();
  const [viewMode, setViewMode] = useState<'all' | 'billing' | 'operations'>('all');

  function updateFilters(nextPeriod: string, nextService: string) {
    const params = new URLSearchParams();
    params.set('period', nextPeriod);
    if (nextService !== 'all') params.set('service', nextService);
    router.push(`/admin/reports?${params.toString()}`);
  }

  const maxBar = Math.max(
    1,
    ...data.weeklyTrend.flatMap((w) => [w.created, w.completed])
  );
  const maxMoneyBar = Math.max(
    1,
    ...data.billing.monthlyTrend.flatMap((m) => [m.billed, m.collected])
  );

  const showBilling = viewMode === 'all' || viewMode === 'billing';
  const showOperations = viewMode === 'all' || viewMode === 'operations';

  return (
    <>
      <PageHeader
        title="Reports & Analytics"
        subtitle="Revenue collections, quotation pipeline, service workload, and team performance."
        actions={
          <>
            <Select
              controlSize="sm"
              className="w-auto py-1.5"
              aria-label="Report date range"
              value={data.period}
              onChange={(e) => updateFilters(e.target.value, data.serviceId)}
            >
              <option value="30d">Last 30 Days</option>
              <option value="90d">Last 90 Days</option>
              <option value="qtd">Quarter to Date</option>
              <option value="ytd">Year to Date</option>
            </Select>

            <Select
              controlSize="sm"
              className="w-auto py-1.5"
              aria-label="Filter by service type"
              value={data.serviceId}
              onChange={(e) => updateFilters(data.period, e.target.value)}
            >
              <option value="all">All Service Types</option>
              {data.services.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.name}
                </option>
              ))}
            </Select>
          </>
        }
      />

      <main className="flex-1 min-w-0 p-gutter-lg lg:p-gutter-xl space-y-gutter-lg overflow-y-auto">
        {/* Focus Switcher */}
        <div className="flex flex-wrap items-center gap-gutter-xs">
          {[
            { key: 'all' as const, label: 'All Metrics' },
            { key: 'billing' as const, label: 'Revenue & Billing' },
            { key: 'operations' as const, label: 'Tasks & Team' },
          ].map((tab) => (
            <button
              key={tab.key}
              type="button"
              onClick={() => setViewMode(tab.key)}
              className={cn(
                'px-gutter-md py-1.5 rounded-full font-label text-label-md transition-colors',
                viewMode === tab.key
                  ? 'bg-primary text-on-primary'
                  : 'bg-surface border border-outline-variant text-on-surface-variant hover:text-on-surface'
              )}
            >
              {tab.label}
            </button>
          ))}
        </div>

        {/* REVENUE & BILLING ANALYTICS */}
        {showBilling && (
          <div className="space-y-gutter-lg">
            <div className="flex items-center justify-between border-b border-outline-variant pb-gutter-xs">
              <h2 className="font-headline text-headline-sm text-on-surface">
                Revenue, Collections &amp; Quotation Pipeline
              </h2>
              <div className="flex items-center gap-gutter-md font-label text-label-md">
                <Link href="/admin/quotations" className="text-primary hover:underline">
                  Quotations
                </Link>
                <Link href="/admin/payments" className="text-primary hover:underline">
                  Invoices Ledger
                </Link>
              </div>
            </div>

            {/* Financial KPIs */}
            <section className="grid grid-cols-2 lg:grid-cols-4 gap-gutter-md">
              <div className="rounded-lg border border-outline-variant bg-surface p-gutter-md">
                <span className="font-label text-label-md text-on-surface-variant">
                  Invoiced (In Period)
                </span>
                <div className="mt-gutter-xs flex items-baseline justify-between gap-gutter-sm">
                  <p className="font-headline text-headline-lg text-on-surface tabular-nums">
                    {formatInr(data.billing.kpis.invoicedInPeriod)}
                  </p>
                  <span className="font-body text-body-sm text-on-surface-variant tabular-nums">
                    {data.billing.kpis.invoicesCountInPeriod} inv
                  </span>
                </div>
              </div>

              <div className="rounded-lg border border-outline-variant bg-surface p-gutter-md">
                <span className="font-label text-label-md text-on-surface-variant">
                  Collected (In Period)
                </span>
                <div className="mt-gutter-xs flex items-baseline justify-between gap-gutter-sm">
                  <p className="font-headline text-headline-lg text-success tabular-nums">
                    {formatInr(data.billing.kpis.collectedInPeriod)}
                  </p>
                  <span className="font-body text-body-sm text-on-surface-variant tabular-nums">
                    {data.billing.kpis.receiptsCountInPeriod} rcpt
                  </span>
                </div>
              </div>

              <div className="rounded-lg border border-outline-variant bg-surface p-gutter-md">
                <span className="font-label text-label-md text-on-surface-variant">
                  Outstanding Balance
                </span>
                <div className="mt-gutter-xs flex items-baseline justify-between gap-gutter-sm">
                  <p className="font-headline text-headline-lg text-warning tabular-nums">
                    {formatInr(data.billing.kpis.outstandingTotal)}
                  </p>
                  <span className="font-label text-label-sm text-error tabular-nums">
                    {formatInr(data.billing.kpis.overdueAmount)} overdue
                  </span>
                </div>
              </div>

              <div className="rounded-lg border border-outline-variant bg-surface p-gutter-md">
                <span className="font-label text-label-md text-on-surface-variant">
                  Quote Conversion
                </span>
                <div className="mt-gutter-xs flex items-baseline justify-between gap-gutter-sm">
                  <p className="font-headline text-headline-lg text-primary tabular-nums">
                    {data.billing.kpis.quoteConversionRatePct}%
                  </p>
                  <span className="font-body text-body-sm text-on-surface-variant tabular-nums">
                    Open: {formatInr(data.billing.kpis.openPipelineValue)}
                  </span>
                </div>
              </div>
            </section>

            {/* 6-Month Cashflow + Quotation Pipeline */}
            <div className="grid grid-cols-1 xl:grid-cols-3 gap-gutter-lg">
              <section className="xl:col-span-2 rounded-lg border border-outline-variant bg-surface overflow-hidden flex flex-col">
                <header className="px-gutter-lg py-gutter-md border-b border-outline-variant flex flex-wrap items-center justify-between gap-gutter-sm">
                  <div>
                    <h3 className="font-headline text-headline-sm text-on-surface">
                      Monthly Billed vs. Collected
                    </h3>
                    <p className="font-body text-body-sm text-on-surface-variant">
                      Last 6 months cashflow (INR)
                    </p>
                  </div>
                  <div className="flex items-center gap-gutter-md">
                    <span className="inline-flex items-center gap-gutter-xs font-label text-label-md text-on-surface-variant">
                      <span className="w-2.5 h-2.5 rounded-sm bg-primary/30 border border-primary/40" />
                      Billed
                    </span>
                    <span className="inline-flex items-center gap-gutter-xs font-label text-label-md text-on-surface-variant">
                      <span className="w-2.5 h-2.5 rounded-sm bg-success" />
                      Collected
                    </span>
                  </div>
                </header>

                <div className="p-gutter-lg flex-1 flex flex-col justify-end">
                  <div className="grid grid-cols-6 gap-gutter-sm items-end h-44 pt-gutter-md border-b border-outline-variant pb-gutter-sm">
                    {data.billing.monthlyTrend.map((m) => {
                      const billedH =
                        m.billed > 0 ? Math.max(6, Math.round((m.billed / maxMoneyBar) * 100)) : 2;
                      const collectedH =
                        m.collected > 0
                          ? Math.max(6, Math.round((m.collected / maxMoneyBar) * 100))
                          : 2;
                      return (
                        <div
                          key={m.key}
                          className="flex flex-col items-center gap-1 h-full justify-end"
                        >
                          <div className="flex items-end gap-1.5 h-32 w-full justify-center">
                            <div
                              className="w-3 sm:w-4 bg-primary/30 border border-primary/40 rounded-t-sm"
                              style={{ height: `${billedH}%` }}
                              title={`${m.label} Billed: ${formatInr(m.billed)}`}
                            />
                            <div
                              className="w-3 sm:w-4 bg-success rounded-t-sm"
                              style={{ height: `${collectedH}%` }}
                              title={`${m.label} Collected: ${formatInr(m.collected)}`}
                            />
                          </div>
                          <span className="font-mono text-mono-sm text-on-surface-variant">
                            {m.label}
                          </span>
                        </div>
                      );
                    })}
                  </div>
                </div>
              </section>

              <section className="rounded-lg border border-outline-variant bg-surface overflow-hidden">
                <header className="px-gutter-lg py-gutter-md border-b border-outline-variant flex items-center justify-between gap-gutter-sm">
                  <h3 className="font-headline text-headline-sm text-on-surface">
                    Quotation Funnel
                  </h3>
                  <Link
                    href="/admin/quotations"
                    className="font-label text-label-md text-primary hover:underline"
                  >
                    Open Quotes
                  </Link>
                </header>
                <div className="divide-y divide-outline-variant">
                  {data.billing.quotationFunnel.map((row) => (
                    <Link
                      key={row.status}
                      href={row.href}
                      className="flex items-center justify-between px-gutter-lg py-gutter-sm hover:bg-surface-container-low transition-colors"
                    >
                      <div>
                        <span className="block font-label text-label-md text-on-surface">
                          {row.label}
                        </span>
                        <span className="font-body text-body-sm text-outline tabular-nums">
                          {row.count} quote{row.count === 1 ? '' : 's'}
                        </span>
                      </div>
                      <span
                        className={cn(
                          'font-headline text-headline-sm tabular-nums',
                          row.toneClass
                        )}
                      >
                        {formatInr(row.value)}
                      </span>
                    </Link>
                  ))}
                </div>
              </section>
            </div>

            {/* Collections by Mode + Overdue Aging + Service Revenue */}
            <div className="grid grid-cols-1 xl:grid-cols-3 gap-gutter-lg">
              <section className="rounded-lg border border-outline-variant bg-surface overflow-hidden">
                <header className="px-gutter-lg py-gutter-md border-b border-outline-variant">
                  <h3 className="font-headline text-headline-sm text-on-surface">
                    Collections by Payment Mode
                  </h3>
                </header>
                <div className="p-gutter-lg space-y-gutter-md">
                  {data.billing.collectionsByMode.length === 0 ? (
                    <p className="font-body text-body-md text-on-surface-variant text-center py-gutter-md">
                      No payment receipts recorded in selected period.
                    </p>
                  ) : (
                    data.billing.collectionsByMode.map((m) => (
                      <div key={m.mode} className="space-y-1">
                        <div className="flex items-center justify-between font-label text-label-md">
                          <span className="text-on-surface">
                            {m.label}{' '}
                            <span className="text-outline font-body">({m.count})</span>
                          </span>
                          <span className="text-on-surface tabular-nums">
                            {formatInr(m.amount)} ({m.sharePct}%)
                          </span>
                        </div>
                        <div className="h-2 rounded-full bg-surface-container overflow-hidden">
                          <div
                            className="h-full bg-success rounded-full"
                            style={{ width: `${Math.max(4, m.sharePct)}%` }}
                          />
                        </div>
                      </div>
                    ))
                  )}

                  <div className="pt-gutter-md border-t border-outline-variant space-y-gutter-xs">
                    <div className="flex items-center justify-between">
                      <span className="font-label text-label-md text-on-surface">
                        Overdue Invoice Aging
                      </span>
                      <Link
                        href="/admin/payments"
                        className="font-label text-label-sm text-primary hover:underline"
                      >
                        Review Due
                      </Link>
                    </div>
                    {data.billing.overdueAging.map((b) => (
                      <div
                        key={b.bucket}
                        className="flex items-center justify-between text-body-sm py-0.5"
                      >
                        <span className="text-on-surface-variant">
                          {b.label} ({b.count})
                        </span>
                        <span
                          className={cn(
                            'font-label tabular-nums',
                            b.amount > 0 ? 'text-error' : 'text-outline'
                          )}
                        >
                          {formatInr(b.amount)}
                        </span>
                      </div>
                    ))}
                  </div>
                </div>
              </section>

              <section className="xl:col-span-2 rounded-lg border border-outline-variant bg-surface overflow-hidden">
                <header className="px-gutter-lg py-gutter-md border-b border-outline-variant">
                  <h3 className="font-headline text-headline-sm text-on-surface">
                    Revenue by NGO Service Category
                  </h3>
                </header>
                <div className="overflow-x-auto">
                  <table className="w-full border-collapse text-left">
                    <thead className="bg-surface-container-low border-b border-outline-variant">
                      <tr>
                        <th className="px-gutter-md py-gutter-sm font-label text-label-md text-on-surface-variant">
                          Service
                        </th>
                        <th className="px-gutter-md py-gutter-sm font-label text-label-md text-on-surface-variant text-right">
                          Invoices
                        </th>
                        <th className="px-gutter-md py-gutter-sm font-label text-label-md text-on-surface-variant text-right">
                          Total Billed
                        </th>
                        <th className="px-gutter-md py-gutter-sm font-label text-label-md text-on-surface-variant text-right">
                          Collected
                        </th>
                        <th className="px-gutter-md py-gutter-sm font-label text-label-md text-on-surface-variant text-right">
                          Pending
                        </th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-outline-variant">
                      {data.billing.serviceRevenue.length === 0 ? (
                        <tr>
                          <td
                            colSpan={5}
                            className="px-gutter-md py-gutter-lg text-center font-body text-body-md text-on-surface-variant"
                          >
                            No non-waived invoices match current filter.
                          </td>
                        </tr>
                      ) : (
                        data.billing.serviceRevenue.map((row) => (
                          <tr key={row.name} className="hover:bg-surface-container-low">
                            <td className="px-gutter-md py-gutter-sm font-label text-label-md text-on-surface">
                              {row.name}
                            </td>
                            <td className="px-gutter-md py-gutter-sm text-right tabular-nums font-body text-body-md">
                              {row.invoiceCount}
                            </td>
                            <td className="px-gutter-md py-gutter-sm text-right tabular-nums font-label text-label-md text-on-surface">
                              {formatInr(row.billed)}
                            </td>
                            <td className="px-gutter-md py-gutter-sm text-right tabular-nums font-label text-label-md text-success">
                              {formatInr(row.collected)}
                            </td>
                            <td
                              className={cn(
                                'px-gutter-md py-gutter-sm text-right tabular-nums font-label text-label-md',
                                row.pending > 0 ? 'text-warning' : 'text-on-surface-variant'
                              )}
                            >
                              {formatInr(row.pending)}
                            </td>
                          </tr>
                        ))
                      )}
                    </tbody>
                  </table>
                </div>
              </section>
            </div>
          </div>
        )}

        {/* OPERATIONS & DELIVERY ANALYTICS */}
        {showOperations && (
          <div className="space-y-gutter-lg">
            {viewMode === 'all' && (
              <div className="border-b border-outline-variant pb-gutter-xs pt-gutter-sm">
                <h2 className="font-headline text-headline-sm text-on-surface">
                  Task Delivery &amp; Team Operations
                </h2>
              </div>
            )}
            {/* 1. Operational KPIs */}
        <section className="grid grid-cols-2 lg:grid-cols-4 gap-gutter-md">
          <div className="rounded-lg border border-outline-variant bg-surface p-gutter-md">
            <span className="font-label text-label-md text-on-surface-variant">
              Tasks Completed
            </span>
            <div className="mt-gutter-xs flex items-baseline justify-between gap-gutter-sm">
              <p className="font-headline text-headline-lg text-on-surface tabular-nums">
                {data.kpis.completedCount}
              </p>
              <span className="font-body text-body-sm text-on-surface-variant">In period</span>
            </div>
          </div>

          <div className="rounded-lg border border-outline-variant bg-surface p-gutter-md">
            <span className="font-label text-label-md text-on-surface-variant">
              On-Time Completion
            </span>
            <div className="mt-gutter-xs flex items-baseline justify-between gap-gutter-sm">
              <p className="font-headline text-headline-lg text-success tabular-nums">
                {data.kpis.onTimeRate}%
              </p>
              <span className="font-body text-body-sm text-on-surface-variant tabular-nums">
                {data.kpis.onTimeCount} / {data.kpis.completedCount}
              </span>
            </div>
          </div>

          <div className="rounded-lg border border-outline-variant bg-surface p-gutter-md">
            <span className="font-label text-label-md text-on-surface-variant">
              Avg. Turnaround
            </span>
            <div className="mt-gutter-xs flex items-baseline justify-between gap-gutter-sm">
              <p className="font-headline text-headline-lg text-on-surface tabular-nums">
                {data.kpis.avgTurnaroundDays}d
              </p>
              <span className="font-body text-body-sm text-on-surface-variant">Per task</span>
            </div>
          </div>

          <div className="rounded-lg border border-outline-variant bg-surface p-gutter-md">
            <span className="font-label text-label-md text-on-surface-variant">Pending Work</span>
            <div className="mt-gutter-xs flex items-baseline justify-between gap-gutter-sm">
              <p className="font-headline text-headline-lg text-info tabular-nums">
                {data.kpis.pendingCount}
              </p>
              <span className="font-label text-label-md text-error tabular-nums">
                {data.kpis.overdueCount} overdue
              </span>
            </div>
          </div>
        </section>

        {/* 2. Trend Chart & Pending Breakdown */}
        <div className="grid grid-cols-1 xl:grid-cols-3 gap-gutter-lg">
          <section className="xl:col-span-2 rounded-lg border border-outline-variant bg-surface overflow-hidden flex flex-col">
            <header className="px-gutter-lg py-gutter-md border-b border-outline-variant flex flex-wrap items-center justify-between gap-gutter-sm">
              <div>
                <h2 className="font-headline text-headline-sm text-on-surface">
                  Task Completion Trends
                </h2>
                <p className="font-body text-body-sm text-on-surface-variant">
                  Weekly tasks completed compared to newly created tasks (last 8 weeks)
                </p>
              </div>
              <div className="flex items-center gap-gutter-md">
                <span className="inline-flex items-center gap-gutter-xs font-label text-label-md text-on-surface-variant">
                  <span className="w-2.5 h-2.5 rounded-sm bg-primary" />
                  Completed
                </span>
                <span className="inline-flex items-center gap-gutter-xs font-label text-label-md text-on-surface-variant">
                  <span className="w-2.5 h-2.5 rounded-sm bg-primary/30 border border-primary/40" />
                  Created
                </span>
              </div>
            </header>

            <div className="p-gutter-lg flex-1 flex flex-col justify-end">
              <div className="grid grid-cols-8 gap-gutter-sm items-end h-44 pt-gutter-md border-b border-outline-variant pb-gutter-sm">
                {data.weeklyTrend.map((w) => {
                  const createdH = Math.max(4, Math.round((w.created / maxBar) * 100));
                  const completedH = Math.max(4, Math.round((w.completed / maxBar) * 100));
                  return (
                    <div
                      key={w.label}
                      className="flex flex-col items-center gap-1 h-full justify-end"
                    >
                      <div className="flex items-end gap-1 h-32 w-full justify-center">
                        <div
                          className="w-2.5 sm:w-3.5 bg-primary/30 border border-primary/40 rounded-t-sm"
                          style={{ height: `${createdH}%` }}
                          title={`${w.label}: ${w.created} created`}
                        />
                        <div
                          className="w-2.5 sm:w-3.5 bg-primary rounded-t-sm"
                          style={{ height: `${completedH}%` }}
                          title={`${w.label}: ${w.completed} completed`}
                        />
                      </div>
                      <span className="font-mono text-mono-sm text-on-surface-variant tabular-nums">
                        {w.label}
                      </span>
                    </div>
                  );
                })}
              </div>
            </div>
          </section>

          <section className="rounded-lg border border-outline-variant bg-surface overflow-hidden">
            <header className="px-gutter-lg py-gutter-md border-b border-outline-variant flex items-center justify-between gap-gutter-sm">
              <h2 className="font-headline text-headline-sm text-on-surface">Pending Work</h2>
              <Link
                href="/admin/tasks"
                className="font-label text-label-md text-primary hover:underline"
              >
                View all
              </Link>
            </header>
            <div className="divide-y divide-outline-variant">
              {data.pendingBreakdown.map((item) => (
                <Link
                  key={item.label}
                  href={item.href}
                  className="flex items-center justify-between px-gutter-lg py-gutter-md hover:bg-surface-container-low transition-colors"
                >
                  <span className="inline-flex items-center gap-gutter-sm font-body text-body-md text-on-surface-variant">
                    <span className={cn('w-2 h-2 rounded-full', item.dotTone)} aria-hidden="true" />
                    <span>{item.label}</span>
                  </span>
                  <span className={cn('font-headline text-headline-md tabular-nums', item.tone)}>
                    {item.count}
                  </span>
                </Link>
              ))}
            </div>
          </section>
        </div>

        {/* 3. Service-Wise Workload & Employee Contributions */}
        <div className="grid grid-cols-1 xl:grid-cols-2 gap-gutter-lg">
          <section className="rounded-lg border border-outline-variant bg-surface overflow-hidden">
            <header className="px-gutter-lg py-gutter-md border-b border-outline-variant">
              <h2 className="font-headline text-headline-sm text-on-surface">
                Service-Wise Workload
              </h2>
            </header>
            <div className="overflow-x-auto">
              <table className="w-full border-collapse text-left">
                <thead className="bg-surface-container-low border-b border-outline-variant">
                  <tr>
                    <th className="px-gutter-md py-gutter-sm font-label text-label-md text-on-surface-variant">
                      Service Category
                    </th>
                    <th className="px-gutter-md py-gutter-sm font-label text-label-md text-on-surface-variant text-right">
                      Tasks
                    </th>
                    <th className="px-gutter-md py-gutter-sm font-label text-label-md text-on-surface-variant">
                      Share of Workload
                    </th>
                    <th className="px-gutter-md py-gutter-sm font-label text-label-md text-on-surface-variant text-right">
                      Avg. Turnaround
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-outline-variant">
                  {data.serviceWorkload.length === 0 ? (
                    <tr>
                      <td
                        colSpan={4}
                        className="px-gutter-md py-gutter-lg text-center font-body text-body-md text-on-surface-variant"
                      >
                        No tasks in selected period.
                      </td>
                    </tr>
                  ) : (
                    data.serviceWorkload.map((row) => (
                      <tr key={row.name} className="hover:bg-surface-container-low">
                        <td className="px-gutter-md py-gutter-sm font-label text-label-md text-on-surface">
                          {row.name}
                        </td>
                        <td className="px-gutter-md py-gutter-sm text-right tabular-nums font-body text-body-md">
                          {row.total}
                        </td>
                        <td className="px-gutter-md py-gutter-sm min-w-[140px]">
                          <div className="flex items-center gap-gutter-sm">
                            <div className="flex-1 h-2 rounded-full bg-surface-container overflow-hidden">
                              <div
                                className="h-full bg-primary rounded-full"
                                style={{ width: `${row.sharePct}%` }}
                              />
                            </div>
                            <span className="font-body text-body-sm text-outline tabular-nums w-9 text-right">
                              {row.sharePct}%
                            </span>
                          </div>
                        </td>
                        <td className="px-gutter-md py-gutter-sm text-right tabular-nums font-body text-body-sm text-on-surface-variant">
                          {row.avgTurnaroundDays > 0 ? `${row.avgTurnaroundDays}d` : '—'}
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </section>

          <section className="rounded-lg border border-outline-variant bg-surface overflow-hidden">
            <header className="px-gutter-lg py-gutter-md border-b border-outline-variant">
              <h2 className="font-headline text-headline-sm text-on-surface">
                Employee Contributions
              </h2>
            </header>
            <div className="overflow-x-auto">
              <table className="w-full border-collapse text-left">
                <thead className="bg-surface-container-low border-b border-outline-variant">
                  <tr>
                    <th className="px-gutter-md py-gutter-sm font-label text-label-md text-on-surface-variant">
                      Consultant
                    </th>
                    <th className="px-gutter-md py-gutter-sm font-label text-label-md text-on-surface-variant text-right">
                      Worked On
                    </th>
                    <th className="px-gutter-md py-gutter-sm font-label text-label-md text-on-surface-variant text-right">
                      Completed
                    </th>
                    <th className="px-gutter-md py-gutter-sm font-label text-label-md text-on-surface-variant text-right">
                      Handovers
                    </th>
                    <th className="px-gutter-md py-gutter-sm font-label text-label-md text-on-surface-variant text-right">
                      On-Time
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-outline-variant">
                  {data.employeeContributions.map((emp) => (
                    <tr key={emp.id} className="hover:bg-surface-container-low">
                      <td className="px-gutter-md py-gutter-sm">
                        <Link
                          href={`/admin/employees/${emp.id}`}
                          className="font-label text-label-md text-on-surface hover:text-primary"
                        >
                          {emp.name}
                        </Link>
                      </td>
                      <td className="px-gutter-md py-gutter-sm text-right tabular-nums font-body text-body-md">
                        {emp.workedOn}
                      </td>
                      <td className="px-gutter-md py-gutter-sm text-right tabular-nums font-body text-body-md text-success">
                        {emp.completed}
                      </td>
                      <td className="px-gutter-md py-gutter-sm text-right tabular-nums font-body text-body-md text-warning">
                        {emp.handovers}
                      </td>
                      <td className="px-gutter-md py-gutter-sm text-right tabular-nums font-label text-label-md">
                        {emp.onTimeRate}%
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>
        </div>
          </div>
        )}
      </main>
    </>
  );
}
