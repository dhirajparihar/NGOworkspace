'use client';

import React, { createContext, useCallback, useContext, useState } from 'react';
import { Copy, ExternalLink } from 'lucide-react';
import { Modal } from '@/components/ui/Modal';
import { Button } from '@/components/ui/Button';
import { WhatsAppIcon } from '@/components/ui/WhatsAppIcon';
import { useToast } from '@/components/ui/Toast';
import {
  ClientContactsSource,
  getWhatsAppRecipients,
  WhatsAppRecipientOption,
} from '@/lib/clients/contact-helpers';

export interface OpenWhatsAppPickerParams {
  clientName: string;
  contacts?: ClientContactsSource;
  message: string;
  title?: string;
}

interface PendingWhatsAppDialog {
  clientName: string;
  title: string;
  message: string;
  recipients: WhatsAppRecipientOption[];
}

interface WhatsAppContextValue {
  openWhatsAppWithPicker: (params: OpenWhatsAppPickerParams) => void;
}

const WhatsAppPickerContext = createContext<WhatsAppContextValue | null>(null);

export function WhatsAppPickerProvider({ children }: { children: React.ReactNode }) {
  const { showToast } = useToast();
  const [dialog, setDialog] = useState<PendingWhatsAppDialog | null>(null);

  const openWhatsAppWithPicker = useCallback(
    (params: OpenWhatsAppPickerParams) => {
      const recipients = getWhatsAppRecipients(
        params.contacts || { name: params.clientName }
      );
      const encoded = encodeURIComponent(params.message);

      if (recipients.length === 0) {
        window.open(`https://wa.me/?text=${encoded}`, '_blank', 'noopener,noreferrer');
        showToast('No WhatsApp number saved — pick recipient inside WhatsApp.', 'info');
        return;
      }

      if (recipients.length === 1) {
        window.open(
          `https://wa.me/${recipients[0].normalizedWaPhone}?text=${encoded}`,
          '_blank',
          'noopener,noreferrer'
        );
        return;
      }

      setDialog({
        clientName: params.clientName,
        title: params.title || 'Select WhatsApp Recipient',
        message: params.message,
        recipients,
      });
    },
    [showToast]
  );

  function launchRecipient(normalizedWaPhone: string) {
    if (!dialog) return;
    const encoded = encodeURIComponent(dialog.message);
    window.open(
      `https://wa.me/${normalizedWaPhone}?text=${encoded}`,
      '_blank',
      'noopener,noreferrer'
    );
    setDialog(null);
  }

  return (
    <WhatsAppPickerContext.Provider value={{ openWhatsAppWithPicker }}>
      {children}

      <Modal
        open={Boolean(dialog)}
        onOpenChange={(open) => {
          if (!open) setDialog(null);
        }}
        title={dialog?.title || 'Select WhatsApp Recipient'}
        description={
          dialog
            ? `Choose who should receive this WhatsApp message for ${dialog.clientName}:`
            : undefined
        }
      >
        {dialog && (
          <div className="space-y-gutter-md">
            <div className="divide-y divide-outline-variant rounded-md border border-outline-variant overflow-hidden">
              {dialog.recipients.map((r) => (
                <button
                  key={r.key}
                  type="button"
                  onClick={() => launchRecipient(r.normalizedWaPhone)}
                  className="w-full px-gutter-md py-2.5 text-left bg-surface hover:bg-surface-container-low flex items-center justify-between gap-gutter-md transition-colors"
                >
                  <div className="min-w-0 space-y-0.5">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span className="font-label text-label-lg text-on-surface truncate">
                        {r.name}
                      </span>
                      {r.role && (
                        <span className="px-1.5 py-0.5 rounded bg-surface-container border border-outline-variant font-label text-label-sm text-on-surface-variant">
                          {r.role}
                        </span>
                      )}
                    </div>
                    <p className="font-mono text-mono-sm text-on-surface-variant tabular-nums">
                      {r.rawPhone}
                    </p>
                  </div>
                  <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded bg-success-container text-on-success-container font-label text-label-sm shrink-0">
                    <WhatsAppIcon className="w-3.5 h-3.5" />
                    <span>Send</span>
                    <ExternalLink className="w-3 h-3" aria-hidden="true" />
                  </span>
                </button>
              ))}
            </div>

            <div className="flex flex-wrap items-center justify-between gap-gutter-sm pt-gutter-xs border-t border-outline-variant">
              <Button
                type="button"
                size="sm"
                variant="secondary"
                onClick={async () => {
                  await navigator.clipboard.writeText(dialog.message);
                  showToast('WhatsApp message copied to clipboard.');
                }}
              >
                <Copy className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Copy Message</span>
              </Button>
              <div className="flex items-center gap-gutter-xs">
                <Button
                  type="button"
                  size="sm"
                  variant="ghost"
                  onClick={() => {
                    const encoded = encodeURIComponent(dialog.message);
                    window.open(`https://wa.me/?text=${encoded}`, '_blank', 'noopener,noreferrer');
                    setDialog(null);
                  }}
                >
                  <span>Pick manually in WhatsApp</span>
                </Button>
                <Button type="button" size="sm" variant="secondary" onClick={() => setDialog(null)}>
                  Cancel
                </Button>
              </div>
            </div>
          </div>
        )}
      </Modal>
    </WhatsAppPickerContext.Provider>
  );
}

export function useWhatsAppSender(): WhatsAppContextValue {
  const ctx = useContext(WhatsAppPickerContext);
  if (!ctx) {
    throw new Error('useWhatsAppSender must be used inside WhatsAppPickerProvider');
  }
  return ctx;
}
