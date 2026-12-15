'use client';

import React, { useState } from 'react';
import { AppLink as Link } from '@/components/ui/AppLink';
import { CalendarClock, Trash2 } from 'lucide-react';
import type { GlobalFollowUpLogDTO } from '@/lib/services/lead-followup-service';
import { cn, formatRelativeTime, formatUtcDate } from '@/lib/utils';
import { FOLLOWUP_CHANNEL_LABELS, FOLLOWUP_OUTCOME_LABELS } from '@/models/constants';
import { OUTCOME_BADGE_CLASSES } from './FollowUpBadges';

export function FollowUpLogsTab({
  logs,
  baseClientsPath,
  deletingLogId,
  onDeleteLog,
}: {
  logs: GlobalFollowUpLogDTO[];
  baseClientsPath: '/admin/clients' | '/workspace/clients';
  deletingLogId: string | null;
  onDeleteLog: (log: GlobalFollowUpLogDTO) => Promise<void>;
}) {
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);

  if (logs.length === 0) {
    return (
      <p className="p-gutter-xl text-center font-body text-body-md text-on-surface-variant">
        No follow-up calls or messages logged yet.
      </p>
    );
  }

  return (
    <ul className="divide-y divide-outline-variant">
      {logs.map((log) => {
        const confirming = confirmDeleteId === log.id;
        const deleting = deletingLogId === log.id;
        return (
          <li
            key={log.id}
            className="px-gutter-lg py-2.5 flex items-start justify-between gap-3 hover:bg-surface-container-low/40 transition-colors"
          >
            <div className="min-w-0 space-y-1">
              <div className="flex flex-wrap items-center gap-1.5">
                <Link
                  href={`${baseClientsPath}/${log.clientId}`}
                  className="font-label text-label-md text-primary hover:underline"
                >
                  {log.clientName}
                </Link>
                <span className="px-1.5 py-0.2 rounded bg-surface-container font-label text-[11px] text-on-surface">
                  {FOLLOWUP_CHANNEL_LABELS[log.channel]}
                </span>
                <span
                  className={cn(
                    'px-1.5 py-0.2 rounded border font-label text-[11px]',
                    OUTCOME_BADGE_CLASSES[log.outcome]
                  )}
                >
                  {FOLLOWUP_OUTCOME_LABELS[log.outcome]}
                </span>
                <span className="font-label text-label-sm text-on-surface-variant">
                  by {log.loggedByName}
                </span>
                <span className="font-body text-body-sm text-outline tabular-nums">
                  · {formatRelativeTime(log.createdAt)}
                </span>
              </div>
              {log.note && (
                <p className="font-body text-body-sm text-on-surface-variant whitespace-pre-wrap">
                  {log.note}
                </p>
              )}
              {log.nextFollowUpDate && (
                <p className="inline-flex items-center gap-1 font-body text-body-sm text-primary tabular-nums">
                  <CalendarClock className="w-3 h-3" aria-hidden="true" />
                  <span>Next follow-up: {formatUtcDate(log.nextFollowUpDate)}</span>
                </p>
              )}
            </div>

            <div className="flex items-center gap-1 shrink-0">
              {confirming ? (
                <>
                  <button
                    type="button"
                    disabled={deleting}
                    onClick={() => {
                      void onDeleteLog(log).then(() => setConfirmDeleteId(null));
                    }}
                    className="px-2 py-0.5 rounded bg-error text-on-error font-label text-[11px]"
                  >
                    Delete
                  </button>
                  <button
                    type="button"
                    disabled={deleting}
                    onClick={() => setConfirmDeleteId(null)}
                    className="px-2 py-0.5 rounded border border-outline-variant font-label text-[11px]"
                  >
                    Cancel
                  </button>
                </>
              ) : (
                <button
                  type="button"
                  disabled={deleting}
                  onClick={() => setConfirmDeleteId(log.id)}
                  aria-label="Delete log"
                  className="p-1 rounded text-outline hover:text-error hover:bg-error-container/30"
                >
                  <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                </button>
              )}
            </div>
          </li>
        );
      })}
    </ul>
  );
}

