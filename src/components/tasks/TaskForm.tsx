'use client';

import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { AppLink as Link } from '@/components/ui/AppLink';
import { useRouter } from 'next/navigation';
import {
  ArrowLeft,
  CheckCircle2,
  ExternalLink,
  FilePlus2,
  Plus,
  Trash2,
} from 'lucide-react';
import { Button } from '@/components/ui/Button';
import { DraftBanner } from '@/components/ui/DraftBanner';
import { useToast } from '@/components/ui/Toast';
import { WhatsAppIcon } from '@/components/ui/WhatsAppIcon';
import { useWhatsAppSender } from '@/components/ui/WhatsAppPicker';
import type { ClientContactPerson } from '@/lib/clients/contact-helpers';
import { clearDraft, readDraft, writeDraft } from '@/lib/draft-storage';
import { useAutoSaveDraft } from '@/lib/use-auto-save-draft';
import {
  SelectOptionDTO,
  TaskClientLookupSection,
} from '@/components/tasks/TaskClientLookupSection';
import {
  MultiServiceOptionDTO,
  TaskMultiServiceSection,
} from '@/components/tasks/TaskMultiServiceSection';
import { expandServiceToLineItems } from '@/lib/services/service-fees';
import {
  buildWhatsAppDocsUrl,
  calculateDueDateFromDuration,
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
  serviceId?: string;
  serviceName: string;
  requiredDocs: string[];
  clientName: string;
  clientPhone: string;
  clientContacts?: ClientContactPerson[];
}

export function TaskForm({
  mode,
  isAdmin = false,
  clients,
  services,
  owners,
  initialData,
  backHref,
  activeTasksByClient = {},
}: {
  mode: 'create' | 'edit';
  isAdmin?: boolean;
  clients: SelectOptionDTO[];
  services: ServiceOptionDTO[];
  owners: SelectOptionDTO[];
  initialData: TaskFormInitialData;
  backHref: string;
  activeTasksByClient?: Record<string, Record<string, string[]>>;
}) {
  const router = useRouter();
  const { showToast } = useToast();
  const { openWhatsAppWithPicker } = useWhatsAppSender();

  const [description, setDescription] = useState(initialData.description);
  const [clientOptions, setClientOptions] = useState<SelectOptionDTO[]>(clients);
  const [clientId, setClientId] = useState(
    initialData.clientId || (mode === 'edit' ? clients[0]?.id || '' : '')
  );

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

  const editDraftValue = useMemo(
    () => ({
      clientId,
      serviceCategoryId,
      priority,
      dueDate,
      description,
      steps,
    }),
    [clientId, serviceCategoryId, priority, dueDate, description, steps]
  );

  const {
    restoredFromDraft: editDraftRestored,
    draftSavedAt: editDraftSavedAt,
    discardDraft: discardEditDraft,
    clearSavedDraft: clearEditDraft,
  } = useAutoSaveDraft({
    enabled: mode === 'edit' && Boolean(initialData.id),
    draftKey: initialData.id ? `ngo_draft:task:edit:${initialData.id}` : null,
    value: editDraftValue,
    hasUnsavedInput: () => true,
    onRestore: (saved) => {
      if (saved.clientId) setClientId(saved.clientId);
      if (saved.serviceCategoryId) setServiceCategoryId(saved.serviceCategoryId);
      if (saved.priority) setPriority(saved.priority);
      if (saved.dueDate) setDueDate(saved.dueDate);
      setDescription(saved.description ?? '');
      if (Array.isArray(saved.steps)) setSteps(saved.steps);
    },
  });

  const [saving, setSaving] = useState(false);
  const [creatingQuote, setCreatingQuote] = useState(false);
  const [createdTasks, setCreatedTasks] = useState<CreatedTaskSummaryDTO[]>([]);
  const [activeByClientMap, setActiveByClientMap] = useState<
    Record<string, Record<string, string[]>>
  >(activeTasksByClient);

  const draftKey = 'ngo_draft:task:create';
  const draftReadyRef = useRef(false);
  const [restoredFromDraft, setRestoredFromDraft] = useState(false);
  const [draftSavedAt, setDraftSavedAt] = useState<number | null>(null);

  const resetCreateDefaults = useCallback(() => {
    const defSvcId = initialData.serviceCategoryId || '';
    setDescription(initialData.description);
    setClientId(initialData.clientId || '');
    setSelectedServiceIds(defSvcId ? [defSvcId] : []);
    setServiceCategoryId(defSvcId || services[0]?.id || '');
    setInitialOwnerId(initialData.initialOwnerId || '');
    setPriority(initialData.priority);
    setDueDate(initialData.dueDate);
    setDueDateCustomized(false);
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
    }>(draftKey);
    if (saved) {
      setDescription(saved.data.description || '');
      if (saved.data.clientId) setClientId(saved.data.clientId);
      if (Array.isArray(saved.data.selectedServiceIds)) {
        setSelectedServiceIds(saved.data.selectedServiceIds);
      } else if (saved.data.serviceCategoryId) {
        setSelectedServiceIds([saved.data.serviceCategoryId]);
      }
      setInitialOwnerId(saved.data.initialOwnerId || '');
      if (saved.data.priority) setPriority(saved.data.priority);
      if (saved.data.dueDate) {
        setDueDate(saved.data.dueDate);
        setDueDateCustomized(true);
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
      const next = prev.includes(svcId) ? prev.filter((id) => id !== svcId) : [...prev, svcId];
      if (next.length === 1 && !dueDateCustomized) {
        const onlySvc = services.find((s) => s.id === next[0]);
        if (onlySvc) setDueDate(calculateDueDateFromDuration(onlySvc.durationDays));
      }
      return next;
    });
  }

  function upsertClientOption(newOpt: SelectOptionDTO) {
    setClientOptions((prev) => {
      if (prev.some((c) => c.id === newOpt.id)) return prev;
      return [...prev, newOpt].sort((a, b) => a.label.localeCompare(b.label));
    });
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();

    if (mode === 'create') {
      if (!clientId) {
        showToast('Please select a client or lead first.', 'error');
        return;
      }
      if (selectedCreateServices.length === 0) {
        showToast('Please select at least one service.', 'error');
        return;
      }

      setSaving(true);
      try {
        const items = selectedCreateServices.map((svc) => ({
          serviceCategoryId: svc.id,
          dueDate:
            selectedCreateServices.length === 1 || dueDateCustomized
              ? dueDate || calculateDueDateFromDuration(svc.durationDays)
              : calculateDueDateFromDuration(svc.durationDays),
          checklistSteps: svc.defaultChecklistSteps,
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

        const chosenClient = clientOptions.find((c) => c.id === clientId);
        const createdClientName =
          chosenClient?.label || chosenClient?.contactPerson || 'Client';
        const createdClientPhone = chosenClient?.phone || '';
        const createdClientContacts = chosenClient?.contacts || [];

        const createdList: CreatedTaskSummaryDTO[] = Array.isArray(data.tasks)
          ? data.tasks.map(
              (t: { id: string; code: string; serviceCategoryId?: string; serviceName?: string }) => {
                const svc = services.find((s) => s.id === t.serviceCategoryId);
                return {
                  id: t.id,
                  code: t.code,
                  serviceId: t.serviceCategoryId,
                  serviceName: t.serviceName || svc?.name || 'Deliverable',
                  requiredDocs: svc?.requiredDocuments || [],
                  clientName: createdClientName,
                  clientPhone: createdClientPhone,
                  clientContacts: createdClientContacts,
                };
              }
            )
          : data.task
            ? [
                {
                  id: data.task.id,
                  code: data.task.code,
                  serviceId: data.task.serviceCategoryId,
                  serviceName: data.task.serviceName || 'Deliverable',
                  requiredDocs:
                    services.find((s) => s.id === data.task.serviceCategoryId)
                      ?.requiredDocuments || [],
                  clientName: createdClientName,
                  clientPhone: createdClientPhone,
                  clientContacts: createdClientContacts,
                },
              ]
            : [];

        clearDraft(draftKey);
        setCreatedTasks((prev) => [...createdList, ...prev]);
        setActiveByClientMap((prev) => {
          const nextClientMap = { ...(prev[clientId] || {}) };
          for (const item of createdList) {
            if (!item.serviceId) continue;
            nextClientMap[item.serviceId] = [...(nextClientMap[item.serviceId] || []), item.code];
          }
          return { ...prev, [clientId]: nextClientMap };
        });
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
    const cleanedSteps = steps.filter((s) => s.label.trim().length > 0);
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
        clearEditDraft();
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
      showToast('Please select at least one service to create a quotation.', 'error');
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
      const lineItems = selectedCreateServices.flatMap((s) => expandServiceToLineItems(s));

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

      <main className="flex-1 bg-background p-gutter-md lg:p-gutter-xl overflow-y-auto">
        {mode === 'create' ? (
          /* Single Compact Card Flow for Create Mode */
          <form
            onSubmit={handleSubmit}
            className="max-w-4xl mx-auto rounded-lg border border-outline-variant bg-surface divide-y divide-outline-variant"
          >
            {restoredFromDraft && (
              <div className="p-gutter-md">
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
              </div>
            )}

            {/* 1. Client / Lead */}
            <section className="p-gutter-md lg:p-gutter-lg">
              <TaskClientLookupSection
                clientOptions={clientOptions}
                selectedClientId={clientId}
                onSelectClient={setClientId}
                onClientAdded={upsertClientOption}
              />
            </section>

            {/* 2. Multi-Service Checkboxes */}
            <section className="p-gutter-md lg:p-gutter-lg">
              <TaskMultiServiceSection
                services={services}
                selectedServiceIds={selectedServiceIds}
                activeTaskCodesByService={clientId ? activeByClientMap[clientId] : undefined}
                onToggleService={toggleCreateService}
                onClearAll={() => setSelectedServiceIds([])}
              />
            </section>

            {/* 3. Compact Details & Schedule */}
            <section className="p-gutter-md lg:p-gutter-lg space-y-3">
              <span className="block font-label text-label-md text-on-surface uppercase tracking-wider">
                3. Details &amp; Schedule
              </span>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-gutter-sm">
                <div className="space-y-1">
                  <label className="block font-label text-label-sm text-on-surface-variant">
                    Assign To
                  </label>
                  <select
                    value={initialOwnerId}
                    onChange={(e) => setInitialOwnerId(e.target.value)}
                    className="w-full px-2.5 py-1.5 rounded border border-outline-variant bg-surface text-on-surface font-body text-body-md"
                  >
                    <option value="">Open Pool (Unassigned)</option>
                    {owners.map((o) => (
                      <option key={o.id} value={o.id}>
                        {o.label}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="space-y-1">
                  <label className="block font-label text-label-sm text-on-surface-variant">
                    Priority
                  </label>
                  <select
                    value={priority}
                    onChange={(e) => setPriority(e.target.value as TaskPriority)}
                    className="w-full px-2.5 py-1.5 rounded border border-outline-variant bg-surface text-on-surface font-body text-body-md"
                  >
                    {TASK_PRIORITIES.map((p) => (
                      <option key={p} value={p}>
                        {TASK_PRIORITY_LABELS[p]}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="space-y-1">
                  <div className="flex items-center justify-between gap-2">
                    <label className="block font-label text-label-sm text-on-surface-variant">
                      {selectedCreateServices.length > 1 ? 'Due Date (Optional)' : 'Due Date'}
                    </label>
                    {dueDateCustomized && (
                      <button
                        type="button"
                        onClick={() => {
                          setDueDate(
                            calculateDueDateFromDuration(selectedSingleService?.durationDays)
                          );
                          setDueDateCustomized(false);
                        }}
                        className="font-label text-[11px] text-primary hover:underline"
                      >
                        Reset
                      </button>
                    )}
                  </div>
                  <input
                    type="date"
                    value={dueDate}
                    onChange={(e) => {
                      setDueDate(e.target.value);
                      setDueDateCustomized(true);
                    }}
                    className="w-full px-2.5 py-1.5 rounded border border-outline-variant bg-surface text-on-surface font-body text-body-md tabular-nums"
                  />
                </div>
              </div>

              <input
                type="text"
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                placeholder="Notes or client instructions (optional)..."
                className="w-full px-3 py-1.5 rounded border border-outline-variant bg-surface text-on-surface font-body text-body-md focus:border-primary focus:outline-none"
              />
            </section>

            {/* Created Tasks Feedback + Single Footer Action Bar */}
            <footer className="p-gutter-md lg:p-gutter-lg bg-surface-container-low/50 space-y-3 rounded-b-lg">
              {createdTasks.length > 0 && (
                <div className="rounded-md border border-success/40 bg-success-container/30 px-3 py-2 flex flex-wrap items-center justify-between gap-2">
                  <div className="flex flex-wrap items-center gap-2">
                    <CheckCircle2 className="w-4 h-4 text-success shrink-0" />
                    <span className="font-label text-label-md text-on-success-container">
                      Created:
                    </span>
                    {createdTasks.map((ct) => (
                      <Link
                        key={ct.id}
                        href={`/tasks/${ct.id}`}
                        className="inline-flex items-center gap-1 px-2 py-0.5 rounded border border-success/30 bg-surface font-label text-label-sm text-on-surface hover:border-primary hover:text-primary"
                      >
                        <span className="font-mono text-mono-sm text-outline">{ct.code}</span>
                        <span>{ct.serviceName}</span>
                        <ExternalLink className="w-3 h-3 text-outline" />
                      </Link>
                    ))}
                    {(() => {
                      const docs = Array.from(
                        new Set(createdTasks.flatMap((ct) => ct.requiredDocs))
                      );
                      if (docs.length === 0) return null;
                      const latest = createdTasks[0];
                      const waMessage = buildWhatsAppDocsUrl({
                        phone: latest.clientPhone,
                        clientName: latest.clientName,
                        serviceName: createdTasks.map((ct) => ct.serviceName).join(', '),
                        docs,
                      }).message;
                      return (
                        <button
                          type="button"
                          onClick={() =>
                            openWhatsAppWithPicker({
                              clientName: latest.clientName,
                              contacts: {
                                name: latest.clientName,
                                phone: latest.clientPhone,
                                contacts: latest.clientContacts,
                              },
                              message: waMessage,
                              title: 'Send Required Docs on WhatsApp',
                            })
                          }
                          className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded border border-success bg-surface text-success hover:bg-success hover:text-on-success font-label text-label-sm transition-colors"
                        >
                          <WhatsAppIcon className="w-3.5 h-3.5" />
                          <span>WhatsApp Docs ({docs.length})</span>
                        </button>
                      );
                    })()}
                  </div>
                  <button
                    type="button"
                    onClick={() => setCreatedTasks([])}
                    className="font-label text-label-sm text-on-surface-variant hover:underline"
                  >
                    Dismiss
                  </button>
                </div>
              )}

              <div className="flex flex-wrap items-center justify-between gap-gutter-sm">
                <Button
                  type="submit"
                  loading={saving}
                  disabled={creatingQuote || !clientId || selectedCreateServices.length === 0}
                >
                  {selectedCreateServices.length > 1
                    ? `Create ${selectedCreateServices.length} Tasks`
                    : 'Create Task'}
                </Button>

                <div className="flex items-center gap-gutter-sm">
                  <Button
                    type="button"
                    loading={creatingQuote}
                    disabled={saving || !clientId || selectedCreateServices.length === 0}
                    onClick={handleCreateQuotation}
                    className="bg-tertiary text-on-tertiary border-tertiary hover:opacity-90 focus-visible:ring-tertiary"
                  >
                    <FilePlus2 className="w-4 h-4" aria-hidden="true" />
                    <span>Create Quotation</span>
                  </Button>
                  <Link
                    href={backHref}
                    className="inline-flex items-center justify-center px-gutter-md py-1.5 rounded bg-surface text-on-surface border border-outline-variant hover:bg-surface-container-low font-label text-label-lg"
                  >
                    Close
                  </Link>
                </div>
              </div>
            </footer>
          </form>
        ) : (
          /* Edit Mode */
          <form
            onSubmit={handleSubmit}
            className="max-w-4xl mx-auto rounded-lg border border-outline-variant bg-surface p-gutter-lg space-y-gutter-lg"
          >
            <DraftBanner
              restoredFromDraft={editDraftRestored}
              savedAt={editDraftSavedAt}
              onDiscard={() =>
                discardEditDraft(() => {
                  setClientId(initialData.clientId || clients[0]?.id || '');
                  setServiceCategoryId(initialData.serviceCategoryId || services[0]?.id || '');
                  setPriority(initialData.priority);
                  setDueDate(initialData.dueDate);
                  setDescription(initialData.description);
                  setSteps(
                    initialData.checklistSteps.length > 0
                      ? initialData.checklistSteps
                      : (
                          services.find(
                            (s) => s.id === (initialData.serviceCategoryId || services[0]?.id)
                          )?.defaultChecklistSteps || []
                        ).map((label) => ({ label, isVerified: false }))
                  );
                })
              }
            />
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-gutter-md">
              <div className="space-y-1">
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
                  className="w-full px-gutter-md py-gutter-sm rounded border border-outline-variant bg-surface text-on-surface font-body text-body-md"
                >
                  {clientOptions.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.label}
                    </option>
                  ))}
                </select>
              </div>

              <div className="space-y-1">
                <label className="block font-label text-label-lg text-on-surface">
                  Service Type <span className="text-error">*</span>
                </label>
                <select
                  required
                  value={serviceCategoryId}
                  onChange={(e) => setServiceCategoryId(e.target.value)}
                  className="w-full px-gutter-md py-gutter-sm rounded border border-outline-variant bg-surface text-on-surface font-body text-body-md"
                >
                  {services.map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.name}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-gutter-md">
              <div className="space-y-1">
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

              <div className="space-y-1">
                <div className="flex items-center justify-between gap-2">
                  <label className="block font-label text-label-lg text-on-surface">
                    Due Date <span className="text-error">*</span>
                  </label>
                  <button
                    type="button"
                    onClick={() =>
                      setDueDate(calculateDueDateFromDuration(selectedSingleService?.durationDays))
                    }
                    className="font-label text-label-sm text-primary hover:underline"
                  >
                    +{getEffectiveDurationDays(selectedSingleService?.durationDays)}d
                  </button>
                </div>
                <input
                  type="date"
                  required
                  value={dueDate}
                  onChange={(e) => setDueDate(e.target.value)}
                  className="w-full px-gutter-md py-gutter-sm rounded border border-outline-variant bg-surface text-on-surface font-body text-body-md tabular-nums"
                />
              </div>
            </div>

            <div className="space-y-1">
              <label className="block font-label text-label-lg text-on-surface">
                Notes &amp; Instructions
              </label>
              <textarea
                rows={3}
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                className="w-full px-gutter-md py-gutter-sm rounded border border-outline-variant bg-surface text-on-surface font-body text-body-md"
              />
            </div>

            <div className="space-y-2 border-t border-outline-variant pt-gutter-md">
              <div className="flex items-center justify-between">
                <h2 className="font-headline text-headline-sm text-on-surface">
                  Required Checklist Steps
                </h2>
                <button
                  type="button"
                  onClick={() => setSteps((prev) => [...prev, { label: '', isVerified: false }])}
                  className="inline-flex items-center gap-1 font-label text-label-md text-primary hover:underline"
                >
                  <Plus className="w-4 h-4" />
                  <span>Add Step</span>
                </button>
              </div>

              <ul className="space-y-2">
                {steps.map((step, idx) => (
                  <li key={idx} className="flex items-center gap-2">
                    <span className="font-mono text-mono-sm text-outline w-5 text-right shrink-0">
                      {idx + 1}.
                    </span>
                    <input
                      type="text"
                      value={step.label}
                      onChange={(e) =>
                        setSteps((prev) =>
                          prev.map((s, i) => (i === idx ? { ...s, label: e.target.value } : s))
                        )
                      }
                      className="flex-1 px-2.5 py-1.5 rounded border border-outline-variant bg-surface font-body text-body-md text-on-surface"
                    />
                    <button
                      type="button"
                      onClick={() => setSteps((prev) => prev.filter((_, i) => i !== idx))}
                      aria-label={`Remove step ${idx + 1}`}
                      className="inline-flex items-center justify-center w-8 h-8 rounded text-on-surface-variant hover:bg-error-container/50 hover:text-error"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </li>
                ))}
              </ul>
            </div>

            <div className="flex items-center justify-end gap-gutter-sm pt-gutter-sm border-t border-outline-variant">
              <Link
                href={backHref}
                className="inline-flex items-center justify-center px-gutter-md py-1.5 rounded bg-surface text-on-surface border border-outline-variant hover:bg-surface-container-low font-label text-label-lg"
              >
                Cancel
              </Link>
              <Button type="submit" loading={saving}>
                Save Changes
              </Button>
            </div>
          </form>
        )}
      </main>
    </>
  );
}
