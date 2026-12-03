'use client';

import React from 'react';
import { Button } from '@/components/ui/Button';
import { Modal } from '@/components/ui/Modal';
import { Input, Textarea } from '@/components/ui/FormControls';

export interface SettingsServiceItem {
  id: string;
  name: string;
}

export interface SettingsSessionItem {
  id: string;
  deviceLabel: string;
  ipAddress: string;
}

export type SettingsConfirmAction =
  | { kind: 'deactivate-service'; service: SettingsServiceItem }
  | { kind: 'revoke-session'; session: SettingsSessionItem }
  | null;

export function SettingsModals({
  addServiceOpen,
  onAddServiceOpenChange,
  newServiceName,
  onNewServiceNameChange,
  newServiceSteps,
  onNewServiceStepsChange,
  onAddServiceSubmit,
  renameTarget,
  onCloseRename,
  renameValue,
  onRenameValueChange,
  onRenameSubmit,
  confirmAction,
  onCloseConfirm,
  onConfirmAction,
  busy,
}: {
  addServiceOpen: boolean;
  onAddServiceOpenChange: (open: boolean) => void;
  newServiceName: string;
  onNewServiceNameChange: (val: string) => void;
  newServiceSteps: string;
  onNewServiceStepsChange: (val: string) => void;
  onAddServiceSubmit: (e: React.FormEvent) => void;
  renameTarget: SettingsServiceItem | null;
  onCloseRename: () => void;
  renameValue: string;
  onRenameValueChange: (val: string) => void;
  onRenameSubmit: (e: React.FormEvent) => void;
  confirmAction: SettingsConfirmAction;
  onCloseConfirm: () => void;
  onConfirmAction: (action: NonNullable<SettingsConfirmAction>) => Promise<void>;
  busy: boolean;
}) {
  return (
    <>
      <Modal open={addServiceOpen} onOpenChange={onAddServiceOpenChange} title="Add Service Category">
        <form onSubmit={onAddServiceSubmit} className="space-y-gutter-md">
          <div className="space-y-1">
            <label className="block font-label text-label-md text-on-surface">Service Name</label>
            <Input
              type="text"
              required
              value={newServiceName}
              onChange={(e) => onNewServiceNameChange(e.target.value)}
              placeholder="e.g. CSR-1 Registration"
            />
          </div>
          <div className="space-y-1">
            <label className="block font-label text-label-md text-on-surface">
              Default Checklist Steps (one per line, optional)
            </label>
            <Textarea
              rows={3}
              value={newServiceSteps}
              onChange={(e) => onNewServiceStepsChange(e.target.value)}
              placeholder={'Verify 12A/80G certificates\nObtain DSC sign-off'}
            />
          </div>
          <div className="flex justify-end gap-gutter-sm">
            <Button type="button" variant="secondary" onClick={() => onAddServiceOpenChange(false)}>
              Cancel
            </Button>
            <Button type="submit" loading={busy}>
              Add Service
            </Button>
          </div>
        </form>
      </Modal>

      <Modal
        open={Boolean(renameTarget)}
        onOpenChange={(o) => !o && onCloseRename()}
        title="Rename Service"
      >
        <form onSubmit={onRenameSubmit} className="space-y-gutter-md">
          <Input
            type="text"
            required
            value={renameValue}
            onChange={(e) => onRenameValueChange(e.target.value)}
          />
          <div className="flex justify-end gap-gutter-sm">
            <Button type="button" variant="secondary" onClick={onCloseRename}>
              Cancel
            </Button>
            <Button type="submit">Save Name</Button>
          </div>
        </form>
      </Modal>

      <Modal
        open={Boolean(confirmAction)}
        onOpenChange={(o) => !o && onCloseConfirm()}
        title={
          confirmAction?.kind === 'deactivate-service'
            ? 'Deactivate Service Category'
            : 'Revoke Active Session'
        }
        description={
          confirmAction?.kind === 'deactivate-service'
            ? `Are you sure you want to deactivate "${confirmAction.service.name}"? Existing tasks keep their history, and the service will be hidden from new task creation.`
            : confirmAction?.kind === 'revoke-session'
              ? `Sign out "${confirmAction.session.deviceLabel}" (${confirmAction.session.ipAddress}) immediately?`
              : ''
        }
      >
        <div className="flex justify-end gap-gutter-sm pt-gutter-sm">
          <Button type="button" variant="secondary" onClick={onCloseConfirm}>
            Cancel
          </Button>
          <Button
            variant="destructive"
            onClick={async () => {
              const target = confirmAction;
              onCloseConfirm();
              if (target) {
                await onConfirmAction(target);
              }
            }}
          >
            {confirmAction?.kind === 'deactivate-service' ? 'Deactivate Service' : 'Revoke Session'}
          </Button>
        </div>
      </Modal>
    </>
  );
}
