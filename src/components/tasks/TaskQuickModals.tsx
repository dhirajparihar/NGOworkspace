'use client';

import React from 'react';
import Link from 'next/link';
import { Clock, FileText, Plus } from 'lucide-react';
import { Button } from '@/components/ui/Button';
import { Modal } from '@/components/ui/Modal';
import { Input, Select, Textarea } from '@/components/ui/FormControls';
import { QuickAddClientModal } from '@/components/clients/QuickAddClientModal';
import { CreatedClientDTO } from '@/components/clients/ClientCreateForm';
import {
  calculateDueDateFromDuration,
  formatInr,
  getEffectiveDurationDays,
} from '@/lib/utils';

export interface QuickTaskFormState {
  title: string;
  clientId: string;
  serviceCategoryId: string;
  initialOwnerId: string;
  dueDate: string;
}

export interface QuickServiceOption {
  id: string;
  name: string;
  price?: number | null;
  durationDays?: number | null;
  requiredDocuments?: string[];
}

export function TaskQuickModals({
  releaseOpen,
  onCloseRelease,
  handoverNote,
  onHandoverNoteChange,
  handoverErr,
  requireHandoverNote,
  onReleaseSubmit,
  createOpen,
  onCreateOpenChange,
  quickForm,
  onQuickFormChange,
  onQuickCreateSubmit,
  clientOptions,
  services,
  teammates,
  currentUserId,
  addClientOpen,
  onAddClientOpenChange,
  onClientCreated,
  isAdmin = false,
  busy,
}: {
  releaseOpen: boolean;
  onCloseRelease: () => void;
  handoverNote: string;
  onHandoverNoteChange: (val: string) => void;
  handoverErr: string;
  requireHandoverNote: boolean;
  onReleaseSubmit: (e: React.FormEvent) => void;
  createOpen: boolean;
  onCreateOpenChange: (open: boolean) => void;
  quickForm: QuickTaskFormState;
  onQuickFormChange: (next: QuickTaskFormState) => void;
  onQuickCreateSubmit: (e: React.FormEvent) => void;
  clientOptions: Array<{ id: string; name: string }>;
  services: QuickServiceOption[];
  teammates: Array<{ id: string; name: string }>;
  currentUserId: string;
  addClientOpen: boolean;
  onAddClientOpenChange: (open: boolean) => void;
  onClientCreated: (client: CreatedClientDTO) => void;
  isAdmin?: boolean;
  busy: boolean;
}) {
  const [dueDateCustomized, setDueDateCustomized] = React.useState(false);
  React.useEffect(() => {
    if (!createOpen) {
      setDueDateCustomized(false);
    }
  }, [createOpen]);
  const selectedService = services.find((s) => s.id === quickForm.serviceCategoryId) || null;
  return (
    <>
      <Modal
        open={releaseOpen}
        onOpenChange={(o) => !o && onCloseRelease()}
        title="Release Task with Handover"
        description="Clears your ownership and returns this task to the Open Pool with all history preserved."
      >
        <form onSubmit={onReleaseSubmit} className="space-y-gutter-md" noValidate>
          <div className="space-y-1">
            <label className="block font-label text-label-md text-on-surface">
              Handover Note {requireHandoverNote && <span className="text-error">*</span>}
            </label>
            <Textarea
              rows={4}
              value={handoverNote}
              onChange={(e) => onHandoverNoteChange(e.target.value)}
              placeholder="Summarize completed steps and what remains..."
            />
            {handoverErr && <p className="font-body text-body-sm text-error">{handoverErr}</p>}
          </div>
          <div className="flex justify-end gap-gutter-sm">
            <Button type="button" variant="secondary" onClick={onCloseRelease}>
              Cancel
            </Button>
            <Button type="submit" loading={busy}>
              Confirm Release
            </Button>
          </div>
        </form>
      </Modal>

      <Modal
        open={createOpen}
        onOpenChange={onCreateOpenChange}
        title="Create Task"
        description="Auto-loads standard checklist steps for the selected NGO service."
      >
        <form onSubmit={onQuickCreateSubmit} className="space-y-gutter-md">
          <div className="space-y-1">
            <label className="block font-label text-label-md text-on-surface">
              Task Title <span className="text-error">*</span>
            </label>
            <Input
              type="text"
              required
              value={quickForm.title}
              onChange={(e) => onQuickFormChange({ ...quickForm, title: e.target.value })}
              placeholder="e.g. Q4 FCRA Receipt Reconciliation"
            />
          </div>

          <div className="grid grid-cols-2 gap-gutter-md">
            <div className="space-y-1">
              <div className="flex items-center justify-between gap-1">
                <label className="block font-label text-label-md text-on-surface">
                  NGO / Client <span className="text-error">*</span>
                </label>
                <button
                  type="button"
                  onClick={() => onAddClientOpenChange(true)}
                  className="inline-flex items-center gap-0.5 font-label text-label-md text-primary hover:underline"
                >
                  <Plus className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>New Client</span>
                </button>
              </div>
              <Select
                required
                value={quickForm.clientId}
                onChange={(e) => onQuickFormChange({ ...quickForm, clientId: e.target.value })}
                className="px-gutter-sm"
              >
                {clientOptions.length === 0 && <option value="">No active clients yet</option>}
                {clientOptions.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name}
                  </option>
                ))}
              </Select>
            </div>
            <div className="space-y-1">
              <label className="block font-label text-label-md text-on-surface">
                Service Type <span className="text-error">*</span>
              </label>
              <Select
                required
                value={quickForm.serviceCategoryId}
                onChange={(e) => {
                  const nextId = e.target.value;
                  const nextSvc = services.find((s) => s.id === nextId);
                  const nextDue = !dueDateCustomized
                    ? calculateDueDateFromDuration(nextSvc?.durationDays)
                    : quickForm.dueDate;
                  onQuickFormChange({
                    ...quickForm,
                    serviceCategoryId: nextId,
                    dueDate: nextDue,
                  });
                }}
                className="px-gutter-sm"
              >
                {services.length === 0 && <option value="">No active services</option>}
                {services.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.name}
                  </option>
                ))}
              </Select>
            </div>
          </div>

          {selectedService &&
            (selectedService.price !== null ||
              selectedService.durationDays ||
              (selectedService.requiredDocuments &&
                selectedService.requiredDocuments.length > 0)) && (
              <div className="rounded border border-outline-variant bg-surface-container-low px-gutter-md py-gutter-sm space-y-1">
                <div className="flex flex-wrap items-center gap-gutter-sm font-label text-label-sm text-on-surface">
                  {selectedService.price !== null && selectedService.price !== undefined && (
                    <span>Fee: {formatInr(selectedService.price)}</span>
                  )}
                  {selectedService.durationDays && (
                    <span className="inline-flex items-center gap-1 text-on-surface-variant">
                      <Clock className="w-3 h-3" aria-hidden="true" />
                      <span>
                        {selectedService.durationDays} day
                        {selectedService.durationDays === 1 ? '' : 's'}
                      </span>
                    </span>
                  )}
                </div>
                {selectedService.requiredDocuments &&
                  selectedService.requiredDocuments.length > 0 && (
                    <div className="flex items-start gap-1 font-body text-body-sm text-on-surface-variant">
                      <FileText className="w-3.5 h-3.5 text-primary shrink-0 mt-0.5" aria-hidden="true" />
                      <span>
                        <strong>Docs:</strong> {selectedService.requiredDocuments.join(', ')}
                      </span>
                    </div>
                  )}
              </div>
            )}

          <div className="grid grid-cols-2 gap-gutter-md">
            <div className="space-y-1">
              <label className="block font-label text-label-md text-on-surface">Assign To</label>
              <Select
                value={quickForm.initialOwnerId}
                onChange={(e) =>
                  onQuickFormChange({ ...quickForm, initialOwnerId: e.target.value })
                }
                className="px-gutter-sm"
              >
                <option value="">Available Pool (Unassigned)</option>
                {teammates.map((t) => (
                  <option key={t.id} value={t.id}>
                    {t.id === currentUserId ? `Myself (${t.name})` : t.name}
                  </option>
                ))}
              </Select>
            </div>
            <div className="space-y-1">
              <label className="block font-label text-label-md text-on-surface">Due Date</label>
              <Input
                type="date"
                required
                value={quickForm.dueDate}
                onChange={(e) => {
                  setDueDateCustomized(true);
                  onQuickFormChange({ ...quickForm, dueDate: e.target.value });
                }}
                className="px-gutter-sm tabular-nums"
              />
              <div className="flex items-center justify-between gap-2 font-body text-body-sm text-on-surface-variant">
                <span>
                  {dueDateCustomized
                    ? 'Custom date selected'
                    : selectedService?.durationDays && selectedService.durationDays > 0
                      ? `Auto: +${selectedService.durationDays}d from service`
                      : 'Default: +7d'}
                </span>
                {dueDateCustomized && (
                  <button
                    type="button"
                    onClick={() => {
                      onQuickFormChange({
                        ...quickForm,
                        dueDate: calculateDueDateFromDuration(selectedService?.durationDays),
                      });
                      setDueDateCustomized(false);
                    }}
                    className="font-label text-label-md text-primary hover:underline shrink-0"
                  >
                    Reset to +{getEffectiveDurationDays(selectedService?.durationDays)}d
                  </button>
                )}
              </div>
            </div>
          </div>

          <div className="flex items-center justify-between pt-gutter-sm border-t border-outline-variant">
            <Link
              href="/tasks/new"
              className="font-label text-label-md text-primary hover:underline"
            >
              Open Full Form
            </Link>
            <div className="flex gap-gutter-sm">
              <Button type="button" variant="secondary" onClick={() => onCreateOpenChange(false)}>
                Cancel
              </Button>
              <Button
                type="submit"
                loading={busy}
                disabled={clientOptions.length === 0 || services.length === 0}
              >
                Create Task
              </Button>
            </div>
          </div>
        </form>
      </Modal>

      <QuickAddClientModal
        open={addClientOpen}
        onOpenChange={onAddClientOpenChange}
        onCreated={onClientCreated}
        isAdmin={isAdmin}
      />
    </>
  );
}
