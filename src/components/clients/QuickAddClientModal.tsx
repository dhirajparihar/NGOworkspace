'use client';

import React from 'react';
import { Modal } from '@/components/ui/Modal';
import { ClientCreateForm, CreatedClientDTO } from './ClientCreateForm';

export function QuickAddClientModal({
  open,
  onOpenChange,
  onCreated,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onCreated: (client: CreatedClientDTO) => void;
}) {
  return (
    <Modal
      open={open}
      onOpenChange={onOpenChange}
      title="Add New NGO Client"
      description="Create an active NGO client profile and select it immediately."
      maxWidthClass="max-w-lg"
    >
      <ClientCreateForm
        compact
        submitLabel="Create & Select Client"
        onCancel={() => onOpenChange(false)}
        onCreated={(client) => {
          onCreated(client);
          onOpenChange(false);
        }}
      />
    </Modal>
  );
}
