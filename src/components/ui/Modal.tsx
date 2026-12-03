'use client';

import React from 'react';
import * as Dialog from '@radix-ui/react-dialog';
import { X } from 'lucide-react';
import { cn } from '@/lib/utils';

interface ModalProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  title: string;
  description?: string;
  maxWidthClass?: string;
  children: React.ReactNode;
}

export function Modal({
  open,
  onOpenChange,
  title,
  description,
  maxWidthClass = 'max-w-md',
  children,
}: ModalProps) {
  return (
    <Dialog.Root open={open} onOpenChange={onOpenChange}>
      <Dialog.Portal>
        <Dialog.Overlay className="fixed inset-0 z-40 bg-black/40" />
        <Dialog.Content
          className={cn(
            'fixed left-1/2 top-1/2 z-50 w-[calc(100%-2rem)] -translate-x-1/2 -translate-y-1/2 rounded-md bg-surface border border-outline-variant shadow-overlay p-gutter-xl space-y-gutter-lg focus:outline-none',
            maxWidthClass
          )}
        >
          <div className="flex items-start justify-between gap-gutter-md">
            <div className="space-y-gutter-xs">
              <Dialog.Title className="font-headline text-headline-md text-on-surface">
                {title}
              </Dialog.Title>
              {description && (
                <Dialog.Description className="font-body text-body-md text-on-surface-variant">
                  {description}
                </Dialog.Description>
              )}
            </div>
            <Dialog.Close
              aria-label="Close modal"
              className="inline-flex items-center justify-center w-8 h-8 rounded text-on-surface-variant hover:bg-surface-container"
            >
              <X className="w-4 h-4" aria-hidden="true" />
            </Dialog.Close>
          </div>
          {children}
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}
