'use client';

import React from 'react';
import Link from 'next/link';
import { CalendarDays, Hand } from 'lucide-react';
import { Button } from '@/components/ui/Button';
import { PriorityIndicator, StatusBadge } from '@/components/ui/Badge';
import {
  DUE_URGENCY_BADGE_CLASSES,
  TASK_BOARD_COLUMNS,
  getDueUrgency,
} from '@/lib/tasks/task-workspace-helpers';
import { handleRowKeyDown, cn, formatDate, getInitials } from '@/lib/utils';
import type { TaskRowDTO } from './TaskWorkspaceView';

export function TaskBoardView({
  tasks,
  mode,
  currentUserId,
  busy,
  nowMs,
  onOpenTask,
  onPickUp,
}: {
  tasks: TaskRowDTO[];
  mode: 'admin' | 'employee';
  currentUserId: string;
  busy: boolean;
  nowMs: number;
  onOpenTask: (taskId: string) => void;
  onPickUp: (taskId: string) => void;
}) {
  return (
    <div className="p-gutter-lg lg:px-gutter-xl grid grid-cols-1 md:grid-cols-2 xl:grid-cols-4 gap-gutter-md lg:gap-gutter-lg items-stretch min-h-full">
      {TASK_BOARD_COLUMNS.map((col) => {
        const colTasks = tasks.filter((t) => col.statuses.includes(t.status));
        return (
          <section
            key={col.key}
            aria-label={`${col.label} column`}
            className="rounded-lg border border-outline-variant bg-surface-container-low flex flex-col min-w-0 min-h-[260px]"
          >
            <header className="px-gutter-md py-2.5 border-b border-outline-variant flex items-center justify-between gap-2 shrink-0">
              <div className="flex items-center gap-gutter-xs min-w-0">
                <span className={cn('w-2 h-2 rounded-full shrink-0', col.dotClass)} />
                <h2 className="font-label text-label-lg text-on-surface truncate">{col.label}</h2>
              </div>
              <span className="px-1.5 py-0.5 rounded bg-surface border border-outline-variant font-mono text-mono-sm text-on-surface-variant tabular-nums shrink-0">
                {colTasks.length}
              </span>
            </header>

            <div className="p-gutter-sm space-y-gutter-sm flex-1 flex flex-col">
              {colTasks.length === 0 ? (
                <div className="flex-1 flex items-center justify-center py-8 px-gutter-md text-center">
                  <p className="font-body text-body-sm text-outline">
                    No tasks in {col.label.toLowerCase()}
                  </p>
                </div>
              ) : (
                colTasks.map((t) => {
                  const urgency = getDueUrgency(t.dueDate, t.status, nowMs);
                  const isUnassignedPool =
                    !t.ownerId && (t.status === 'AVAILABLE' || t.status === 'RELEASED');
                  const clientHref =
                    mode === 'admin'
                      ? `/admin/clients/${t.clientId}`
                      : `/workspace/clients/${t.clientId}`;

                  return (
                    <article
                      key={t.id}
                      tabIndex={0}
                      onClick={() => onOpenTask(t.id)}
                      onKeyDown={(e) => handleRowKeyDown(e, () => onOpenTask(t.id))}
                      className={cn(
                        'rounded-md border border-outline-variant bg-surface p-gutter-md space-y-gutter-sm cursor-pointer hover:border-primary/60 hover:bg-surface-container-lowest focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary transition-colors min-w-0',
                        urgency.tone === 'overdue' && 'border-l-2 border-l-error',
                        urgency.tone !== 'overdue' &&
                          t.status === 'RELEASED' &&
                          'border-l-2 border-l-warning'
                      )}
                    >
                      <div className="flex items-center justify-between gap-2 min-w-0">
                        <span className="font-mono text-mono-sm text-outline shrink-0">
                          {t.code}
                        </span>
                        <PriorityIndicator priority={t.priority} />
                      </div>

                      <div className="space-y-1 min-w-0">
                        <h3 className="font-label text-label-lg text-on-surface line-clamp-2 break-words">
                          {t.title}
                        </h3>
                        <div className="space-y-1 min-w-0">
                          <Link
                            href={clientHref}
                            onClick={(e) => e.stopPropagation()}
                            className="block font-body text-body-sm text-primary hover:underline truncate"
                          >
                            {t.clientName}
                          </Link>
                          <span className="inline-block max-w-full truncate px-2 py-0.5 rounded bg-surface-container font-label text-label-sm text-on-surface-variant">
                            {t.serviceName}
                          </span>
                        </div>
                      </div>

                      {t.latestHandoverNote && (
                        <div className="rounded border border-warning/50 bg-warning-container/35 px-2 py-1 font-body text-body-sm text-on-warning-container truncate">
                          Handover from {t.latestHandoverNote.authorName}
                        </div>
                      )}

                      <div className="space-y-1">
                        <div className="flex items-center justify-between gap-2 font-label text-label-sm">
                          <StatusBadge status={t.status} />
                          <span className="text-on-surface-variant tabular-nums shrink-0">
                            {t.progressPercent}%
                          </span>
                        </div>
                        <div className="h-1.5 w-full rounded-full bg-surface-container-high overflow-hidden">
                          <div
                            className={cn(
                              'h-full rounded-full transition-all',
                              t.progressPercent >= 100 ? 'bg-success' : 'bg-primary'
                            )}
                            style={{ width: `${Math.min(100, Math.max(0, t.progressPercent))}%` }}
                          />
                        </div>
                      </div>

                      <div className="pt-2 border-t border-outline-variant space-y-2 min-w-0">
                        <div className="flex items-center justify-between gap-2 min-w-0">
                          <span className="inline-flex items-center gap-1 font-body text-body-sm text-on-surface-variant tabular-nums truncate">
                            <CalendarDays className="w-3.5 h-3.5 text-outline shrink-0" aria-hidden="true" />
                            <span>{formatDate(t.dueDate)}</span>
                          </span>
                          <span
                            className={cn(
                              'px-1.5 py-0.5 rounded font-label text-label-sm tabular-nums shrink-0',
                              DUE_URGENCY_BADGE_CLASSES[urgency.tone]
                            )}
                          >
                            {urgency.label}
                          </span>
                        </div>

                        <div className="flex items-center justify-between gap-2 min-w-0">
                          {t.ownerName ? (
                            <div className="flex items-center gap-1.5 min-w-0">
                              <span className="w-5 h-5 rounded-full bg-primary-container text-on-primary-container inline-flex items-center justify-center font-label text-label-sm shrink-0">
                                {getInitials(t.ownerName)}
                              </span>
                              <span className="font-body text-body-sm text-on-surface truncate">
                                {t.ownerId === currentUserId
                                  ? `${t.ownerName} (You)`
                                  : t.ownerName}
                              </span>
                            </div>
                          ) : (
                            <>
                              <span
                                className={cn(
                                  'font-label text-label-sm truncate',
                                  t.status === 'AVAILABLE' ? 'text-success' : 'text-warning'
                                )}
                              >
                                Open Pool
                              </span>
                              {isUnassignedPool && (
                                <Button
                                  type="button"
                                  size="sm"
                                  variant="secondary"
                                  disabled={busy}
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    onPickUp(t.id);
                                  }}
                                  className="shrink-0"
                                >
                                  <Hand className="w-3 h-3" aria-hidden="true" />
                                  <span>Pick Up</span>
                                </Button>
                              )}
                            </>
                          )}
                        </div>
                      </div>
                    </article>
                  );
                })
              )}
            </div>
          </section>
        );
      })}
    </div>
  );
}
