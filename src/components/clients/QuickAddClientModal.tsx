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
      description="Create an NGO Client or Lead profile. Both can be selected for tasks and quotations."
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
