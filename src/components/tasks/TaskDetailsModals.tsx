'use client';

import React from 'react';
import { Button } from '@/components/ui/Button';
import { Modal } from '@/components/ui/Modal';
import { Select, Textarea } from '@/components/ui/FormControls';

export function TaskDetailsModals({
  taskCode,
  isAdmin,
  teammates,
  requireHandoverNote,
  busy,
  releaseOpen,
  onReleaseOpenChange,
  handoverNote,
  onHandoverNoteChange,
  handoverError,
  onReleaseSubmit,
  reassignOpen,
  onReassignOpenChange,
  targetOwnerId,
  onTargetOwnerChange,
  reassignNote,
  onReassignNoteChange,
  onReassignSubmit,
}: {
  taskCode: string;
  isAdmin: boolean;
  teammates: Array<{ id: string; name: string }>;
  requireHandoverNote: boolean;
  busy: boolean;
  releaseOpen: boolean;
  onReleaseOpenChange: (open: boolean) => void;
  handoverNote: string;
  onHandoverNoteChange: (val: string) => void;
  handoverError: string;
  onReleaseSubmit: (e: React.FormEvent) => void;
  reassignOpen: boolean;
  onReassignOpenChange: (open: boolean) => void;
  targetOwnerId: string;
  onTargetOwnerChange: (val: string) => void;
  reassignNote: string;
  onReassignNoteChange: (val: string) => void;
  onReassignSubmit: (e: React.FormEvent) => void;
}) {
  return (
    <>
      <Modal
        open={releaseOpen}
        onOpenChange={onReleaseOpenChange}
        title="Release Task with Handover"
        description={`This clears your ownership and returns ${taskCode} to the Open Pool. All progress, documents, and history are preserved.`}
      >
        <form onSubmit={onReleaseSubmit} className="space-y-gutter-lg" noValidate>
          <div className="space-y-gutter-xs">
            <label className="block font-label text-label-md text-on-surface">
              Handover Note {requireHandoverNote && <span className="text-error">*</span>}
            </label>
            <Textarea
              rows={4}
              value={handoverNote}
              onChange={(e) => onHandoverNoteChange(e.target.value)}
              placeholder="Summarize completed steps, pending items, and next actions for the next consultant..."
            />
            {handoverError && <p className="font-body text-body-sm text-error">{handoverError}</p>}
          </div>
          <div className="flex justify-end gap-gutter-sm">
            <Button type="button" variant="secondary" onClick={() => onReleaseOpenChange(false)}>
              Cancel
            </Button>
            <Button type="submit" loading={busy}>
              Confirm Release
            </Button>
          </div>
        </form>
      </Modal>

      <Modal
        open={reassignOpen}
        onOpenChange={onReassignOpenChange}
        title={isAdmin ? 'Assign / Reassign Owner' : 'Transfer Task'}
      >
        <form onSubmit={onReassignSubmit} className="space-y-gutter-lg">
          <div className="space-y-gutter-xs">
            <label className="block font-label text-label-md text-on-surface">New Owner</label>
            <Select
              value={targetOwnerId}
              onChange={(e) => onTargetOwnerChange(e.target.value)}
            >
              <option value="">Return to Open Pool (Unassigned)</option>
              {teammates.map((t) => (
                <option key={t.id} value={t.id}>
                  {t.name}
                </option>
              ))}
            </Select>
          </div>
          <div className="space-y-gutter-xs">
            <label className="block font-label text-label-md text-on-surface">
              Assignment Note (optional)
            </label>
            <Textarea
              rows={3}
              value={reassignNote}
              onChange={(e) => onReassignNoteChange(e.target.value)}
              placeholder="Optional context for the incoming owner..."
            />
          </div>
          <div className="flex justify-end gap-gutter-sm">
            <Button type="button" variant="secondary" onClick={() => onReassignOpenChange(false)}>
              Cancel
            </Button>
            <Button type="submit" loading={busy}>
              Confirm Assignment
            </Button>
          </div>
        </form>
      </Modal>
    </>
  );
}
