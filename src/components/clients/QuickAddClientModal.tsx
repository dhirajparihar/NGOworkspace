'use client';

import React from 'react';
import { Modal } from '@/components/ui/Modal';
import { ClientCreateForm, CreatedClientDTO } from './ClientCreateForm';

export function QuickAddClientModal({
  open,
  onOpenChange,
  onCreated,
  isAdmin = false,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onCreated: (client: CreatedClientDTO) => void;
  isAdmin?: boolean;
}) {
  return (
    <Modal
      open={open}
      onOpenChange={onOpenChange}
      title="Add New NGO Client"
      description="Create an NGO profile. Records marked Client can be selected immediately for tasks."
      maxWidthClass="max-w-lg"
    >
      <ClientCreateForm
        compact
        isAdmin={isAdmin}
        defaultClientType="CLIENT"
        submitLabel="Create & Save"
        onCancel={() => onOpenChange(false)}
        onCreated={(client) => {
          onCreated(client);
          onOpenChange(false);
        }}
      />
    </Modal>
  );
}
