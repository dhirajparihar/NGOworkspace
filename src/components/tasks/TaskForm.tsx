'use client';

import React, { useCallback, useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { ArrowLeft, Clock, FileText, Plus, Trash2 } from 'lucide-react';
import { Button } from '@/components/ui/Button';
import { DraftBanner } from '@/components/ui/DraftBanner';
import { useToast } from '@/components/ui/Toast';
import { clearDraft, readDraft, writeDraft } from '@/lib/draft-storage';
import { QuickAddClientModal } from '@/components/clients/QuickAddClientModal';
import { CreatedClientDTO } from '@/components/clients/ClientCreateForm';
import {
  calculateDueDateFromDuration,
  formatInr,
  getEffectiveDurationDays,
} from '@/lib/utils';
import { TASK_PRIORITIES, TASK_PRIORITY_LABELS, TaskPriority } from '@/models/constants';

export interface SelectOptionDTO {
  id: string;
  label: string;
}

export interface ServiceOptionDTO {
  id: string;
  name: string;
  price?: number | null;
  durationDays?: number | null;
  requiredDocuments?: string[];
  defaultChecklistSteps: string[];
}

export interface TaskFormInitialData {
  id?: string;
  code?: string;
  title: string;
  description: string;
  clientId: string;
  serviceCategoryId: string;
  initialOwnerId: string;
  priority: TaskPriority;
  dueDate: string;
  checklistSteps: Array<{ id?: string; label: string; isVerified?: boolean }>;
}

export function TaskForm({
  mode,
  isAdmin = false,
  clients,
  services,
  owners,
  initialData,
  backHref,
}: {
  mode: 'create' | 'edit';
  isAdmin?: boolean;
  clients: SelectOptionDTO[];
  services: ServiceOptionDTO[];
  owners: SelectOptionDTO[];
  initialData: TaskFormInitialData;
  backHref: string;
}) {
  const router = useRouter();
  const { showToast } = useToast();

  const [title, setTitle] = useState(initialData.title);
  const [description, setDescription] = useState(initialData.description);
  const [clientOptions, setClientOptions] = useState<SelectOptionDTO[]>(clients);
  const [clientId, setClientId] = useState(initialData.clientId || clients[0]?.id || '');
  const [addClientOpen, setAddClientOpen] = useState(false);
  const [serviceCategoryId, setServiceCategoryId] = useState(
    initialData.serviceCategoryId || services[0]?.id || ''
  );
  const [initialOwnerId, setInitialOwnerId] = useState(initialData.initialOwnerId || '');
  const [priority, setPriority] = useState<TaskPriority>(initialData.priority);
  const [dueDate, setDueDate] = useState(initialData.dueDate);
  const [dueDateCustomized, setDueDateCustomized] = useState(mode === 'edit');
  const [steps, setSteps] = useState<Array<{ id?: string; label: string; isVerified?: boolean }>>(
    initialData.checklistSteps.length > 0
      ? initialData.checklistSteps
      : (services.find((s) => s.id === (initialData.serviceCategoryId || services[0]?.id))
          ?.defaultChecklistSteps || []
        ).map((label) => ({ label, isVerified: false }))
  );
  const [stepsCustomized, setStepsCustomized] = useState(initialData.checklistSteps.length > 0);
  const [saving, setSaving] = useState(false);

  const draftKey = 'ngo_draft:task:create';
  const draftReadyRef = useRef(false);
  const [restoredFromDraft, setRestoredFromDraft] = useState(false);
  const [draftSavedAt, setDraftSavedAt] = useState<number | null>(null);

  const resetCreateDefaults = useCallback(() => {
    const defSvcId = initialData.serviceCategoryId || services[0]?.id || '';
    const defSvc = services.find((s) => s.id === defSvcId);
    setTitle(initialData.title);
    setDescription(initialData.description);
    setClientId(initialData.clientId || clients[0]?.id || '');
    setServiceCategoryId(defSvcId);
    setInitialOwnerId(initialData.initialOwnerId || '');
    setPriority(initialData.priority);
    setDueDate(initialData.dueDate);
    setDueDateCustomized(false);
    setSteps(
      (defSvc?.defaultChecklistSteps || []).map((label) => ({ label, isVerified: false }))
    );
    setStepsCustomized(false);
  }, [initialData, clients, services]);

  useEffect(() => {
    if (mode !== 'create') return;
    const saved = readDraft<{
      title: string;
      description: string;
      clientId: string;
      serviceCategoryId: string;
      initialOwnerId: string;
      priority: TaskPriority;
      dueDate: string;
      steps: Array<{ label: string }>;
    }>(draftKey);
    if (saved) {
      setTitle(saved.data.title || '');
      setDescription(saved.data.description || '');
      if (saved.data.clientId) setClientId(saved.data.clientId);
      if (saved.data.serviceCategoryId) setServiceCategoryId(saved.data.serviceCategoryId);
      setInitialOwnerId(saved.data.initialOwnerId || '');
      if (saved.data.priority) setPriority(saved.data.priority);
      if (saved.data.dueDate) {
        setDueDate(saved.data.dueDate);
        setDueDateCustomized(true);
      }
      if (Array.isArray(saved.data.steps) && saved.data.steps.length > 0) {
        setSteps(saved.data.steps.map((s) => ({ label: s.label, isVerified: false })));
        setStepsCustomized(true);
      }
      setRestoredFromDraft(true);
      setDraftSavedAt(saved.savedAt);
    }
    draftReadyRef.current = true;
  }, [mode]);

  useEffect(() => {
    if (mode !== 'create' || !draftReadyRef.current) return;
    const hasInput =
      title.trim().length > 0 ||
      description.trim().length > 0 ||
      stepsCustomized ||
      dueDateCustomized ||
      initialOwnerId !== '';

    if (!hasInput) return;

    const timer = setTimeout(() => {
      const savedAt = writeDraft(draftKey, {
        title,
        description,
        clientId,
        serviceCategoryId,
        initialOwnerId,
        priority,
        dueDate,
        steps: steps.map((s) => ({ label: s.label })),
      });
      if (savedAt) setDraftSavedAt(savedAt);
    }, 350);

    return () => clearTimeout(timer);
  }, [
    mode,
    title,
    description,
    clientId,
    serviceCategoryId,
    initialOwnerId,
    priority,
    dueDate,
    steps,
    stepsCustomized,
    dueDateCustomized,
  ]);

  const selectedService = services.find((s) => s.id === serviceCategoryId) || null;

  function handleServiceChange(nextServiceId: string) {
    setServiceCategoryId(nextServiceId);
    const svc = services.find((s) => s.id === nextServiceId);
    if (!svc) return;
    if (mode === 'create' && !stepsCustomized) {
      setSteps(svc.defaultChecklistSteps.map((label) => ({ label, isVerified: false })));
    }
    if (mode === 'create' && !dueDateCustomized) {
      setDueDate(calculateDueDateFromDuration(svc.durationDays));
    }
  }

  function addStep() {
    setStepsCustomized(true);
    setSteps((prev) => [...prev, { label: '', isVerified: false }]);
  }

  function updateStep(index: number, label: string) {
    setStepsCustomized(true);
    setSteps((prev) => prev.map((s, i) => (i === index ? { ...s, label } : s)));
  }

  function removeStep(index: number) {
    setStepsCustomized(true);
    setSteps((prev) => prev.filter((_, i) => i !== index));
  }

  function handleClientCreated(created: CreatedClientDTO) {
    if (created.clientType === 'LEAD') {
      showToast(`${created.name} saved as Lead (only Clients appear in task selection).`);
      router.refresh();
      return;
    }
    setClientOptions((prev) => {
      if (prev.some((c) => c.id === created.id)) return prev;
      return [...prev, { id: created.id, label: created.name }].sort((a, b) =>
        a.label.localeCompare(b.label)
      );
    });
    setClientId(created.id);
    router.refresh();
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    const cleanedSteps = steps.filter((s) => s.label.trim().length > 0);
    if (!title.trim() || !clientId || !serviceCategoryId || !dueDate) {
      showToast('Please fill in title, NGO client, service, and due date.', 'error');
      return;
    }

    setSaving(true);
    try {
      if (mode === 'create') {
        const res = await fetch('/api/tasks', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            title: title.trim(),
            description: description.trim(),
            clientId,
            serviceCategoryId,
            initialOwnerId: initialOwnerId || null,
            priority,
            dueDate,
            checklistSteps: cleanedSteps.map((s) => s.label.trim()),
          }),
        });
        const data = await res.json();
        if (!res.ok) {
          showToast(data.error?.message || 'Unable to create task.', 'error');
          return;
        }
        clearDraft(draftKey);
        showToast(`Created ${data.task.code}`);
        router.push(`/tasks/${data.task.id}`);
        router.refresh();
      } else if (initialData.id) {
        const res = await fetch(`/api/tasks/${initialData.id}`, {
          method: 'PATCH',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            title: title.trim(),
            description: description.trim(),
            clientId,
            serviceCategoryId,
            priority,
            dueDate,
            checklistSteps: cleanedSteps.map((s) => ({
              id: s.id,
              label: s.label.trim(),
              isVerified: s.isVerified,
            })),
          }),
        });
        const data = await res.json();
        if (!res.ok) {
          showToast(data.error?.message || 'Unable to save changes.', 'error');
          return;
        }
        showToast('Task updated.');
        router.push(`/tasks/${initialData.id}`);
        router.refresh();
      }
    } finally {
      setSaving(false);
    }
  }

  return (
    <>
      <header className="sticky top-0 z-20 min-h-[52px] px-gutter-lg lg:px-gutter-xl py-gutter-sm border-b border-outline-variant bg-surface flex items-center justify-between gap-gutter-md shrink-0">
        <div className="flex items-center gap-gutter-sm min-w-0">
          <Link
            href={backHref}
            className="inline-flex items-center gap-gutter-xs font-label text-label-lg text-on-surface-variant hover:text-on-surface"
          >
            <ArrowLeft className="w-4 h-4" />
            <span>{mode === 'create' ? 'Tasks' : initialData.code || 'Task'}</span>
          </Link>
          <span className="text-outline">/</span>
          <h1 className="font-headline text-headline-md text-on-surface truncate">
            {mode === 'create' ? 'Create New Task' : `Edit Task · ${initialData.code}`}
          </h1>
        </div>
      </header>

      <main className="flex-1 p-gutter-lg lg:p-gutter-xl overflow-y-auto">
        <form
          onSubmit={handleSubmit}
          className="max-w-5xl mx-auto grid grid-cols-1 lg:grid-cols-3 gap-gutter-xl items-start"
        >
          <div className="lg:col-span-2 space-y-gutter-lg">
            <section className="rounded-lg border border-outline-variant bg-surface p-gutter-lg space-y-gutter-lg">
              {mode === 'create' && (
                <DraftBanner
                  restoredFromDraft={restoredFromDraft}
                  savedAt={draftSavedAt}
                  onDiscard={() => {
                    clearDraft(draftKey);
                    resetCreateDefaults();
                    setRestoredFromDraft(false);
                    setDraftSavedAt(null);
                  }}
                />
              )}
              <h2 className="font-headline text-headline-sm text-on-surface">Deliverable Details</h2>

              <div className="space-y-gutter-xs">
                <label className="block font-label text-label-lg text-on-surface">
                  Task Title <span className="text-error">*</span>
                </label>
                <input
                  type="text"
                  required
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  placeholder="e.g. 12A Registration Documentation"
                  className="w-full px-gutter-md py-gutter-sm rounded border border-outline-variant bg-surface text-on-surface font-body text-body-lg focus:border-primary focus:ring-1 focus:ring-primary"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-gutter-md">
                <div className="space-y-gutter-xs">
                  <div className="flex items-center justify-between gap-gutter-xs">
                    <label
                      htmlFor="task-client-select"
                      className="block font-label text-label-lg text-on-surface"
                    >
                      NGO / Client <span className="text-error">*</span>
                    </label>
                    <button
                      type="button"
                      onClick={() => setAddClientOpen(true)}
                      className="inline-flex items-center gap-1 font-label text-label-md text-primary hover:underline"
                    >
                      <Plus className="w-3.5 h-3.5" aria-hidden="true" />
                      <span>New Client</span>
                    </button>
                  </div>
                  <select
                    id="task-client-select"
                    required
                    value={clientId}
                    onChange={(e) => setClientId(e.target.value)}
                    className="w-full px-gutter-md py-gutter-sm rounded border border-outline-variant bg-surface text-on-surface font-body text-body-md focus:border-primary focus:ring-1 focus:ring-primary"
                  >
                    {clientOptions.length === 0 && <option value="">No active clients yet</option>}
                    {clientOptions.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.label}
                      </option>
                    ))}
                  </select>
                  {clientOptions.length === 0 && (
                    <div className="rounded border border-dashed border-primary/40 bg-primary-container/25 px-gutter-sm py-2 flex items-center justify-between gap-gutter-sm">
                      <span className="font-body text-body-sm text-on-surface-variant">
                        No NGO clients yet.
                      </span>
                      <button
                        type="button"
                        onClick={() => setAddClientOpen(true)}
                        className="inline-flex items-center gap-1 font-label text-label-md text-primary hover:underline shrink-0"
                      >
                        <Plus className="w-3.5 h-3.5" aria-hidden="true" />
                        <span>Add Client</span>
                      </button>
                    </div>
                  )}
                </div>

                <div className="space-y-gutter-xs">
                  <label className="block font-label text-label-lg text-on-surface">
                    Service Category <span className="text-error">*</span>
                  </label>
                  <select
                    required
                    value={serviceCategoryId}
                    onChange={(e) => handleServiceChange(e.target.value)}
                    className="w-full px-gutter-md py-gutter-sm rounded border border-outline-variant bg-surface text-on-surface font-body text-body-md focus:border-primary focus:ring-1 focus:ring-primary"
                  >
                    {services.length === 0 && <option value="">No active services available</option>}
                    {services.map((s) => (
                      <option key={s.id} value={s.id}>
                        {s.name}
                      </option>
                    ))}
                  </select>
                  {services.length === 0 && (
                    <p className="font-body text-body-sm text-error">
                      No active services. Add or activate one in the{' '}
                      <Link href="/services" className="underline font-label">
                        Services
                      </Link>{' '}
                      tab.
                    </p>
                  )}
                </div>
              </div>

              {selectedService &&
                (selectedService.price !== null ||
                  selectedService.durationDays ||
                  (selectedService.requiredDocuments &&
                    selectedService.requiredDocuments.length > 0)) && (
                  <div className="rounded-md border border-outline-variant bg-surface-container-low p-gutter-md space-y-gutter-xs">
                    <div className="flex flex-wrap items-center gap-gutter-md font-label text-label-sm text-on-surface">
                      <span>{selectedService.name}</span>
                      {selectedService.price !== null &&
                        selectedService.price !== undefined && (
                          <span className="px-2 py-0.5 rounded bg-surface border border-outline-variant tabular-nums">
                            Fee: {formatInr(selectedService.price)}
                          </span>
                        )}
                      {selectedService.durationDays && (
                        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-surface border border-outline-variant tabular-nums">
                          <Clock className="w-3 h-3 text-outline" aria-hidden="true" />
                          <span>
                            Est. {selectedService.durationDays} day
                            {selectedService.durationDays === 1 ? '' : 's'}
                          </span>
                        </span>
                      )}
                    </div>
                    {selectedService.requiredDocuments &&
                      selectedService.requiredDocuments.length > 0 && (
                        <div className="flex items-start gap-1.5 font-body text-body-sm text-on-surface-variant">
                          <FileText
                            className="w-3.5 h-3.5 text-primary shrink-0 mt-0.5"
                            aria-hidden="true"
                          />
                          <span>
                            <strong>Required Docs:</strong>{' '}
                            {selectedService.requiredDocuments.join(', ')}
                          </span>
                        </div>
                      )}
                  </div>
                )}

              <div className="space-y-gutter-xs">
                <label className="block font-label text-label-lg text-on-surface">
                  Description &amp; Instructions
                </label>
                <textarea
                  rows={4}
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  placeholder="Outline statutory steps, required client documents, and verification notes..."
                  className="w-full px-gutter-md py-gutter-sm rounded border border-outline-variant bg-surface text-on-surface font-body text-body-md focus:border-primary focus:ring-1 focus:ring-primary"
                />
              </div>
            </section>

            {/* Required Checklist Steps */}
            <section className="rounded-lg border border-outline-variant bg-surface p-gutter-lg space-y-gutter-md">
              <div className="flex items-center justify-between gap-gutter-md">
                <div>
                  <h2 className="font-headline text-headline-sm text-on-surface">
                    Required Checklist Steps
                  </h2>
                  <p className="font-body text-body-sm text-on-surface-variant">
                    All steps must be verified before the task can be marked completed.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={addStep}
                  className="inline-flex items-center gap-gutter-xs font-label text-label-md text-primary hover:underline shrink-0"
                >
                  <Plus className="w-4 h-4" />
                  <span>Add Step</span>
                </button>
              </div>

              <ul className="space-y-gutter-sm">
                {steps.map((step, idx) => (
                  <li key={idx} className="flex items-center gap-gutter-sm">
                    <span className="font-mono text-mono-sm text-outline w-5 text-right shrink-0">
                      {idx + 1}.
                    </span>
                    <input
                      type="text"
                      value={step.label}
                      onChange={(e) => updateStep(idx, e.target.value)}
                      placeholder="Describe required compliance step..."
                      className="flex-1 px-gutter-sm py-1.5 rounded border border-outline-variant bg-surface font-body text-body-md text-on-surface"
                    />
                    <button
                      type="button"
                      onClick={() => removeStep(idx)}
                      aria-label={`Remove step ${idx + 1}`}
                      className="inline-flex items-center justify-center w-8 h-8 rounded text-on-surface-variant hover:bg-error-container/50 hover:text-error"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </li>
                ))}
                {steps.length === 0 && (
                  <li className="font-body text-body-sm text-on-surface-variant py-2">
                    No checklist steps added. Click &ldquo;Add Step&rdquo; if sign-off verification
                    is required.
                  </li>
                )}
              </ul>
            </section>
          </div>

          <div className="space-y-gutter-lg">
            <section className="rounded-lg border border-outline-variant bg-surface p-gutter-lg space-y-gutter-md">
              <h2 className="font-headline text-headline-sm text-on-surface">
                Assignment &amp; Schedule
              </h2>

              {mode === 'create' && (
                <div className="space-y-gutter-xs">
                  <label className="block font-label text-label-lg text-on-surface">
                    Initial Owner
                  </label>
                  <select
                    value={initialOwnerId}
                    onChange={(e) => setInitialOwnerId(e.target.value)}
                    className="w-full px-gutter-md py-gutter-sm rounded border border-outline-variant bg-surface text-on-surface font-body text-body-md"
                  >
                    <option value="">Available Pool (Unassigned)</option>
                    {owners.map((o) => (
                      <option key={o.id} value={o.id}>
                        {o.label}
                      </option>
                    ))}
                  </select>
                </div>
              )}

              <div className="space-y-gutter-xs">
                <label className="block font-label text-label-lg text-on-surface">Priority</label>
                <select
                  value={priority}
                  onChange={(e) => setPriority(e.target.value as TaskPriority)}
                  className="w-full px-gutter-md py-gutter-sm rounded border border-outline-variant bg-surface text-on-surface font-body text-body-md"
                >
                  {TASK_PRIORITIES.map((p) => (
                    <option key={p} value={p}>
                      {TASK_PRIORITY_LABELS[p]}
                    </option>
                  ))}
                </select>
              </div>

              <div className="space-y-gutter-xs">
                <label className="block font-label text-label-lg text-on-surface">
                  Due Date <span className="text-error">*</span>
                </label>
                <input
                  type="date"
                  required
                  value={dueDate}
                  onChange={(e) => {
                    setDueDate(e.target.value);
                    setDueDateCustomized(true);
                  }}
                  className="w-full px-gutter-md py-gutter-sm rounded border border-outline-variant bg-surface text-on-surface font-body text-body-md tabular-nums"
                />
                {mode === 'create' && (
                  <div className="flex items-center justify-between gap-2 font-body text-body-sm text-on-surface-variant">
                    <span>
                      {dueDateCustomized
                        ? 'Custom date selected'
                        : selectedService?.durationDays && selectedService.durationDays > 0
                          ? `Auto: +${selectedService.durationDays} day${selectedService.durationDays === 1 ? '' : 's'} from service`
                          : 'Default: +7 days (no duration set)'}
                    </span>
                    {dueDateCustomized && (
                      <button
                        type="button"
                        onClick={() => {
                          setDueDate(calculateDueDateFromDuration(selectedService?.durationDays));
                          setDueDateCustomized(false);
                        }}
                        className="font-label text-label-md text-primary hover:underline shrink-0"
                      >
                        Reset to +{getEffectiveDurationDays(selectedService?.durationDays)}d
                      </button>
                    )}
                  </div>
                )}
              </div>
            </section>

            <div className="rounded-lg border border-outline-variant bg-surface p-gutter-lg flex flex-col gap-gutter-sm">
              <Button
                type="submit"
                loading={saving}
                disabled={clientOptions.length === 0 || services.length === 0}
                className="w-full"
              >
                {mode === 'create' ? 'Create Task' : 'Save Changes'}
              </Button>
              <Link
                href={backHref}
                className="w-full inline-flex items-center justify-center px-gutter-md py-1.5 rounded bg-surface text-on-surface border border-outline-variant hover:bg-surface-container-low font-label text-label-lg"
              >
                Cancel
              </Link>
            </div>
          </div>
        </form>
      </main>

      <QuickAddClientModal
        open={addClientOpen}
        onOpenChange={setAddClientOpen}
        onCreated={handleClientCreated}
        isAdmin={isAdmin}
      />
    </>
  );
}
