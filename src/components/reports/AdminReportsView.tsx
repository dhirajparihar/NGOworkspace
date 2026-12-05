'use client';

import React from 'react';
import { useRouter } from 'next/navigation';
import Link from 'next/link';
import { PageHeader } from '@/components/ui/PageHeader';
import { Select } from '@/components/ui/FormControls';
import { cn } from '@/lib/utils';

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
}

export function AdminReportsView({ data }: { data: ReportsDataDTO }) {
  const router = useRouter();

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

  return (
    <>
      <PageHeader
        title="Reports & Analytics"
        subtitle="Task completion trends, service workload, contributions, and pending work."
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
      </main>
    </>
  );
}
