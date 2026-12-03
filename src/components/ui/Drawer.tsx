'use client';

import React from 'react';
import * as Dialog from '@radix-ui/react-dialog';
import { X } from 'lucide-react';
import { cn } from '@/lib/utils';

interface SlideOverDrawerProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  title: string;
  subtitle?: string;
  widthClass?: string;
  headerActions?: React.ReactNode;
  children: React.ReactNode;
}

export function SlideOverDrawer({
  open,
  onOpenChange,
  title,
  subtitle,
  widthClass = 'max-w-[460px]',
  headerActions,
  children,
}: SlideOverDrawerProps) {
  return (
    <Dialog.Root open={open} onOpenChange={onOpenChange}>
      <Dialog.Portal>
        <Dialog.Overlay className="fixed inset-0 z-40 bg-black/35 transition-opacity duration-surface-enter" />
        <Dialog.Content
          className={cn(
            'fixed inset-y-0 right-0 z-50 w-full bg-surface border-l border-outline-variant shadow-overlay flex flex-col focus:outline-none',
            widthClass
          )}
        >
          <header className="px-gutter-lg py-gutter-md border-b border-outline-variant flex items-start justify-between gap-gutter-md shrink-0">
            <div className="min-w-0">
              <Dialog.Title className="font-headline text-headline-sm text-on-surface truncate">
                {title}
              </Dialog.Title>
              {subtitle && (
                <Dialog.Description className="font-body text-body-sm text-on-surface-variant mt-0.5 truncate">
                  {subtitle}
                </Dialog.Description>
              )}
            </div>
            <div className="flex items-center gap-gutter-xs shrink-0">
              {headerActions}
              <Dialog.Close
                aria-label="Close drawer"
                className="inline-flex items-center justify-center w-7 h-7 rounded text-on-surface-variant hover:bg-surface-container hover:text-on-surface transition-colors duration-state-change"
              >
                <X className="w-4 h-4" aria-hidden="true" />
              </Dialog.Close>
            </div>
          </header>
          <div className="flex-1 overflow-y-auto p-gutter-lg">{children}</div>
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}
