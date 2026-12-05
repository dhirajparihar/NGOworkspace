'use client';

import React from 'react';
import { Button } from '@/components/ui/Button';
import { Modal } from '@/components/ui/Modal';

export interface SettingsSessionItem {
  id: string;
  deviceLabel: string;
  ipAddress: string;
}

export type SettingsConfirmAction = { kind: 'revoke-session'; session: SettingsSessionItem } | null;

export function SettingsModals({
  confirmAction,
  onCloseConfirm,
  onConfirmAction,
}: {
  confirmAction: SettingsConfirmAction;
  onCloseConfirm: () => void;
  onConfirmAction: (action: NonNullable<SettingsConfirmAction>) => Promise<void>;
}) {
  return (
    <Modal
      open={Boolean(confirmAction)}
      onOpenChange={(o) => !o && onCloseConfirm()}
      title="Revoke Active Session"
      description={
        confirmAction?.kind === 'revoke-session'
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
          Revoke Session
        </Button>
      </div>
    </Modal>
  );
}
