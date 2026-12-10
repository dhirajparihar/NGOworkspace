'use client';

import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import {
  ArrowLeft,
  CheckCircle2,
  Clock,
  ExternalLink,
  FilePlus2,
  FileText,
  Plus,
  Trash2,
} from 'lucide-react';
import { Button } from '@/components/ui/Button';
import { DraftBanner } from '@/components/ui/DraftBanner';
import { useToast } from '@/components/ui/Toast';
import { clearDraft, readDraft, writeDraft } from '@/lib/draft-storage';
import { QuickAddClientModal } from '@/components/clients/QuickAddClientModal';
import { CreatedClientDTO } from '@/components/clients/ClientCreateForm';
import {
  SelectOptionDTO,
  TaskClientLookupSection,
} from '@/components/tasks/TaskClientLookupSection';
import {
  MultiServiceOptionDTO,
  TaskMultiServiceSection,
} from '@/components/tasks/TaskMultiServiceSection';
import {
  calculateDueDateFromDuration,
  formatInr,
  getEffectiveDurationDays,
} from '@/lib/utils';
import { TASK_PRIORITIES, TASK_PRIORITY_LABELS, TaskPriority } from '@/models/constants';

export type { SelectOptionDTO };
export type ServiceOptionDTO = MultiServiceOptionDTO;

export interface TaskFormInitialData {
  id?: string;
  code?: string;
  description: string;
  clientId: string;
  serviceCategoryId: string;
  initialOwnerId: string;
  priority: TaskPriority;
  dueDate: string;
  checklistSteps: Array<{ id?: string; label: string; isVerified?: boolean }>;
}

interface CreatedTaskSummaryDTO {
  id: string;
  code: string;
  serviceName: string;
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

  const [description, setDescription] = useState(initialData.description);
  const [clientOptions, setClientOptions] = useState<SelectOptionDTO[]>(clients);
  const [clientId, setClientId] = useState(
    initialData.clientId || (mode === 'edit' ? clients[0]?.id || '' : '')
  );
  const [addClientOpen, setAddClientOpen] = useState(false);

  // Edit mode uses single serviceCategoryId; create mode uses multi-select selectedServiceIds
  const [serviceCategoryId, setServiceCategoryId] = useState(
    initialData.serviceCategoryId || services[0]?.id || ''
  );
  const [selectedServiceIds, setSelectedServiceIds] = useState<string[]>(() =>
    initialData.serviceCategoryId ? [initialData.serviceCategoryId] : []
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
  const [creatingQuote, setCreatingQuote] = useState(false);
  const [createdTasks, setCreatedTasks] = useState<CreatedTaskSummaryDTO[]>([]);

  const draftKey = 'ngo_draft:task:create';
  const draftReadyRef = useRef(false);
  const [restoredFromDraft, setRestoredFromDraft] = useState(false);
  const [draftSavedAt, setDraftSavedAt] = useState<number | null>(null);

  const resetCreateDefaults = useCallback(() => {
    const defSvcId = initialData.serviceCategoryId || '';
    const defSvc = services.find((s) => s.id === defSvcId);
    setDescription(initialData.description);
    setClientId(initialData.clientId || '');
    setSelectedServiceIds(defSvcId ? [defSvcId] : []);
    setServiceCategoryId(defSvcId || services[0]?.id || '');
    setInitialOwnerId(initialData.initialOwnerId || '');
    setPriority(initialData.priority);
    setDueDate(initialData.dueDate);
    setDueDateCustomized(false);
    setSteps((defSvc?.defaultChecklistSteps || []).map((label) => ({ label, isVerified: false })));
    setStepsCustomized(false);
  }, [initialData, services]);

  useEffect(() => {
    if (mode !== 'create') return;
    const saved = readDraft<{
      description: string;
      clientId: string;
      serviceCategoryId?: string;
      selectedServiceIds?: string[];
      initialOwnerId: string;
      priority: TaskPriority;
      dueDate: string;
      steps: Array<{ label: string }>;
    }>(draftKey);
    if (saved) {
      setDescription(saved.data.description || '');
      if (saved.data.clientId) setClientId(saved.data.clientId);
      if (Array.isArray(saved.data.selectedServiceIds)) {
        setSelectedServiceIds(saved.data.selectedServiceIds);
        if (saved.data.selectedServiceIds.length === 1) {
          setServiceCategoryId(saved.data.selectedServiceIds[0]);
        }
      } else if (saved.data.serviceCategoryId) {
        setSelectedServiceIds([saved.data.serviceCategoryId]);
        setServiceCategoryId(saved.data.serviceCategoryId);
      }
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
      description.trim().length > 0 ||
      selectedServiceIds.length > 0 ||
      stepsCustomized ||
      dueDateCustomized ||
      initialOwnerId !== '';

    if (!hasInput) return;

    const timer = setTimeout(() => {
      const savedAt = writeDraft(draftKey, {
        description,
        clientId,
        selectedServiceIds,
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
    description,
    clientId,
    selectedServiceIds,
    initialOwnerId,
    priority,
    dueDate,
    steps,
    stepsCustomized,
    dueDateCustomized,
  ]);

  const selectedCreateServices = useMemo(
    () =>
      selectedServiceIds
        .map((id) => services.find((s) => s.id === id))
        .filter((s): s is ServiceOptionDTO => Boolean(s)),
    [services, selectedServiceIds]
  );

  const selectedSingleService =
    mode === 'edit'
      ? services.find((s) => s.id === serviceCategoryId) || null
      : selectedCreateServices.length === 1
        ? selectedCreateServices[0]
        : null;

  function toggleCreateService(svcId: string) {
    setSelectedServiceIds((prev) => {
      const exists = prev.includes(svcId);
      const next = exists ? prev.filter((id) => id !== svcId) : [...prev, svcId];

      if (next.length === 1) {
        const onlySvc = services.find((s) => s.id === next[0]);
        setServiceCategoryId(next[0]);
        if (onlySvc) {
          if (!stepsCustomized) {
            setSteps(onlySvc.defaultChecklistSteps.map((label) => ({ label, isVerified: false })));
          }
          if (!dueDateCustomized) {
            setDueDate(calculateDueDateFromDuration(onlySvc.durationDays));
          }
        }
      }
      return next;
    });
  }

  function handleEditServiceChange(nextServiceId: string) {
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

  function upsertClientOption(newOpt: SelectOptionDTO) {
    setClientOptions((prev) => {
      if (prev.some((c) => c.id === newOpt.id)) return prev;
      return [...prev, newOpt].sort((a, b) => a.label.localeCompare(b.label));
    });
  }

  function handleFullClientCreated(created: CreatedClientDTO) {
    const opt: SelectOptionDTO = {
      id: created.id,
      label: created.name,
      clientType: created.clientType,
      orgType: created.orgType,
      registrationNumber: created.registrationNumber,
      organizationRegDate: created.organizationRegDate,
      contactPerson: created.contactPerson,
      phone: created.phone,
      email: created.email,
      city: created.city,
      notes: created.notes,
    };
    upsertClientOption(opt);
    setClientId(opt.id);
    router.refresh();
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    const cleanedSteps = steps.filter((s) => s.label.trim().length > 0);

    if (mode === 'create') {
      if (!clientId) {
        showToast('Please select an existing client or add a new lead first.', 'error');
        return;
      }
      if (selectedCreateServices.length === 0) {
        showToast('Please select at least one service.', 'error');
        return;
      }
      if (selectedCreateServices.length === 1 && !dueDate) {
        showToast('Please choose a due date.', 'error');
        return;
      }

      setSaving(true);
      try {
        const items = selectedCreateServices.map((svc) => ({
          serviceCategoryId: svc.id,
          dueDate:
            selectedCreateServices.length === 1 || dueDateCustomized
              ? dueDate
              : calculateDueDateFromDuration(svc.durationDays),
          checklistSteps:
            selectedCreateServices.length === 1
              ? cleanedSteps.map((s) => s.label.trim())
              : svc.defaultChecklistSteps,
        }));

        const res = await fetch('/api/tasks', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            description: description.trim(),
            clientId,
            initialOwnerId: initialOwnerId || null,
            priority,
            items,
          }),
        });
        const data = await res.json();
        if (!res.ok) {
          showToast(data.error?.message || 'Unable to create task(s).', 'error');
          return;
        }

        const createdList: CreatedTaskSummaryDTO[] = Array.isArray(data.tasks)
          ? data.tasks.map((t: { id: string; code: string; serviceName?: string }) => ({
              id: t.id,
              code: t.code,
              serviceName: t.serviceName || 'Deliverable',
            }))
          : data.task
            ? [{ id: data.task.id, code: data.task.code, serviceName: data.task.serviceName || 'Deliverable' }]
            : [];

        clearDraft(draftKey);
        setCreatedTasks((prev) => [...createdList, ...prev]);
        showToast(
          createdList.length === 1
            ? `Created ${createdList[0].code}`
            : `Created ${createdList.length} tasks: ${createdList.map((t) => t.code).join(', ')}`
        );
        router.refresh();
      } finally {
        setSaving(false);
      }
      return;
    }

    // Edit mode
    if (!clientId || !serviceCategoryId || !dueDate) {
      showToast('Please select NGO client, service, and due date.', 'error');
      return;
    }

    if (initialData.id) {
      setSaving(true);
      try {
        const res = await fetch(`/api/tasks/${initialData.id}`, {
          method: 'PATCH',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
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
      } finally {
        setSaving(false);
      }
    }
  }

  async function handleCreateQuotation() {
    if (!clientId) {
      showToast('Please select a client or lead first.', 'error');
      return;
    }
    if (selectedCreateServices.length === 0) {
      showToast('Please select at least one service to generate a quotation.', 'error');
      return;
    }

    setCreatingQuote(true);
    try {
      const proposalTitle = selectedCreateServices
        .map((s) => s.name)
        .join(' + ')
        .slice(0, 175);
      const includedDocs = Array.from(
        new Set(selectedCreateServices.flatMap((s) => s.requiredDocuments || []))
      );
      const lineItems = selectedCreateServices.map((s) => ({
        serviceCategoryId: s.id,
        title: s.name.slice(0, 160),
        description:
          s.requiredDocuments && s.requiredDocuments.length > 0
            ? `Required docs: ${s.requiredDocuments.join(', ')}`
            : '',
        feeType: 'PROFESSIONAL',
        qty: 1,
        rate: Number(s.price ?? 0),
      }));

      const res = await fetch('/api/quotations', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          clientId,
          title: proposalTitle,
          status: 'DRAFT',
          lineItems,
          includedRequiredDocs: includedDocs,
          notes: description.trim().slice(0, 1500),
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        showToast(data.error?.message || 'Unable to create quotation.', 'error');
        return;
      }

      clearDraft(draftKey);
      showToast(`Created Quotation ${data.quotation.code}`);
      const basePath = isAdmin ? '/admin/quotations' : '/workspace/quotations';
      router.push(`${basePath}?open=${data.quotation.id}`);
      router.refresh();
    } catch {
      showToast('Network error while creating quotation.', 'error');
    } finally {
      setCreatingQuote(false);
    }
  }

  const showSingleChecklistEditor = mode === 'edit' || selectedCreateServices.length === 1;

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

      <main className="flex-1 bg-background p-gutter-lg lg:p-gutter-xl overflow-y-auto">
        <form
          onSubmit={handleSubmit}
          className="max-w-5xl mx-auto grid grid-cols-1 lg:grid-cols-3 gap-gutter-xl items-start"
        >
          <div className="lg:col-span-2 space-y-gutter-lg">
            {/* Created Tasks Success Banner (page stays open) */}
            {mode === 'create' && createdTasks.length > 0 && (
              <section className="rounded-lg border border-success/40 bg-success-container/30 p-gutter-md space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2 font-headline text-headline-sm text-on-success-container">
                    <CheckCircle2 className="w-5 h-5 text-success shrink-0" />
                    <span>
                      {createdTasks.length} Task{createdTasks.length === 1 ? '' : 's'} Created
                    </span>
                  </div>
                  <button
                    type="button"
                    onClick={() => setCreatedTasks([])}
                    className="font-label text-label-sm text-on-surface-variant hover:underline"
                  >
                    Dismiss
                  </button>
                </div>
                <div className="flex flex-wrap gap-2">
                  {createdTasks.map((ct) => (
                    <Link
                      key={ct.id}
                      href={`/tasks/${ct.id}`}
                      className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded border border-success/30 bg-surface font-label text-label-md text-on-surface hover:border-primary hover:text-primary"
                    >
                      <span className="font-mono text-mono-sm text-outline">{ct.code}</span>
                      <span>{ct.serviceName}</span>
                      <ExternalLink className="w-3.5 h-3.5 text-outline" />
                    </Link>
                  ))}
                </div>
                <p className="font-body text-body-sm text-on-surface-variant">
                  You can click any task above to open it, click <strong>Create Quotation</strong>{' '}
                  below to generate a quote, or click <strong>Close</strong> to return to Tasks.
                </p>
              </section>
            )}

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

              <h2 className="font-headline text-headline-sm text-on-surface">
                Client &amp; Services
              </h2>

              {/* Searchable Client/Lead Lookup + Inline Lead Creator */}
              {mode === 'create' ? (
                <TaskClientLookupSection
                  clientOptions={clientOptions}
                  selectedClientId={clientId}
                  onSelectClient={setClientId}
                  onClientAdded={upsertClientOption}
                  onOpenFullClientModal={() => setAddClientOpen(true)}
                />
              ) : (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-gutter-md">
                  <div className="space-y-gutter-xs">
                    <label
                      htmlFor="task-client-select"
                      className="block font-label text-label-lg text-on-surface"
                    >
                      NGO / Client <span className="text-error">*</span>
                    </label>
                    <select
                      id="task-client-select"
                      required
                      value={clientId}
                      onChange={(e) => setClientId(e.target.value)}
                      className="w-full px-gutter-md py-gutter-sm rounded border border-outline-variant bg-surface text-on-surface font-body text-body-md focus:border-primary focus:ring-1 focus:ring-primary"
                    >
                      {clientOptions.map((c) => (
                        <option key={c.id} value={c.id}>
                          {c.label}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div className="space-y-gutter-xs">
                    <label className="block font-label text-label-lg text-on-surface">
                      Service Type <span className="text-error">*</span>
                    </label>
                    <select
                      required
                      value={serviceCategoryId}
                      onChange={(e) => handleEditServiceChange(e.target.value)}
                      className="w-full px-gutter-md py-gutter-sm rounded border border-outline-variant bg-surface text-on-surface font-body text-body-md focus:border-primary focus:ring-1 focus:ring-primary"
                    >
                      {services.map((s) => (
                        <option key={s.id} value={s.id}>
                          {s.name}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>
              )}

              {/* Multi-Service Checkbox Selector (Create Mode) */}
              {mode === 'create' && (
                <div className="border-t border-outline-variant pt-gutter-md">
                  <TaskMultiServiceSection
                    services={services}
                    selectedServiceIds={selectedServiceIds}
                    onToggleService={toggleCreateService}
                    onClearAll={() => setSelectedServiceIds([])}
                  />
                </div>
              )}

              {/* Edit mode service summary */}
              {mode === 'edit' &&
                selectedSingleService &&
                (selectedSingleService.price !== null ||
                  selectedSingleService.durationDays ||
                  (selectedSingleService.requiredDocuments &&
                    selectedSingleService.requiredDocuments.length > 0)) && (
                  <div className="rounded-md border border-outline-variant bg-surface-container-low p-gutter-md space-y-gutter-xs">
                    <div className="flex flex-wrap items-center gap-gutter-md font-label text-label-sm text-on-surface">
                      <span>{selectedSingleService.name}</span>
                      {selectedSingleService.price !== null &&
                        selectedSingleService.price !== undefined && (
                          <span className="px-2 py-0.5 rounded bg-surface border border-outline-variant tabular-nums">
                            Fee: {formatInr(selectedSingleService.price)}
                          </span>
                        )}
                      {selectedSingleService.durationDays && (
                        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-surface border border-outline-variant tabular-nums">
                          <Clock className="w-3 h-3 text-outline" aria-hidden="true" />
                          <span>
                            Est. {selectedSingleService.durationDays} day
                            {selectedSingleService.durationDays === 1 ? '' : 's'}
                          </span>
                        </span>
                      )}
                    </div>
                    {selectedSingleService.requiredDocuments &&
                      selectedSingleService.requiredDocuments.length > 0 && (
                        <div className="flex items-start gap-1.5 font-body text-body-sm text-on-surface-variant">
                          <FileText
                            className="w-3.5 h-3.5 text-primary shrink-0 mt-0.5"
                            aria-hidden="true"
                          />
                          <span>
                            <strong>Required Docs:</strong>{' '}
                            {selectedSingleService.requiredDocuments.join(', ')}
                          </span>
                        </div>
                      )}
                  </div>
                )}

              <div className="space-y-gutter-xs">
                <label className="block font-label text-label-lg text-on-surface">
                  Notes &amp; Instructions
                </label>
                <textarea
                  rows={3}
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  placeholder="Optional scope notes, client instructions, or filing remarks..."
                  className="w-full px-gutter-md py-gutter-sm rounded border border-outline-variant bg-surface text-on-surface font-body text-body-md focus:border-primary focus:ring-1 focus:ring-primary"
                />
              </div>
            </section>

            {/* Required Checklist Steps (Shown for single service or Edit mode) */}
            {showSingleChecklistEditor && (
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
                      No checklist steps added. Click &ldquo;Add Step&rdquo; if sign-off
                      verification is required.
                    </li>
                  )}
                </ul>
              </section>
            )}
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
                  {selectedCreateServices.length > 1 ? 'Due Date Override' : 'Due Date'}{' '}
                  {selectedCreateServices.length <= 1 && <span className="text-error">*</span>}
                </label>
                <input
                  type="date"
                  required={selectedCreateServices.length <= 1}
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
                      {selectedCreateServices.length > 1
                        ? dueDateCustomized
                          ? 'Custom date applied to all tasks'
                          : 'Using each service default timeline'
                        : dueDateCustomized
                          ? 'Custom date selected'
                          : selectedSingleService?.durationDays &&
                              selectedSingleService.durationDays > 0
                            ? `Auto: +${selectedSingleService.durationDays} day${selectedSingleService.durationDays === 1 ? '' : 's'} from service`
                            : 'Default: +7 days'}
                    </span>
                    {dueDateCustomized && (
                      <button
                        type="button"
                        onClick={() => {
                          setDueDate(
                            calculateDueDateFromDuration(selectedSingleService?.durationDays)
                          );
                          setDueDateCustomized(false);
                        }}
                        className="font-label text-label-md text-primary hover:underline shrink-0"
                      >
                        {selectedCreateServices.length > 1
                          ? 'Use service defaults'
                          : `Reset to +${getEffectiveDurationDays(selectedSingleService?.durationDays)}d`}
                      </button>
                    )}
                  </div>
                )}
              </div>
            </section>

            {/* Primary & Quotation Actions */}
            <div className="rounded-lg border border-outline-variant bg-surface p-gutter-lg space-y-gutter-md">
              <Button
                type="submit"
                loading={saving}
                disabled={
                  creatingQuote ||
                  !clientId ||
                  (mode === 'create' ? selectedCreateServices.length === 0 : !serviceCategoryId)
                }
                className="w-full"
              >
                {mode === 'create'
                  ? selectedCreateServices.length > 1
                    ? `Create ${selectedCreateServices.length} Tasks`
                    : 'Create Task'
                  : 'Save Changes'}
              </Button>

              {mode === 'create' ? (
                <div className="pt-gutter-sm border-t border-outline-variant space-y-gutter-sm">
                  <p className="font-body text-body-sm text-on-surface-variant">
                    Need a proposal for the selected client and services?
                  </p>
                  <div className="flex items-center gap-gutter-sm">
                    <Button
                      type="button"
                      variant="secondary"
                      loading={creatingQuote}
                      disabled={saving || !clientId || selectedCreateServices.length === 0}
                      onClick={handleCreateQuotation}
                      className="flex-1"
                    >
                      <FilePlus2 className="w-4 h-4 text-primary" aria-hidden="true" />
                      <span>Create Quotation</span>
                    </Button>
                    <Link
                      href={backHref}
                      className="inline-flex items-center justify-center px-gutter-md py-1.5 rounded bg-surface text-on-surface border border-outline-variant hover:bg-surface-container-low font-label text-label-lg shrink-0"
                    >
                      Close
                    </Link>
                  </div>
                </div>
              ) : (
                <Link
                  href={backHref}
                  className="w-full inline-flex items-center justify-center px-gutter-md py-1.5 rounded bg-surface text-on-surface border border-outline-variant hover:bg-surface-container-low font-label text-label-lg"
                >
                  Cancel
                </Link>
              )}
            </div>
          </div>
        </form>
      </main>

      <QuickAddClientModal
        open={addClientOpen}
        onOpenChange={setAddClientOpen}
        onCreated={handleFullClientCreated}
        isAdmin={isAdmin}
      />
    </>
  );
}
