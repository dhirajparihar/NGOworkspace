'use client';

import React from 'react';
import { Button } from '@/components/ui/Button';
import { Modal } from '@/components/ui/Modal';
import { Textarea } from '@/components/ui/FormControls';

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
  busy,
}: {
  releaseOpen: boolean;
  onCloseRelease: () => void;
  handoverNote: string;
  onHandoverNoteChange: (val: string) => void;
  handoverErr: string;
  requireHandoverNote: boolean;
  onReleaseSubmit: (e: React.FormEvent) => void;
  busy: boolean;
}) {
  return (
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
  );
}
