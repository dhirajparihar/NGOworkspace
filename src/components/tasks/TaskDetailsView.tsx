'use client';

import React, { useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import * as Tabs from '@radix-ui/react-tabs';
import {
  Archive,
  ArrowLeft,
  ArrowLeftRight,
  CheckCircle2,
  Copy,
  Edit,
  FileText,
  Hand,
  Lock,
  LogOut,
  Plus,
  RotateCcw,
  Send,
  Trash2,
  X,
} from 'lucide-react';
import { Button } from '@/components/ui/Button';
import { PriorityIndicator, StatusBadge } from '@/components/ui/Badge';
import { Input, Select } from '@/components/ui/FormControls';
import { useToast } from '@/components/ui/Toast';
import { TaskDetailsModals } from './TaskDetailsModals';
import { WhatsAppIcon } from '@/components/ui/WhatsAppIcon';
import { DocumentLinkDTO, DocumentLinksSection } from '@/components/documents/DocumentLinksSection';
import { PaymentRecordDTO } from '@/lib/payments/payment-helpers';
import { TaskPaymentsSection } from '@/components/payments/TaskPaymentsSection';
import { BillingProfileDTO, DEFAULT_BILLING_PROFILE } from '@/lib/billing/billing-types';
import {
  buildWhatsAppDocsUrl,
  cn,
  formatDate,
  formatInr,
  formatRelativeTime,
  formatRequiredDocsMessage,
  getInitials,
} from '@/lib/utils';
import { fetchJson } from '@/lib/fetch-json';
import { getDueUrgency, toIstDateKey } from '@/lib/tasks/task-workspace-helpers';
import {
  TASK_PRIORITIES,
  TASK_PRIORITY_LABELS,
  TASK_STATUS_LABELS,
  TaskPriority,
  TaskStatus,
  UserRole,
} from '@/models/constants';

export interface ChecklistItemDTO {
  id: string;
  label: string;
  sortOrder: number;
  isVerified: boolean;
  verifiedByName: string | null;
}

export interface TaskDetailFullDTO {
  id: string;
  code: string;
  description: string;
  clientId: string;
  clientName: string;
  clientPhone?: string;
  serviceName: string;
  servicePrice?: number | null;
  serviceDurationDays?: number | null;
  serviceRequiredDocuments?: string[];
  ownerId: string | null;
  ownerName: string | null;
  createdByName: string;
  lastUpdatedByName: string;
  status: TaskStatus;
  priority: TaskPriority;
  progressPercent: number;
  dueDate: string;
  createdAt: string;
  lastUpdatedAt: string;
  latestProgressNote: string;
  latestHandoverNote: {
    authorName: string;
    note: string;
    releasedAt: string;
  } | null;
  checklist: ChecklistItemDTO[];
}

export interface ActivityDTO {
  id: string;
  actorName: string;
  actorRoleSnapshot: 'Current Owner' | 'Previous Contributor' | 'Admin' | 'Client Portal';
  actionType: string;
  note: string;
  createdAt: string;
}

export type DocumentDTO = DocumentLinkDTO;

export function TaskDetailsView({
  initialTask,
  initialActivities,
  initialDocuments,
  initialClientDocuments = [],
  initialPayments = [],
  billingProfile = DEFAULT_BILLING_PROFILE,
  teammates,
  currentUser,
  requireHandoverNote,
  allowEmployeeTransfer: _allowEmployeeTransfer,
}: {
  initialTask: TaskDetailFullDTO;
  initialActivities: ActivityDTO[];
  initialDocuments: DocumentDTO[];
  initialClientDocuments?: DocumentDTO[];
  initialPayments?: PaymentRecordDTO[];
  billingProfile?: BillingProfileDTO;
  teammates: Array<{ id: string; name: string }>;
  currentUser: { id: string; name: string; role: UserRole };
  requireHandoverNote: boolean;
  allowEmployeeTransfer: boolean;
}) {
  void _allowEmployeeTransfer;
  const router = useRouter();
  const { showToast } = useToast();

  const [task, setTask] = useState<TaskDetailFullDTO>(initialTask);
  const [activities, setActivities] = useState<ActivityDTO[]>(initialActivities);
  const [documents, setDocuments] = useState<DocumentDTO[]>(initialDocuments);
  const [clientDocuments, setClientDocuments] = useState<DocumentDTO[]>(initialClientDocuments);
  const [busy, setBusy] = useState(false);
  const [pendingChecklistId, setPendingChecklistId] = useState<string | null>(null);

  useEffect(() => {
    setTask(initialTask);
  }, [initialTask]);
  useEffect(() => {
    setActivities(initialActivities);
  }, [initialActivities]);
  useEffect(() => {
    setDocuments(initialDocuments);
  }, [initialDocuments]);
  useEffect(() => {
    setClientDocuments(initialClientDocuments);
  }, [initialClientDocuments]);

  // Modals (Release & Reassign) + Inline Progress & Task Editor
  const [releaseOpen, setReleaseOpen] = useState(false);
  const [handoverNote, setHandoverNote] = useState('');
  const [handoverError, setHandoverError] = useState('');

  const [progressPercent, setProgressPercent] = useState(task.progressPercent);
  const [progressNote, setProgressNote] = useState('');
  const progressSectionRef = useRef<HTMLDivElement | null>(null);

  const [isEditingTask, setIsEditingTask] = useState(false);
  const [savingTaskEdit, setSavingTaskEdit] = useState(false);
  const [editDraft, setEditDraft] = useState<{
    description: string;
    priority: TaskPriority;
    dueDate: string;
    checklistSteps: Array<{ id?: string; label: string; isVerified: boolean }>;
  }>(() => ({
    description: task.description,
    priority: task.priority,
    dueDate: toIstDateKey(task.dueDate),
    checklistSteps: task.checklist.map((c) => ({
      id: c.id,
      label: c.label,
      isVerified: c.isVerified,
    })),
  }));
  const [newStepLabel, setNewStepLabel] = useState('');

  const [reassignOpen, setReassignOpen] = useState(false);
  const [targetOwnerId, setTargetOwnerId] = useState(task.ownerId || '');
  const [reassignNote, setReassignNote] = useState('');

  useEffect(() => {
    if (releaseOpen) {
      setHandoverNote('');
      setHandoverError('');
    }
  }, [releaseOpen]);

  useEffect(() => {
    setProgressPercent(task.progressPercent);
  }, [task.progressPercent]);

  useEffect(() => {
    if (reassignOpen) {
      setTargetOwnerId(task.ownerId || '');
      setReassignNote('');
    }
  }, [reassignOpen, task.ownerId]);

  const [remarkInput, setRemarkInput] = useState('');

  const isAdmin = currentUser.role === 'ADMIN';
  const isPool = !task.ownerId && (task.status === 'AVAILABLE' || task.status === 'RELEASED');
  const canEdit = true;
  const isCompleted = task.status === 'COMPLETED' || task.status === 'ARCHIVED';
  const isOverdue = getDueUrgency(task.dueDate, task.status).tone === 'overdue';

  const verifiedCount = task.checklist.filter((c) => c.isVerified).length;
  const totalChecklist = task.checklist.length;
  const checklistGateOpen = totalChecklist === 0 || verifiedCount === totalChecklist;

  async function refreshTask() {
    try {
      const data = await fetchJson(`/api/tasks/${task.id}`, undefined, 'Unable to refresh task.');
      if (data.task) setTask(data.task);
      if (data.activities) setActivities(data.activities);
      if (data.documents) setDocuments(data.documents);
      if (data.clientDocuments) setClientDocuments(data.clientDocuments);
    } catch {
      // Fall back to RSC refresh below.
    }
    router.refresh();
  }

  async function handlePickUp() {
    setBusy(true);
    try {
      await fetchJson(
        `/api/tasks/${task.id}/pickup`,
        { method: 'POST' },
        'Unable to pick up task.'
      );
      showToast(`Picked up ${task.code}. Work history preserved.`);
      await refreshTask();
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Unable to pick up task.', 'error');
    } finally {
      setBusy(false);
    }
  }

  async function handleRelease(e: React.FormEvent) {
    e.preventDefault();
    if (requireHandoverNote && !handoverNote.trim()) {
      setHandoverError('A handover note is required before releasing this task.');
      return;
    }
    setHandoverError('');
    setBusy(true);
    try {
      await fetchJson(
        `/api/tasks/${task.id}/release`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ handoverNote: handoverNote.trim() }),
        },
        'Unable to release task.'
      );
      setReleaseOpen(false);
      setHandoverNote('');
      showToast(`${task.code} released to Open Pool with handover note.`);
      await refreshTask();
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Unable to release task.', 'error');
    } finally {
      setBusy(false);
    }
  }

  async function handleStatusChange(nextStatus: TaskStatus) {
    setBusy(true);
    try {
      const data = await fetchJson<{ task?: { status?: TaskStatus } }>(
        `/api/tasks/${task.id}`,
        {
          method: 'PATCH',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ status: nextStatus }),
        },
        'Status update failed.'
      );
      showToast(
        data.task?.status === 'PENDING_APPROVAL'
          ? 'Submitted for admin approval.'
          : 'Task status updated.'
      );
      await refreshTask();
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Status update failed.', 'error');
    } finally {
      setBusy(false);
    }
  }

  async function handleToggleChecklist(item: ChecklistItemDTO) {
    if (!canEdit || pendingChecklistId === item.id) return;
    const prevTask = task;
    const nextVal = !item.isVerified;
    setPendingChecklistId(item.id);
    setTask((prev) => ({
      ...prev,
      checklist: prev.checklist.map((c) =>
        c.id === item.id ? { ...c, isVerified: nextVal } : c
      ),
    }));
    try {
      await fetchJson(
        `/api/tasks/${task.id}/checklist`,
        {
          method: 'PATCH',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ itemId: item.id, isVerified: nextVal }),
        },
        'Unable to update checklist.'
      );
      await refreshTask();
    } catch (err) {
      setTask(prevTask);
      showToast(err instanceof Error ? err.message : 'Unable to update checklist.', 'error');
    } finally {
      setPendingChecklistId(null);
    }
  }

  async function handleProgressSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!progressNote.trim()) return;
    setBusy(true);
    try {
      await fetchJson(
        `/api/tasks/${task.id}/progress`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ progressPercent, note: progressNote.trim() }),
        },
        'Failed to save progress.'
      );
      setProgressNote('');
      showToast('Progress update saved.');
      await refreshTask();
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Failed to save progress.', 'error');
    } finally {
      setBusy(false);
    }
  }

  function startInlineTaskEdit() {
    setEditDraft({
      description: task.description,
      priority: task.priority,
      dueDate: toIstDateKey(task.dueDate),
      checklistSteps: task.checklist.map((c) => ({
        id: c.id,
        label: c.label,
        isVerified: c.isVerified,
      })),
    });
    setNewStepLabel('');
    setIsEditingTask(true);
  }

  function addInlineChecklistStep() {
    const label = newStepLabel.trim();
    if (!label) return;
    setEditDraft((prev) => ({
      ...prev,
      checklistSteps: [...prev.checklistSteps, { label, isVerified: false }],
    }));
    setNewStepLabel('');
  }

  async function handleSaveInlineTaskEdit(e?: React.FormEvent) {
    if (e) e.preventDefault();
    if (!editDraft.dueDate) {
      showToast('Due date is required.', 'error');
      return;
    }
    const cleanedSteps = editDraft.checklistSteps
      .map((s) => ({ ...s, label: s.label.trim() }))
      .filter((s) => s.label.length > 0);

    setSavingTaskEdit(true);
    try {
      await fetchJson(
        `/api/tasks/${task.id}`,
        {
          method: 'PATCH',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            description: editDraft.description.trim(),
            priority: editDraft.priority,
            dueDate: editDraft.dueDate,
            checklistSteps: cleanedSteps.map((s) => ({
              id: s.id,
              label: s.label,
              isVerified: s.isVerified,
            })),
          }),
        },
        'Unable to save task changes.'
      );
      setIsEditingTask(false);
      showToast('Task updated.');
      await refreshTask();
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Unable to save task changes.', 'error');
    } finally {
      setSavingTaskEdit(false);
    }
  }

  async function handleReassignSubmit(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    try {
      await fetchJson(
        `/api/tasks/${task.id}/reassign`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            ownerId: targetOwnerId || null,
            note: reassignNote.trim(),
          }),
        },
        'Unable to reassign task.'
      );
      setReassignOpen(false);
      setReassignNote('');
      showToast('Task ownership updated.');
      await refreshTask();
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Unable to reassign task.', 'error');
    } finally {
      setBusy(false);
    }
  }

  async function handleAddRemark(e: React.FormEvent) {
    e.preventDefault();
    if (!remarkInput.trim()) return;
    setBusy(true);
    try {
      await fetchJson(
        `/api/tasks/${task.id}/remarks`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ note: remarkInput.trim() }),
        },
        'Unable to post remark.'
      );
      setRemarkInput('');
      showToast('Remark posted to timeline.');
      await refreshTask();
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Unable to post remark.', 'error');
    } finally {
      setBusy(false);
    }
  }

  return (
    <>
      <header className="sticky top-0 z-20 min-h-[52px] px-gutter-lg lg:px-gutter-xl py-gutter-sm border-b border-outline-variant bg-surface flex flex-wrap items-center justify-between gap-gutter-md shrink-0">
        <nav aria-label="Breadcrumb" className="flex items-center gap-gutter-sm min-w-0">
          <Link
            href={isAdmin ? '/admin/tasks' : '/workspace/tasks'}
            className="inline-flex items-center gap-gutter-xs font-label text-label-lg text-on-surface-variant hover:text-on-surface"
          >
            <ArrowLeft className="w-4 h-4" />
            <span>Tasks</span>
          </Link>
          <span className="text-outline">/</span>
          <span className="font-mono text-mono-sm text-on-surface">{task.code}</span>
        </nav>

        {canEdit && !isCompleted && (
          <div className="flex items-center gap-gutter-sm">
            <Select
              controlSize="sm"
              className="w-auto"
              aria-label="Update task status"
              value={task.status}
              disabled={busy}
              onChange={(e) => handleStatusChange(e.target.value as TaskStatus)}
            >
              {['AVAILABLE', 'RELEASED', 'PENDING_APPROVAL'].includes(task.status) && (
                <option value={task.status} disabled>
                  {TASK_STATUS_LABELS[task.status]}
                </option>
              )}
              <option value="IN_PROGRESS">In Progress</option>
              <option value="AWAITING_CLIENT">Awaiting Client</option>
              <option value="COMPLETED" disabled={!checklistGateOpen}>
                Completed {!checklistGateOpen ? '(Verify checklist)' : ''}
              </option>
              <option value="ARCHIVED">Archived</option>
            </Select>
          </div>
        )}
      </header>

      <main className="flex-1 p-gutter-lg lg:p-gutter-xl space-y-gutter-xl overflow-y-auto">
        {/* Header Card */}
        <section className="rounded-lg border border-outline-variant bg-surface p-gutter-lg lg:p-gutter-xl space-y-gutter-lg">
          <div className="flex flex-col lg:flex-row lg:items-start lg:justify-between gap-gutter-lg">
            <div className="space-y-gutter-sm min-w-0 flex-1">
              <div className="flex flex-wrap items-center gap-gutter-sm">
                <span className="px-gutter-sm py-0.5 rounded bg-surface-container border border-outline-variant font-mono text-mono-sm text-on-surface">
                  {task.code}
                </span>
                <StatusBadge status={task.status} isOverdue={isOverdue} />
                {isEditingTask ? (
                  <select
                    aria-label="Task priority"
                    value={editDraft.priority}
                    onChange={(e) =>
                      setEditDraft((prev) => ({
                        ...prev,
                        priority: e.target.value as TaskPriority,
                      }))
                    }
                    className="rounded border border-outline-variant bg-surface px-2 py-0.5 font-label text-label-sm text-on-surface focus:border-primary focus:outline-none"
                  >
                    {TASK_PRIORITIES.map((p) => (
                      <option key={p} value={p}>
                        {TASK_PRIORITY_LABELS[p]}
                      </option>
                    ))}
                  </select>
                ) : (
                  <PriorityIndicator priority={task.priority} />
                )}
              </div>
              <h1 className="font-headline text-headline-lg text-on-surface">{task.serviceName}</h1>
              <p className="font-body text-body-md text-on-surface-variant">{task.clientName}</p>
            </div>

            {/* Role & Ownership Actions */}
            <div className="flex flex-wrap items-center gap-gutter-sm shrink-0">
              {isPool && !isCompleted && (
                <Button onClick={handlePickUp} loading={busy}>
                  <Hand className="w-4 h-4" />
                  <span>{task.latestHandoverNote ? 'Pick Up & Continue' : 'Pick Task'}</span>
                </Button>
              )}

              {canEdit && !isCompleted && (
                <>
                  {isEditingTask ? (
                    <>
                      <Button
                        type="button"
                        variant="secondary"
                        onClick={() => setIsEditingTask(false)}
                        disabled={savingTaskEdit}
                      >
                        <X className="w-4 h-4" />
                        <span>Cancel Edit</span>
                      </Button>
                      <Button
                        type="button"
                        loading={savingTaskEdit}
                        onClick={() => handleSaveInlineTaskEdit()}
                      >
                        <CheckCircle2 className="w-4 h-4" />
                        <span>Save Task</span>
                      </Button>
                    </>
                  ) : (
                    <>
                      {task.ownerId && (
                        <Button
                          variant="secondary"
                          onClick={() => setReleaseOpen(true)}
                          className="text-error border-outline-variant hover:bg-error-container/40"
                        >
                          <LogOut className="w-4 h-4" />
                          <span>Release Task</span>
                        </Button>
                      )}

                      <Button variant="secondary" onClick={() => setReassignOpen(true)}>
                        <ArrowLeftRight className="w-4 h-4" />
                        <span>Assign / Reassign</span>
                      </Button>

                      <Button variant="secondary" onClick={startInlineTaskEdit}>
                        <Edit className="w-4 h-4" />
                        <span>Edit Task</span>
                      </Button>
                    </>
                  )}
                </>
              )}

              {canEdit && isCompleted && (
                <>
                  <Button
                    variant="secondary"
                    loading={busy}
                    onClick={() => handleStatusChange('IN_PROGRESS')}
                  >
                    <RotateCcw className="w-4 h-4" />
                    <span>{task.status === 'ARCHIVED' ? 'Restore Task' : 'Reopen Task'}</span>
                  </Button>
                  {task.status === 'COMPLETED' && (
                    <Button
                      variant="secondary"
                      loading={busy}
                      onClick={() => handleStatusChange('ARCHIVED')}
                    >
                      <Archive className="w-4 h-4" />
                      <span>Archive</span>
                    </Button>
                  )}
                </>
              )}

              {!isPool && !canEdit && task.ownerName && (
                <span className="inline-flex items-center gap-gutter-xs px-gutter-md py-1.5 rounded border border-outline-variant bg-surface-container-low font-label text-label-md text-on-surface-variant">
                  <Lock className="w-3.5 h-3.5" />
                  <span>Owned by {task.ownerName} · Pickup unavailable</span>
                </span>
              )}
            </div>
          </div>

          {/* Metadata Strip */}
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-gutter-lg pt-gutter-lg border-t border-outline-variant">
            <div className="space-y-gutter-xs">
              <span className="block font-label text-label-sm text-outline uppercase">
                NGO / Client
              </span>
              <Link
                href={isAdmin ? `/admin/clients/${task.clientId}` : `/workspace/clients/${task.clientId}`}
                className="block font-label text-label-lg text-primary hover:underline"
              >
                {task.clientName}
              </Link>
            </div>
            <div className="space-y-gutter-xs">
              <span className="block font-label text-label-sm text-outline uppercase">
                Service Category
              </span>
              <span className="block font-label text-label-lg text-on-surface">
                {task.serviceName}
              </span>
              {(task.servicePrice !== null && task.servicePrice !== undefined) ||
              task.serviceDurationDays ? (
                <span className="block font-body text-body-sm text-on-surface-variant tabular-nums">
                  {task.servicePrice !== null && task.servicePrice !== undefined
                    ? `Fee: ${formatInr(task.servicePrice)}`
                    : ''}
                  {task.servicePrice !== null &&
                  task.servicePrice !== undefined &&
                  task.serviceDurationDays
                    ? ' · '
                    : ''}
                  {task.serviceDurationDays
                    ? `${task.serviceDurationDays} day${task.serviceDurationDays === 1 ? '' : 's'}`
                    : ''}
                </span>
              ) : null}
            </div>
            <div className="space-y-gutter-xs">
              <span className="block font-label text-label-sm text-outline uppercase">
                Due Date
              </span>
              {isEditingTask ? (
                <input
                  type="date"
                  aria-label="Task due date"
                  value={editDraft.dueDate}
                  onChange={(e) =>
                    setEditDraft((prev) => ({ ...prev, dueDate: e.target.value }))
                  }
                  className="rounded border border-outline-variant bg-surface px-2 py-1 font-body text-body-md text-on-surface tabular-nums focus:border-primary focus:outline-none"
                />
              ) : (
                <span
                  className={cn(
                    'block font-label text-label-lg tabular-nums',
                    isOverdue ? 'text-error' : 'text-on-surface'
                  )}
                >
                  {formatDate(task.dueDate)}
                </span>
              )}
            </div>
            <div className="space-y-gutter-xs">
              <span className="block font-label text-label-sm text-outline uppercase">
                Current Owner
              </span>
              {task.ownerName ? (
                <div className="flex items-center gap-gutter-xs">
                  <span className="w-5 h-5 rounded-full bg-primary-container text-on-primary-container inline-flex items-center justify-center font-label text-label-sm">
                    {getInitials(task.ownerName)}
                  </span>
                  <span className="font-label text-label-lg text-on-surface">
                    {task.ownerName}
                  </span>
                </div>
              ) : (
                <span className="inline-flex items-center px-gutter-sm py-0.5 rounded-full bg-warning-container text-on-warning-container font-label text-label-md">
                  Available to Pick
                </span>
              )}
            </div>
          </div>
        </section>

        {/* Tabs */}
        <Tabs.Root defaultValue="overview" className="space-y-gutter-lg">
          <Tabs.List className="flex items-center gap-gutter-lg border-b border-outline-variant">
            <Tabs.Trigger
              value="overview"
              className="pb-gutter-md border-b-2 border-transparent data-[state=active]:border-primary data-[state=active]:text-primary text-on-surface-variant hover:text-on-surface font-label text-label-lg"
            >
              Overview
            </Tabs.Trigger>
            <Tabs.Trigger
              value="activity"
              className="pb-gutter-md border-b-2 border-transparent data-[state=active]:border-primary data-[state=active]:text-primary text-on-surface-variant hover:text-on-surface font-label text-label-lg inline-flex items-center gap-gutter-xs"
            >
              <span>Activity &amp; History</span>
              <span className="px-1.5 py-0.5 rounded-full bg-surface-container text-on-surface-variant font-label text-label-sm tabular-nums">
                {activities.length}
              </span>
            </Tabs.Trigger>
            <Tabs.Trigger
              value="documents"
              className="pb-gutter-md border-b-2 border-transparent data-[state=active]:border-primary data-[state=active]:text-primary text-on-surface-variant hover:text-on-surface font-label text-label-lg inline-flex items-center gap-gutter-xs"
            >
              <span>Documents</span>
              <span className="px-1.5 py-0.5 rounded-full bg-surface-container text-on-surface-variant font-label text-label-sm tabular-nums">
                {documents.length + clientDocuments.length}
              </span>
            </Tabs.Trigger>
          </Tabs.List>

          {/* OVERVIEW TAB */}
          <Tabs.Content
            value="overview"
            className="grid grid-cols-1 lg:grid-cols-3 gap-gutter-lg items-start"
          >
            <div className="lg:col-span-2 space-y-gutter-lg">
              <div className="rounded-lg border border-outline-variant bg-surface p-gutter-lg space-y-gutter-md">
                <div className="flex items-center justify-between gap-2">
                  <h2 className="font-headline text-headline-sm text-on-surface">
                    Task Description &amp; Instructions
                  </h2>
                  {canEdit && !isCompleted && !isEditingTask && (
                    <button
                      type="button"
                      onClick={startInlineTaskEdit}
                      className="inline-flex items-center gap-1 font-label text-label-sm text-primary hover:underline"
                    >
                      <Edit className="w-3.5 h-3.5" aria-hidden="true" />
                      <span>Edit</span>
                    </button>
                  )}
                </div>
                {isEditingTask ? (
                  <textarea
                    rows={3}
                    value={editDraft.description}
                    onChange={(e) =>
                      setEditDraft((prev) => ({ ...prev, description: e.target.value }))
                    }
                    placeholder="Add background notes or instructions for this deliverable..."
                    className="w-full rounded border border-outline-variant bg-surface px-gutter-md py-2 font-body text-body-md text-on-surface focus:border-primary focus:outline-none"
                  />
                ) : (
                  <p className="font-body text-body-md text-on-surface-variant whitespace-pre-line">
                    {task.description || 'No additional written instructions provided.'}
                  </p>
                )}
              </div>

              {/* Current Progress (Inline No-Modal Update) */}
              <div
                ref={progressSectionRef}
                className="rounded-lg border border-outline-variant bg-surface p-gutter-lg space-y-gutter-md"
              >
                <div className="flex items-center justify-between">
                  <h2 className="font-headline text-headline-sm text-on-surface">
                    Current Progress
                  </h2>
                  <span className="font-label text-label-lg text-primary tabular-nums">
                    {task.progressPercent}% Complete
                  </span>
                </div>
                <div className="w-full h-2 rounded-full bg-surface-container overflow-hidden">
                  <div
                    className="h-full bg-primary rounded-full transition-all"
                    style={{ width: `${task.progressPercent}%` }}
                  />
                </div>
                {task.latestProgressNote && (
                  <div className="rounded p-gutter-md bg-surface-container-low border border-outline-variant space-y-gutter-xs">
                    <span className="font-label text-label-md text-on-surface block">
                      Latest Progress Update
                    </span>
                    <p className="font-body text-body-md text-on-surface-variant">
                      {task.latestProgressNote}
                    </p>
                  </div>
                )}

                {canEdit && !isCompleted && (
                  <form
                    onSubmit={handleProgressSubmit}
                    className="pt-gutter-sm border-t border-outline-variant space-y-2"
                  >
                    <div className="flex flex-wrap items-center gap-gutter-sm">
                      <label
                        htmlFor="inline-progress-pct"
                        className="font-label text-label-sm text-on-surface-variant whitespace-nowrap"
                      >
                        Progress %
                      </label>
                      <input
                        type="range"
                        min={0}
                        max={100}
                        step={5}
                        value={progressPercent}
                        onChange={(e) => setProgressPercent(Number(e.target.value))}
                        aria-label="Progress slider"
                        className="w-28 sm:w-36 accent-primary cursor-pointer"
                      />
                      <Input
                        id="inline-progress-pct"
                        controlSize="sm"
                        type="number"
                        min={0}
                        max={100}
                        value={progressPercent}
                        onChange={(e) =>
                          setProgressPercent(
                            Math.min(100, Math.max(0, Number(e.target.value) || 0))
                          )
                        }
                        className="w-20 tabular-nums"
                      />
                      <Input
                        controlSize="sm"
                        type="text"
                        required
                        value={progressNote}
                        onChange={(e) => setProgressNote(e.target.value)}
                        placeholder="Update note (e.g. Filed Form 10A on portal)..."
                        aria-label="Progress update note"
                        className="flex-1 min-w-[200px]"
                      />
                      <Button
                        type="submit"
                        size="sm"
                        loading={busy}
                        disabled={!progressNote.trim()}
                      >
                        Save Progress
                      </Button>
                    </div>
                  </form>
                )}
              </div>

              {task.serviceRequiredDocuments && task.serviceRequiredDocuments.length > 0 && (
                <div className="rounded-lg border border-outline-variant bg-surface p-gutter-lg space-y-gutter-sm">
                  <div className="flex flex-wrap items-center justify-between gap-gutter-sm">
                    <div className="flex items-center gap-1.5">
                      <FileText className="w-4 h-4 text-primary" aria-hidden="true" />
                      <h2 className="font-headline text-headline-sm text-on-surface">
                        Required Client Documents ({task.serviceRequiredDocuments.length})
                      </h2>
                    </div>
                    <div className="flex flex-wrap items-center gap-gutter-xs">
                      <a
                        href={
                          buildWhatsAppDocsUrl({
                            phone: task.clientPhone,
                            clientName: task.clientName,
                            serviceName: task.serviceName,
                            docs: task.serviceRequiredDocuments || [],
                          }).url
                        }
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded border border-success bg-success-container text-on-success-container hover:bg-success hover:text-on-success font-label text-label-md transition-colors"
                      >
                        <WhatsAppIcon className="w-3.5 h-3.5" />
                        <span>WhatsApp Docs</span>
                      </a>
                      <Button
                        type="button"
                        variant="secondary"
                        size="sm"
                        onClick={async () => {
                          await navigator.clipboard.writeText(
                            formatRequiredDocsMessage(
                              task.serviceName,
                              task.serviceRequiredDocuments || []
                            )
                          );
                          showToast('Required documents list copied to clipboard.');
                        }}
                      >
                        <Copy className="w-3.5 h-3.5" aria-hidden="true" />
                        <span>Copy Docs List</span>
                      </Button>
                    </div>
                  </div>
                  <ol className="divide-y divide-outline-variant border border-outline-variant rounded">
                    {task.serviceRequiredDocuments.map((doc, idx) => (
                      <li
                        key={idx}
                        className="px-gutter-md py-1.5 flex items-start gap-2 font-body text-body-md text-on-surface"
                      >
                        <span className="font-mono text-mono-sm text-outline mt-0.5">
                          {idx + 1}.
                        </span>
                        <span>{doc}</span>
                      </li>
                    ))}
                  </ol>
                </div>
              )}

              {/* Document Checklist & Sign-Off Gate */}
              <div className="rounded-lg border border-outline-variant bg-surface p-gutter-lg space-y-gutter-md">
                <div className="flex flex-wrap items-center justify-between gap-gutter-sm">
                  <div>
                    <h2 className="font-headline text-headline-sm text-on-surface">
                      Document Checklist &amp; Sign-Off Gate
                    </h2>
                    <p className="font-body text-body-sm text-on-surface-variant">
                      All required compliance items must be verified before marking this task
                      completed.
                    </p>
                  </div>
                  {totalChecklist > 0 && (
                    <span
                      className={cn(
                        'inline-flex items-center px-gutter-sm py-0.5 rounded-full font-label text-label-sm tabular-nums',
                        checklistGateOpen
                          ? 'bg-success-container text-on-success-container'
                          : 'bg-warning-container text-on-warning-container'
                      )}
                    >
                      {verifiedCount} of {totalChecklist} verified
                    </span>
                  )}
                </div>

                {isEditingTask ? (
                  <div className="space-y-gutter-sm">
                    {editDraft.checklistSteps.length === 0 ? (
                      <p className="font-body text-body-sm text-on-surface-variant">
                        No checklist steps yet. Add one below.
                      </p>
                    ) : (
                      <ul className="space-y-1.5">
                        {editDraft.checklistSteps.map((step, idx) => (
                          <li key={step.id || `new-${idx}`} className="flex items-center gap-2">
                            <span className="font-mono text-mono-sm text-outline w-5 text-right shrink-0">
                              {idx + 1}.
                            </span>
                            <input
                              type="text"
                              value={step.label}
                              onChange={(e) => {
                                const val = e.target.value;
                                setEditDraft((prev) => ({
                                  ...prev,
                                  checklistSteps: prev.checklistSteps.map((s, i) =>
                                    i === idx ? { ...s, label: val } : s
                                  ),
                                }));
                              }}
                              className="flex-1 rounded border border-outline-variant bg-surface px-gutter-sm py-1 font-body text-body-md text-on-surface focus:border-primary focus:outline-none"
                            />
                            <button
                              type="button"
                              aria-label="Remove checklist step"
                              onClick={() =>
                                setEditDraft((prev) => ({
                                  ...prev,
                                  checklistSteps: prev.checklistSteps.filter((_, i) => i !== idx),
                                }))
                              }
                              className="p-1.5 rounded text-on-surface-variant hover:text-error hover:bg-error-container/30"
                            >
                              <Trash2 className="w-4 h-4" />
                            </button>
                          </li>
                        ))}
                      </ul>
                    )}

                    <div className="flex items-center gap-2 pt-1">
                      <input
                        type="text"
                        value={newStepLabel}
                        onChange={(e) => setNewStepLabel(e.target.value)}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter') {
                            e.preventDefault();
                            addInlineChecklistStep();
                          }
                        }}
                        placeholder="Add checklist step..."
                        className="flex-1 rounded border border-outline-variant bg-surface px-gutter-sm py-1 font-body text-body-md text-on-surface focus:border-primary focus:outline-none"
                      />
                      <Button
                        type="button"
                        variant="secondary"
                        size="sm"
                        onClick={addInlineChecklistStep}
                        disabled={!newStepLabel.trim()}
                      >
                        <Plus className="w-3.5 h-3.5" />
                        <span>Add Step</span>
                      </Button>
                    </div>

                    <div className="flex justify-end gap-gutter-sm pt-2 border-t border-outline-variant">
                      <Button
                        type="button"
                        variant="secondary"
                        size="sm"
                        onClick={() => setIsEditingTask(false)}
                        disabled={savingTaskEdit}
                      >
                        Cancel
                      </Button>
                      <Button
                        type="button"
                        size="sm"
                        loading={savingTaskEdit}
                        onClick={() => handleSaveInlineTaskEdit()}
                      >
                        Save Changes
                      </Button>
                    </div>
                  </div>
                ) : totalChecklist > 0 ? (
                  <ul className="divide-y divide-outline-variant border border-outline-variant rounded">
                    {task.checklist.map((item) => (
                      <li
                        key={item.id}
                        className={cn(
                          'px-gutter-md py-gutter-sm flex items-center justify-between gap-gutter-sm',
                          !item.isVerified && 'bg-warning-container/15'
                        )}
                      >
                        <label
                          className={cn(
                            'flex items-center gap-gutter-sm',
                            canEdit && !isCompleted ? 'cursor-pointer' : 'cursor-default'
                          )}
                        >
                          <input
                            type="checkbox"
                            checked={item.isVerified}
                            disabled={!canEdit || isCompleted || pendingChecklistId === item.id}
                            onChange={() => handleToggleChecklist(item)}
                            className="w-4 h-4 rounded border-outline-variant text-primary focus:ring-primary"
                          />
                          <span className="font-body text-body-md text-on-surface">
                            {item.label}
                          </span>
                        </label>
                        <span
                          className={cn(
                            'font-label text-label-sm',
                            item.isVerified ? 'text-success' : 'text-warning'
                          )}
                        >
                          {item.isVerified ? 'Verified' : 'Pending'}
                        </span>
                      </li>
                    ))}
                  </ul>
                ) : (
                  <p className="font-body text-body-sm text-on-surface-variant">
                    No checklist items configured. Ready for completion.
                  </p>
                )}

                {canEdit && !isCompleted && !isEditingTask && (
                  <div className="flex flex-wrap items-center justify-between gap-gutter-sm pt-gutter-xs">
                    <span className="inline-flex items-center gap-gutter-xs font-body text-body-sm text-on-surface-variant">
                      {checklistGateOpen ? (
                        <>
                          <CheckCircle2 className="w-4 h-4 text-success" />
                          <span>All checklist gates verified. Ready to complete.</span>
                        </>
                      ) : (
                        <>
                          <Lock className="w-4 h-4 text-warning" />
                          <span>
                            Sign-off locked: verify {totalChecklist - verifiedCount} remaining
                            item(s) to unlock completion.
                          </span>
                        </>
                      )}
                    </span>
                    <Button
                      disabled={!checklistGateOpen || busy}
                      onClick={() => handleStatusChange('COMPLETED')}
                    >
                      <CheckCircle2 className="w-4 h-4" />
                      <span>Mark Completed</span>
                    </Button>
                  </div>
                )}
              </div>
            </div>

            {/* Right Column: Ownership Continuity & Audit Metadata */}
            <div className="space-y-gutter-lg">
              <div className="rounded-lg border border-outline-variant bg-surface p-gutter-lg space-y-gutter-md">
                <h2 className="font-headline text-headline-sm text-on-surface">
                  Ownership &amp; Continuity
                </h2>
                <div className="space-y-gutter-md">
                  <div className="p-gutter-md rounded bg-surface-container-low border border-outline-variant space-y-gutter-xs">
                    <span className="block font-label text-label-sm text-outline uppercase">
                      Current Owner
                    </span>
                    {task.ownerName ? (
                      <div className="flex items-center justify-between">
                        <span className="font-label text-label-lg text-on-surface">
                          {task.ownerName}
                        </span>
                        <span
                          className={cn(
                            'px-gutter-sm py-0.5 rounded-full font-label text-label-sm',
                            task.status === 'COMPLETED'
                              ? 'bg-success-container text-on-success-container'
                              : task.status === 'ARCHIVED'
                                ? 'bg-surface-container text-outline'
                                : 'bg-info-container text-on-info-container'
                          )}
                        >
                          {task.status === 'COMPLETED'
                            ? 'Completed'
                            : task.status === 'ARCHIVED'
                              ? 'Archived'
                              : 'Active'}
                        </span>
                      </div>
                    ) : (
                      <span className="inline-flex items-center px-gutter-sm py-0.5 rounded-full bg-warning-container text-on-warning-container font-label text-label-md">
                        Available in Pool
                      </span>
                    )}
                  </div>

                  {task.latestHandoverNote && (
                    <div className="p-gutter-md rounded bg-surface border border-outline-variant space-y-gutter-xs">
                      <div className="flex items-center justify-between gap-gutter-sm">
                        <span className="font-label text-label-sm text-outline uppercase">
                          Previous Contributor
                        </span>
                        <span className="font-body text-body-sm text-outline tabular-nums">
                          {formatDate(task.latestHandoverNote.releasedAt)}
                        </span>
                      </div>
                      <p className="font-label text-label-md text-on-surface">
                        {task.latestHandoverNote.authorName}
                      </p>
                      <p className="font-body text-body-sm text-on-surface-variant">
                        Handover note: &ldquo;{task.latestHandoverNote.note}&rdquo;
                      </p>
                    </div>
                  )}
                </div>
              </div>

              <TaskPaymentsSection
                taskId={task.id}
                taskCode={task.code}
                clientId={task.clientId}
                clientName={task.clientName}
                serviceName={task.serviceName}
                servicePrice={task.servicePrice}
                taskDueDate={task.dueDate}
                initialPayments={initialPayments}
                billingProfile={billingProfile}
                isAdmin={isAdmin}
              />

              <div className="rounded-lg border border-outline-variant bg-surface p-gutter-lg space-y-gutter-md">
                <h2 className="font-headline text-headline-sm text-on-surface">Record Details</h2>
                <dl className="space-y-gutter-sm">
                  <div className="flex items-center justify-between py-gutter-xs border-b border-outline-variant">
                    <dt className="font-body text-body-sm text-on-surface-variant">Created by</dt>
                    <dd className="font-label text-label-md text-on-surface">
                      {task.createdByName}
                    </dd>
                  </div>
                  <div className="flex items-center justify-between py-gutter-xs border-b border-outline-variant">
                    <dt className="font-body text-body-sm text-on-surface-variant">Created date</dt>
                    <dd className="font-label text-label-md text-on-surface tabular-nums">
                      {formatDate(task.createdAt)}
                    </dd>
                  </div>
                  <div className="flex items-center justify-between py-gutter-xs border-b border-outline-variant">
                    <dt className="font-body text-body-sm text-on-surface-variant">
                      Last updated by
                    </dt>
                    <dd className="font-label text-label-md text-on-surface">
                      {task.lastUpdatedByName}
                    </dd>
                  </div>
                  <div className="flex items-center justify-between py-gutter-xs">
                    <dt className="font-body text-body-sm text-on-surface-variant">
                      Last updated date
                    </dt>
                    <dd className="font-label text-label-md text-on-surface tabular-nums">
                      {formatDate(task.lastUpdatedAt)}
                    </dd>
                  </div>
                </dl>
              </div>
            </div>
          </Tabs.Content>

          {/* ACTIVITY TAB */}
          <Tabs.Content value="activity" className="space-y-gutter-lg">
            <div className="rounded-lg border border-outline-variant bg-surface p-gutter-lg lg:p-gutter-xl space-y-gutter-lg">
              <div className="flex flex-wrap items-center justify-between gap-gutter-md pb-gutter-md border-b border-outline-variant">
                <div>
                  <h2 className="font-headline text-headline-sm text-on-surface">
                    Chronological Activity &amp; Handover Timeline
                  </h2>
                  <p className="font-body text-body-sm text-on-surface-variant">
                    Complete audit trail of ownership, progress updates, status changes, and
                    handovers.
                  </p>
                </div>
              </div>

              <form onSubmit={handleAddRemark} className="flex gap-gutter-sm">
                <Input
                  type="text"
                  value={remarkInput}
                  onChange={(e) => setRemarkInput(e.target.value)}
                  placeholder="Add an internal remark or follow-up note..."
                  className="flex-1"
                />
                <Button type="submit" variant="secondary" disabled={!remarkInput.trim() || busy}>
                  <Send className="w-3.5 h-3.5" />
                  <span>Post Remark</span>
                </Button>
              </form>

              <ol className="relative border-l border-outline-variant ml-3 space-y-gutter-lg pl-gutter-xl">
                {activities.map((a) => (
                  <li key={a.id} className="relative">
                    <span className="absolute -left-[25px] top-1.5 w-2.5 h-2.5 rounded-full bg-primary ring-4 ring-surface" />
                    <div className="flex flex-wrap items-center gap-gutter-sm">
                      <span className="font-label text-label-lg text-on-surface">
                        {a.actorName}
                      </span>
                      <span
                        className={cn(
                          'px-gutter-sm py-0.5 rounded-full font-label text-label-sm',
                          a.actorRoleSnapshot === 'Current Owner'
                            ? 'bg-info-container text-on-info-container'
                            : 'bg-surface-container text-on-surface-variant border border-outline-variant'
                        )}
                      >
                        {a.actorRoleSnapshot}
                      </span>
                      <span className="font-body text-body-sm text-outline tabular-nums">
                        {formatRelativeTime(a.createdAt)}
                      </span>
                    </div>
                    <p className="mt-1 font-body text-body-md text-on-surface-variant">{a.note}</p>
                  </li>
                ))}
              </ol>
            </div>
          </Tabs.Content>

          {/* DOCUMENTS TAB */}
          <Tabs.Content value="documents" className="space-y-gutter-lg">
            <DocumentLinksSection
              title="Task Document Links"
              subtitle="Document names and shared links (Google Drive, Docs, or any URL) for this deliverable."
              target={{ taskId: task.id }}
              documents={documents}
              onDocumentsChange={setDocuments}
              onMutated={refreshTask}
              emptyMessage="No task document links added yet. Add a document name and link above."
            />

            <DocumentLinksSection
              title={`Client Document Links · ${task.clientName}`}
              subtitle={`Shared document links attached directly to ${task.clientName} (visible and editable by Admin & Employees).`}
              target={{ clientId: task.clientId }}
              documents={clientDocuments}
              onDocumentsChange={setClientDocuments}
              onMutated={refreshTask}
              emptyMessage={`No client-level document links added for ${task.clientName} yet.`}
            />
          </Tabs.Content>
        </Tabs.Root>
      </main>

      <TaskDetailsModals
        taskCode={task.code}
        isAdmin={isAdmin}
        teammates={teammates}
        requireHandoverNote={requireHandoverNote}
        busy={busy}
        releaseOpen={releaseOpen}
        onReleaseOpenChange={setReleaseOpen}
        handoverNote={handoverNote}
        onHandoverNoteChange={setHandoverNote}
        handoverError={handoverError}
        onReleaseSubmit={handleRelease}
        reassignOpen={reassignOpen}
        onReassignOpenChange={setReassignOpen}
        targetOwnerId={targetOwnerId}
        onTargetOwnerChange={setTargetOwnerId}
        reassignNote={reassignNote}
        onReassignNoteChange={setReassignNote}
        onReassignSubmit={handleReassignSubmit}
      />
    </>
  );
}
