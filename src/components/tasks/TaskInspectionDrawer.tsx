'use client';

import React from 'react';
import Link from 'next/link';
import { ExternalLink, Hand, LogOut, Send, X } from 'lucide-react';
import { Button } from '@/components/ui/Button';
import { PriorityIndicator, StatusBadge } from '@/components/ui/Badge';
import { Input, Select } from '@/components/ui/FormControls';
import { cn, formatDate, formatRelativeTime } from '@/lib/utils';
import { TaskPriority, TaskStatus, TASK_STATUS_LABELS } from '@/models/constants';

export interface WorkspaceTaskDTO {
  id: string;
  code: string;
  title: string;
  clientId: string;
  clientName: string;
  serviceName: string;
  ownerId: string | null;
  ownerName: string | null;
  status: TaskStatus;
  priority: TaskPriority;
  progressPercent: number;
  dueDate: string;
  lastUpdatedAt: string;
  latestHandoverNote: {
    authorName: string;
    note: string;
    releasedAt: string;
  } | null;
}

export interface DrawerActivityDTO {
  id: string;
  actorName: string;
  note: string;
  createdAt: string;
}

export function TaskInspectionDrawer({
  mode,
  task,
  activities,
  teammates,
  currentUserId,
  mobileOpen,
  busy,
  nowMs,
  remarkInput,
  onRemarkChange,
  onAddRemark,
  onPickUp,
  onStatusChange,
  onReassign,
  onOpenRelease,
  onCloseMobile,
  onCloseAll,
}: {
  mode: 'admin' | 'employee';
  task: WorkspaceTaskDTO | null;
  activities: DrawerActivityDTO[];
  teammates: Array<{ id: string; name: string }>;
  currentUserId: string;
  mobileOpen: boolean;
  busy: boolean;
  nowMs: number;
  remarkInput: string;
  onRemarkChange: (val: string) => void;
  onAddRemark: (e: React.FormEvent) => void;
  onPickUp: (taskId: string) => void;
  onStatusChange: (taskId: string, status: TaskStatus) => void;
  onReassign: (taskId: string, ownerId: string) => void;
  onOpenRelease: (taskId: string) => void;
  onCloseMobile: () => void;
  onCloseAll: () => void;
}) {
  if (!task) return null;

  return (
    <>
      {mobileOpen && (
        <div
          className="fixed inset-0 z-30 bg-black/40 lg:hidden"
          onClick={onCloseMobile}
          aria-hidden="true"
        />
      )}

      <aside
        className={cn(
          'w-full max-w-[440px] lg:w-[420px] xl:w-[450px] shrink-0 border-l border-outline-variant bg-surface overflow-y-auto flex-col',
          mobileOpen
            ? 'fixed inset-y-0 right-0 z-40 flex shadow-overlay lg:static lg:z-auto lg:shadow-none'
            : 'hidden lg:flex'
        )}
      >
        <div className="px-gutter-lg py-gutter-md border-b border-outline-variant flex items-center justify-between gap-gutter-sm">
          <div className="flex items-center gap-gutter-sm min-w-0">
            <span className="font-mono text-mono-sm text-outline">{task.code}</span>
            <StatusBadge
              status={task.status}
              isOverdue={
                task.status !== 'COMPLETED' && new Date(task.dueDate).getTime() < nowMs
              }
            />
          </div>
          <div className="flex items-center gap-gutter-xs">
            <Link
              href={`/tasks/${task.id}`}
              className="inline-flex items-center gap-1 px-gutter-sm py-1 rounded border border-outline-variant bg-surface text-on-surface hover:bg-surface-container-low font-label text-label-md"
            >
              <span>Full Details</span>
              <ExternalLink className="w-3.5 h-3.5" />
            </Link>
            <button
              type="button"
              onClick={onCloseAll}
              aria-label="Close inspection drawer"
              className="inline-flex items-center justify-center w-7 h-7 rounded text-on-surface-variant hover:bg-surface-container"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        <div className="p-gutter-lg space-y-gutter-lg flex-1">
          <div className="space-y-gutter-xs">
            <h2 className="font-headline text-headline-md text-on-surface">{task.title}</h2>
            <p className="font-body text-body-sm text-on-surface-variant">
              {task.clientName} · {task.serviceName}
            </p>
          </div>

          {/* Quick Actions */}
          <div className="flex flex-wrap items-center gap-gutter-sm">
            {!task.ownerId && ['AVAILABLE', 'RELEASED'].includes(task.status) && (
              <Button size="sm" loading={busy} onClick={() => onPickUp(task.id)}>
                <Hand className="w-3.5 h-3.5" />
                <span>{task.latestHandoverNote ? 'Pick Up & Continue' : 'Pick Up Task'}</span>
              </Button>
            )}

            {(mode === 'admin' || task.ownerId === currentUserId) &&
              task.status !== 'COMPLETED' && (
                <>
                  <Select
                    controlSize="sm"
                    className="w-auto"
                    aria-label="Update task status"
                    value={task.status}
                    disabled={busy}
                    onChange={(e) => onStatusChange(task.id, e.target.value as TaskStatus)}
                  >
                    {['AVAILABLE', 'RELEASED', 'PENDING_APPROVAL'].includes(task.status) && (
                      <option value={task.status} disabled>
                        {TASK_STATUS_LABELS[task.status]}
                      </option>
                    )}
                    <option value="IN_PROGRESS">In Progress</option>
                    <option value="AWAITING_CLIENT">Awaiting Client</option>
                    <option value="COMPLETED">Completed</option>
                  </Select>

                  {mode === 'admin' && (
                    <Select
                      controlSize="sm"
                      className="w-auto"
                      aria-label="Assign or reassign owner"
                      value={task.ownerId || ''}
                      disabled={busy}
                      onChange={(e) => onReassign(task.id, e.target.value)}
                    >
                      <option value="">Open Pool (Unassigned)</option>
                      {teammates.map((tm) => (
                        <option key={tm.id} value={tm.id}>
                          {tm.id === currentUserId ? `${tm.name} (You)` : tm.name}
                        </option>
                      ))}
                    </Select>
                  )}

                  {task.ownerId && (
                    <Button
                      variant="secondary"
                      size="sm"
                      onClick={() => onOpenRelease(task.id)}
                    >
                      <LogOut className="w-3.5 h-3.5" />
                      <span>Release with Handover</span>
                    </Button>
                  )}
                </>
              )}
          </div>

          {/* Properties Grid */}
          <dl className="grid grid-cols-2 gap-gutter-md p-gutter-md rounded border border-outline-variant bg-surface-container-low">
            <div>
              <dt className="font-label text-label-sm text-outline">Current Owner</dt>
              <dd className="font-label text-label-md text-on-surface mt-0.5">
                {task.ownerName || 'Available Pool'}
              </dd>
            </div>
            <div>
              <dt className="font-label text-label-sm text-outline">Service Type</dt>
              <dd className="font-label text-label-md text-on-surface mt-0.5">
                {task.serviceName}
              </dd>
            </div>
            <div>
              <dt className="font-label text-label-sm text-outline">Due Date</dt>
              <dd className="font-label text-label-md text-on-surface mt-0.5 tabular-nums">
                {formatDate(task.dueDate)}
              </dd>
            </div>
            <div>
              <dt className="font-label text-label-sm text-outline">Priority</dt>
              <dd className="mt-0.5">
                <PriorityIndicator priority={task.priority} />
              </dd>
            </div>
            <div className="col-span-2">
              <dt className="font-label text-label-sm text-outline">Progress</dt>
              <dd className="font-label text-label-md text-primary mt-0.5 tabular-nums">
                {task.progressPercent}%
              </dd>
            </div>
          </dl>

          {/* Handover Note Banner */}
          {task.latestHandoverNote && (
            <div className="rounded p-gutter-md border border-warning bg-warning-container/45 space-y-1">
              <div className="flex items-center justify-between">
                <span className="font-label text-label-sm text-on-warning-container">
                  Handover Note from {task.latestHandoverNote.authorName}
                </span>
                <span className="font-body text-body-sm text-on-warning-container/80">
                  {formatRelativeTime(task.latestHandoverNote.releasedAt)}
                </span>
              </div>
              <p className="font-body text-body-sm text-on-surface">
                {task.latestHandoverNote.note}
              </p>
            </div>
          )}

          {/* Quick Remark */}
          <form onSubmit={onAddRemark} className="space-y-gutter-xs">
            <label className="block font-label text-label-md text-on-surface">Add Remark</label>
            <div className="flex gap-gutter-xs">
              <Input
                type="text"
                controlSize="sm"
                value={remarkInput}
                onChange={(e) => onRemarkChange(e.target.value)}
                placeholder="Post an update or note..."
                className="flex-1 text-body-md"
              />
              <Button type="submit" size="sm" disabled={!remarkInput.trim() || busy}>
                <Send className="w-3.5 h-3.5" />
              </Button>
            </div>
          </form>

          {/* Recent Activity */}
          <div className="space-y-gutter-sm">
            <h3 className="font-label text-label-md text-on-surface">Activity Timeline</h3>
            {activities.length === 0 ? (
              <p className="font-body text-body-sm text-outline">
                Click a row or visit Full Details to view full timeline.
              </p>
            ) : (
              <ul className="space-y-gutter-sm border-l border-outline-variant ml-2 pl-gutter-md">
                {activities.slice(0, 6).map((a) => (
                  <li key={a.id} className="text-body-sm">
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-label text-label-sm text-on-surface">
                        {a.actorName}
                      </span>
                      <span className="text-outline tabular-nums">
                        {formatRelativeTime(a.createdAt)}
                      </span>
                    </div>
                    <p className="text-on-surface-variant">{a.note}</p>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </div>
      </aside>
    </>
  );
}
