'use client';

import React from 'react';
import Link from 'next/link';
import { cn, formatDate } from '@/lib/utils';

export interface AdminHistoryRowDTO {
  id: string;
  code: string;
  serviceName: string;
  clientName: string;
  outcome: 'Completed' | 'Released with Handover';
  date: string;
}

export function SettingsWorkHistorySection({
  adminName,
  workHistory,
}: {
  adminName: string;
  workHistory: AdminHistoryRowDTO[];
}) {
  return (
    <section className="max-w-3xl space-y-gutter-lg">
      <div className="flex items-center justify-between border-b border-outline-variant pb-gutter-sm">
        <div>
          <h2 className="font-headline text-headline-sm text-on-surface">My Work History</h2>
          <p className="font-body text-body-sm text-on-surface-variant">
            Completed and released deliverables executed by {adminName}.
          </p>
        </div>
        <Link
          href="/admin/tasks?scope=mine"
          className="font-label text-label-md text-primary hover:underline"
        >
          View Active Tasks
        </Link>
      </div>

      <div className="rounded-lg border border-outline-variant bg-surface overflow-x-auto">
        {workHistory.length === 0 ? (
          <div className="p-gutter-xl text-center font-body text-body-md text-on-surface-variant">
            No completed or released deliverables recorded for you yet.
          </div>
        ) : (
          <table className="w-full border-collapse text-left">
            <thead className="bg-surface-container-low border-b border-outline-variant">
              <tr>
                <th className="px-gutter-md py-gutter-sm font-label text-label-md text-on-surface-variant">
                  Task
                </th>
                <th className="px-gutter-md py-gutter-sm font-label text-label-md text-on-surface-variant">
                  Client
                </th>
                <th className="px-gutter-md py-gutter-sm font-label text-label-md text-on-surface-variant">
                  Outcome
                </th>
                <th className="px-gutter-md py-gutter-sm font-label text-label-md text-on-surface-variant text-right">
                  Date
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-outline-variant">
              {workHistory.map((row) => (
                <tr
                  key={`${row.id}-${row.outcome}-${row.date}`}
                  className="hover:bg-surface-container-low"
                >
                  <td className="px-gutter-md py-gutter-sm">
                    <Link href={`/tasks/${row.id}`} className="flex items-center gap-2">
                      <span className="font-mono text-mono-sm text-outline">{row.code}</span>
                      <span className="font-label text-label-lg text-on-surface hover:text-primary">
                        {row.serviceName}
                      </span>
                    </Link>
                  </td>
                  <td className="px-gutter-md py-gutter-sm font-body text-body-md text-on-surface-variant">
                    {row.clientName}
                  </td>
                  <td className="px-gutter-md py-gutter-sm">
                    <span
                      className={cn(
                        'px-gutter-sm py-0.5 rounded-full font-label text-label-md',
                        row.outcome === 'Completed'
                          ? 'bg-success-container text-on-success-container'
                          : 'bg-warning-container text-on-warning-container'
                      )}
                    >
                      {row.outcome}
                    </span>
                  </td>
                  <td className="px-gutter-md py-gutter-sm text-right font-body text-body-sm text-outline tabular-nums">
                    {formatDate(row.date)}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>
    </section>
  );
}
