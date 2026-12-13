'use client';

import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { AppLink as Link } from '@/components/ui/AppLink';
import * as Dialog from '@radix-ui/react-dialog';
import {
  CheckCircle2,
  Download,
  Edit3,
  IndianRupee,
  Plus,
  Printer,
  Trash2,
  X,
} from 'lucide-react';
import { WhatsAppIcon } from '@/components/ui/WhatsAppIcon';
import { OpenWhatsAppPickerParams, useWhatsAppSender } from '@/components/ui/WhatsAppPicker';
import {
  PAYMENT_MODE_LABELS,
  PAYMENT_MODES,
  PaymentMode,
  QUOTATION_FEE_TYPE_LABELS,
  QuotationFeeType,
} from '@/models/constants';
import { PaymentInstallmentDTO, PaymentRecordDTO } from '@/lib/payments/payment-helpers';
import { ServiceFeeItemDTO } from '@/lib/services/service-fees';
import { BillingProfileDTO, DEFAULT_BILLING_PROFILE } from '@/lib/billing/billing-types';
import { buildWhatsAppReceiptUrl } from '@/lib/billing/whatsapp-messages';
import {
  downloadInvoicePdf,
  downloadReceiptPdf,
  previewInvoicePdf,
} from '@/lib/pdf/billing-pdf-client';
import {
  buildWhatsAppReminderUrl,
  cn,
  formatDate,
  formatInr,
} from '@/lib/utils';
import { Modal } from '@/components/ui/Modal';
import { Button } from '@/components/ui/Button';
import { DraftBanner } from '@/components/ui/DraftBanner';
import { useToast } from '@/components/ui/Toast';
import { clearDraft, readDraft, writeDraft } from '@/lib/draft-storage';
import { PaymentStatusBadge } from './PaymentStatusBadge';

export interface PaymentClientOption {
  id: string;
  name: string;
}

export interface PaymentTaskOption {
  id: string;
  code: string;
  clientId: string;
  dueDate: string | null;
  serviceName?: string;
  servicePrice?: number | null;
  serviceFeeStructure?: ServiceFeeItemDTO[];
}

const EMPTY_CLIENTS: PaymentClientOption[] = [];
const EMPTY_TASKS: PaymentTaskOption[] = [];

function getTodayIstInput(): string {
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Kolkata',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(new Date());
}

function toDateInputValue(iso: string | null | undefined): string {
  if (!iso) return '';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '';
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Kolkata',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(d);
}

async function readPaymentResponse(res: Response, fallbackMessage: string) {
  const data = await res.json().catch(() => ({}));
  if (res.status === 401) {
    if (typeof window !== 'undefined') {
      const next = encodeURIComponent(window.location.pathname + window.location.search);
      setTimeout(() => {
        window.location.assign(`/login?next=${next}`);
      }, 900);
    }
    throw new Error(
      data?.error?.message || 'Your session has expired or signed out. Please sign in again.'
    );
  }
  if (!res.ok) {
    throw new Error(data?.error?.message || fallbackMessage);
  }
  return data;
}

export function openWhatsAppReminder(
  payment: PaymentRecordDTO,
  openWhatsAppWithPicker: (params: OpenWhatsAppPickerParams) => void,
  billingProfile?: BillingProfileDTO
): void {
  const { message } = buildWhatsAppReminderUrl({
    phone: payment.clientPhone,
    clientName: payment.clientName,
    invoiceCode: payment.code,
    title: payment.title,
    taskCode: payment.taskCode,
    lineItems: payment.lineItems,
    billedAmount: payment.billedAmount,
    paidAmount: payment.paidAmount,
    dueDate: payment.dueDate,
    upiId: billingProfile?.upiId,
    consultancyName: billingProfile?.consultancyName,
    website: billingProfile?.website,
    contactPhone: billingProfile?.phone,
  });
  openWhatsAppWithPicker({
    clientName: payment.clientName,
    contacts: {
      name: payment.clientName,
      contactPerson: payment.clientContactPerson,
      phone: payment.clientPhone,
      contacts: payment.clientContacts,
    },
    message,
    title: `Send Reminder (${payment.code}) on WhatsApp`,
  });
}

export function openWhatsAppReceipt(
  payment: PaymentRecordDTO,
  installment: PaymentInstallmentDTO,
  billingProfile: BillingProfileDTO,
  openWhatsAppWithPicker: (params: OpenWhatsAppPickerParams) => void
): void {
  const { message } = buildWhatsAppReceiptUrl({
    phone: payment.clientPhone,
    clientName: payment.clientName,
    receiptNo: installment.receiptNo,
    invoiceCode: payment.code,
    title: payment.title,
    installmentAmount: installment.amount,
    mode: installment.mode,
    reference: installment.reference,
    paidAt: installment.paidAt,
    totalBilled: payment.billedAmount,
    totalPaid: payment.paidAmount,
    consultancyName: billingProfile.consultancyName,
    website: billingProfile.website,
    contactPhone: billingProfile.phone,
  });
  openWhatsAppWithPicker({
    clientName: payment.clientName,
    contacts: {
      name: payment.clientName,
      contactPerson: payment.clientContactPerson,
      phone: payment.clientPhone,
      contacts: payment.clientContacts,
    },
    message,
    title: `Send Receipt ${installment.receiptNo} on WhatsApp`,
  });
}

export function CreatePaymentModal({
  open,
  onOpenChange,
  onCreated,
  clients = EMPTY_CLIENTS,
  tasks = EMPTY_TASKS,
  lockedClientId,
  lockedClientName,
  lockedTaskId,
  lockedTaskCode,
  defaultTitle = '',
  defaultBilledAmount = '',
  defaultDueDate = '',
  defaultLineItems,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onCreated: (payment: PaymentRecordDTO) => void;
  clients?: PaymentClientOption[];
  tasks?: PaymentTaskOption[];
  lockedClientId?: string;
  lockedClientName?: string;
  lockedTaskId?: string | null;
  lockedTaskCode?: string | null;
  defaultTitle?: string;
  defaultBilledAmount?: string;
  defaultDueDate?: string;
  defaultLineItems?: Array<{
    title: string;
    feeType: QuotationFeeType;
    qty: number;
    rate: number;
  }>;
}) {
  const { showToast } = useToast();
  const [clientId, setClientId] = useState(lockedClientId || '');
  const [taskId, setTaskId] = useState(lockedTaskId || '');
  const [title, setTitle] = useState(defaultTitle);
  const [billedAmount, setBilledAmount] = useState(defaultBilledAmount);
  const [dueDate, setDueDate] = useState(defaultDueDate);
  const [lineItems, setLineItems] = useState<
    Array<{ title: string; feeType: QuotationFeeType; qty: number; rate: number }>
  >(defaultLineItems || []);
  const [notes, setNotes] = useState('');

  const [recordInitial, setRecordInitial] = useState(false);
  const [initialAmount, setInitialAmount] = useState('');
  const [initialMode, setInitialMode] = useState<PaymentMode>('UPI');
  const [initialReference, setInitialReference] = useState('');
  const [initialPaidAt, setInitialPaidAt] = useState(getTodayIstInput);
  const [initialNote, setInitialNote] = useState('');

  const [submitting, setSubmitting] = useState(false);
  const firstClientId = clients[0]?.id ?? '';

  const draftKey = `ngo_draft:payment:create:${lockedTaskId || lockedClientId || 'global'}`;
  const draftReadyRef = useRef(false);
  const [restoredFromDraft, setRestoredFromDraft] = useState(false);
  const [draftSavedAt, setDraftSavedAt] = useState<number | null>(null);

  const resetDefaults = useCallback(() => {
    setClientId(lockedClientId || firstClientId);
    setTaskId(lockedTaskId || '');
    setTitle(defaultTitle);
    setBilledAmount(defaultBilledAmount);
    setDueDate(defaultDueDate);
    setLineItems(defaultLineItems || []);
    setNotes('');
    setRecordInitial(false);
    setInitialAmount(defaultBilledAmount);
    setInitialMode('UPI');
    setInitialReference('');
    setInitialPaidAt(getTodayIstInput());
    setInitialNote('');
  }, [
    lockedClientId,
    lockedTaskId,
    defaultTitle,
    defaultBilledAmount,
    defaultDueDate,
    defaultLineItems,
    firstClientId,
  ]);

  useEffect(() => {
    if (!open) {
      draftReadyRef.current = false;
      return;
    }

    const saved = readDraft<{
      clientId: string;
      taskId: string;
      title: string;
      billedAmount: string;
      dueDate: string;
      notes: string;
      recordInitial: boolean;
      initialAmount: string;
      initialMode: PaymentMode;
      initialReference: string;
      initialPaidAt: string;
      initialNote: string;
    }>(draftKey);

    if (saved) {
      setClientId(lockedClientId || saved.data.clientId || firstClientId);
      setTaskId(lockedTaskId || saved.data.taskId || '');
      setTitle(saved.data.title ?? defaultTitle);
      setBilledAmount(saved.data.billedAmount ?? defaultBilledAmount);
      setDueDate(saved.data.dueDate ?? defaultDueDate);
      setNotes(saved.data.notes ?? '');
      setRecordInitial(Boolean(saved.data.recordInitial));
      setInitialAmount(saved.data.initialAmount ?? defaultBilledAmount);
      setInitialMode(saved.data.initialMode || 'UPI');
      setInitialReference(saved.data.initialReference ?? '');
      setInitialPaidAt(saved.data.initialPaidAt || getTodayIstInput());
      setInitialNote(saved.data.initialNote ?? '');
      setRestoredFromDraft(true);
      setDraftSavedAt(saved.savedAt);
    } else {
      resetDefaults();
      setRestoredFromDraft(false);
      setDraftSavedAt(null);
    }
    draftReadyRef.current = true;
  }, [
    open,
    draftKey,
    lockedClientId,
    lockedTaskId,
    defaultTitle,
    defaultBilledAmount,
    defaultDueDate,
    firstClientId,
    resetDefaults,
  ]);

  useEffect(() => {
    if (!open || !draftReadyRef.current) return;
    const hasChanges =
      (title.trim() !== '' && title !== defaultTitle) ||
      (billedAmount !== '' && billedAmount !== defaultBilledAmount) ||
      notes.trim() !== '' ||
      recordInitial ||
      initialReference.trim() !== '';

    if (!hasChanges) return;

    const timer = setTimeout(() => {
      const savedAt = writeDraft(draftKey, {
        clientId,
        taskId,
        title,
        billedAmount,
        dueDate,
        notes,
        recordInitial,
        initialAmount,
        initialMode,
        initialReference,
        initialPaidAt,
        initialNote,
      });
      if (savedAt) setDraftSavedAt(savedAt);
    }, 350);

    return () => clearTimeout(timer);
  }, [
    open,
    draftKey,
    clientId,
    taskId,
    title,
    defaultTitle,
    billedAmount,
    defaultBilledAmount,
    dueDate,
    notes,
    recordInitial,
    initialAmount,
    initialMode,
    initialReference,
    initialPaidAt,
    initialNote,
  ]);

  const availableTasks = useMemo(() => {
    if (!clientId) return [];
    return tasks.filter((t) => t.clientId === clientId);
  }, [tasks, clientId]);

  const handleTaskSelect = (selectedTaskId: string) => {
    setTaskId(selectedTaskId);
    const chosen = tasks.find((t) => t.id === selectedTaskId);
    if (!chosen) {
      setLineItems([]);
      return;
    }
    if (!title.trim() || title === defaultTitle) {
      setTitle(chosen.serviceName || chosen.code);
    }
    if (chosen.serviceFeeStructure && chosen.serviceFeeStructure.length > 0) {
      const nextItems = chosen.serviceFeeStructure.map((f) => ({
        title:
          chosen.serviceFeeStructure!.length === 1 && f.label === 'Consultancy Fee'
            ? chosen.serviceName || f.label
            : `${chosen.serviceName || chosen.code} — ${f.label}`,
        feeType: f.feeType,
        qty: 1,
        rate: f.amount,
      }));
      setLineItems(nextItems);
    } else {
      setLineItems([]);
    }
    if ((!billedAmount || billedAmount === '0') && chosen.servicePrice != null) {
      setBilledAmount(String(chosen.servicePrice));
      setInitialAmount(String(chosen.servicePrice));
    }
    if (!dueDate && chosen.dueDate) {
      setDueDate(toDateInputValue(chosen.dueDate));
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const parsedBilled = Number(billedAmount);
    if (!clientId) {
      showToast('Please select a client.', 'error');
      return;
    }
    if (!title.trim()) {
      showToast('Charge title is required.', 'error');
      return;
    }
    if (!Number.isFinite(parsedBilled) || parsedBilled < 0) {
      showToast('Enter a valid billed amount.', 'error');
      return;
    }

    let initialInstallmentPayload:
      | {
          amount: number;
          mode: PaymentMode;
          reference: string;
          paidAt: string;
          note: string;
        }
      | undefined;

    if (recordInitial) {
      const parsedInitial = Number(initialAmount);
      if (!Number.isFinite(parsedInitial) || parsedInitial <= 0) {
        showToast('Initial payment amount must be greater than zero.', 'error');
        return;
      }
      if (!initialPaidAt) {
        showToast('Payment date is required.', 'error');
        return;
      }
      initialInstallmentPayload = {
        amount: parsedInitial,
        mode: initialMode,
        reference: initialReference.trim(),
        paidAt: initialPaidAt,
        note: initialNote.trim(),
      };
    }

    setSubmitting(true);
    try {
      const res = await fetch('/api/payments', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          clientId,
          taskId: lockedTaskId || taskId || null,
          title: title.trim(),
          billedAmount: parsedBilled,
          dueDate: dueDate || null,
          notes: notes.trim(),
          ...(lineItems.length > 0 ? { lineItems } : {}),
          ...(initialInstallmentPayload ? { initialInstallment: initialInstallmentPayload } : {}),
        }),
      });
      const data = await readPaymentResponse(res, 'Failed to record fee.');
      clearDraft(draftKey);
      showToast(`Created ${data.payment.code} for ${data.payment.title}.`);
      onCreated(data.payment);
      onOpenChange(false);
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Unable to save payment.', 'error');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <Modal
      open={open}
      onOpenChange={onOpenChange}
      title={lockedTaskCode ? `Record Fee for ${lockedTaskCode}` : 'Record Charge / Payment'}
      description="Track a service fee or client retainer and optionally log an immediate payment."
      maxWidthClass="max-w-lg"
    >
      <form onSubmit={handleSubmit} className="space-y-gutter-md max-h-[75vh] overflow-y-auto pr-1">
        <DraftBanner
          restoredFromDraft={restoredFromDraft}
          savedAt={draftSavedAt}
          onDiscard={() => {
            clearDraft(draftKey);
            resetDefaults();
            setRestoredFromDraft(false);
            setDraftSavedAt(null);
          }}
        />
        {lockedClientId ? (
          <div className="p-gutter-sm rounded bg-surface-container-low border border-outline-variant flex items-center justify-between text-body-sm">
            <span className="text-on-surface-variant">Client</span>
            <span className="font-label text-label-lg text-on-surface">
              {lockedClientName || 'Selected Client'}
            </span>
          </div>
        ) : (
          <div>
            <label className="block font-label text-label-md text-on-surface-variant mb-1">
              NGO / Client *
            </label>
            <select
              value={clientId}
              onChange={(e) => {
                setClientId(e.target.value);
                setTaskId('');
              }}
              required
              className="w-full pl-gutter-sm pr-7 py-2 rounded border border-outline bg-surface text-body-md text-on-surface focus:outline-none focus:ring-2 focus:ring-primary"
            >
              <option value="">Select NGO / Client...</option>
              {clients.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}
                </option>
              ))}
            </select>
          </div>
        )}

        {lockedTaskId ? (
          <div className="p-gutter-sm rounded bg-surface-container-low border border-outline-variant flex items-center justify-between text-body-sm">
            <span className="text-on-surface-variant">Linked Task</span>
            <span className="font-mono text-mono-sm text-primary font-medium">
              {lockedTaskCode || 'Task'}
            </span>
          </div>
        ) : (
          <div>
            <label className="block font-label text-label-md text-on-surface-variant mb-1">
              Linked Task (Optional)
            </label>
            <select
              value={taskId}
              onChange={(e) => handleTaskSelect(e.target.value)}
              disabled={!clientId}
              className="w-full pl-gutter-sm pr-7 py-2 rounded border border-outline bg-surface text-body-md text-on-surface focus:outline-none focus:ring-2 focus:ring-primary disabled:opacity-60"
            >
              <option value="">General Retainer / Standalone Charge</option>
              {availableTasks.map((t) => (
                <option key={t.id} value={t.id}>
                  {t.code} — {t.serviceName || 'Deliverable'}
                </option>
              ))}
            </select>
          </div>
        )}

        <div>
          <label className="block font-label text-label-md text-on-surface-variant mb-1">
            Charge / Service Title *
          </label>
          <input
            type="text"
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            required
            placeholder="e.g., 12A Registration Fee or Annual Retainer"
            className="w-full px-gutter-sm py-2 rounded border border-outline bg-surface text-body-md text-on-surface focus:outline-none focus:ring-2 focus:ring-primary"
          />
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-gutter-md">
          <div>
            <label className="block font-label text-label-md text-on-surface-variant mb-1">
              Billed Amount (₹) *
            </label>
            <input
              type="number"
              min="0"
              step="1"
              value={billedAmount}
              onChange={(e) => setBilledAmount(e.target.value)}
              required
              placeholder="15000"
              className="w-full px-gutter-sm py-2 rounded border border-outline bg-surface text-body-md text-on-surface tabular-nums focus:outline-none focus:ring-2 focus:ring-primary"
            />
          </div>
          <div>
            <label className="block font-label text-label-md text-on-surface-variant mb-1">
              Due Date (Optional)
            </label>
            <input
              type="date"
              value={dueDate}
              onChange={(e) => setDueDate(e.target.value)}
              className="w-full px-gutter-sm py-2 rounded border border-outline bg-surface text-body-md text-on-surface focus:outline-none focus:ring-2 focus:ring-primary"
            />
          </div>
        </div>

        {lineItems.length > 0 && (
          <div className="rounded border border-outline-variant bg-surface-container-low p-gutter-sm space-y-1">
            <span className="block font-label text-label-sm text-on-surface-variant">
              Itemized Service Fee Breakdown ({lineItems.length})
            </span>
            <ul className="space-y-1 text-body-sm">
              {lineItems.map((li, idx) => (
                <li key={idx} className="flex items-center justify-between gap-2">
                  <span className="text-on-surface truncate">
                    {li.title}{' '}
                    <span className="text-outline">
                      ({QUOTATION_FEE_TYPE_LABELS[li.feeType]})
                    </span>
                  </span>
                  <span className="font-label text-on-surface tabular-nums shrink-0">
                    {formatInr(li.rate * li.qty)}
                  </span>
                </li>
              ))}
            </ul>
          </div>
        )}

        <div>
          <label className="block font-label text-label-md text-on-surface-variant mb-1">
            Notes (Optional)
          </label>
          <input
            type="text"
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
            placeholder="Agreed milestone terms, GST note, etc."
            className="w-full px-gutter-sm py-2 rounded border border-outline bg-surface text-body-md text-on-surface focus:outline-none focus:ring-2 focus:ring-primary"
          />
        </div>

        <div className="pt-gutter-sm border-t border-outline-variant space-y-gutter-sm">
          <label className="inline-flex items-center gap-gutter-sm cursor-pointer">
            <input
              type="checkbox"
              checked={recordInitial}
              onChange={(e) => {
                const checked = e.target.checked;
                setRecordInitial(checked);
                if (checked && !initialAmount && billedAmount) {
                  setInitialAmount(billedAmount);
                }
              }}
              className="w-4 h-4 rounded border-outline bg-surface text-primary focus:ring-primary"
            />
            <span className="font-label text-label-lg text-on-surface">
              Record payment received right now
            </span>
          </label>

          {recordInitial && (
            <div className="p-gutter-md rounded border border-outline-variant bg-surface-container-low space-y-gutter-sm">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-gutter-sm">
                <div>
                  <label className="block font-label text-label-sm text-on-surface-variant mb-1">
                    Amount Received (₹) *
                  </label>
                  <input
                    type="number"
                    min="1"
                    step="1"
                    value={initialAmount}
                    onChange={(e) => setInitialAmount(e.target.value)}
                    required={recordInitial}
                    className="w-full px-gutter-sm py-1.5 rounded border border-outline bg-surface text-body-md text-on-surface tabular-nums focus:outline-none focus:ring-2 focus:ring-primary"
                  />
                </div>
                <div>
                  <label className="block font-label text-label-sm text-on-surface-variant mb-1">
                    Mode *
                  </label>
                  <select
                    value={initialMode}
                    onChange={(e) => setInitialMode(e.target.value as PaymentMode)}
                    className="w-full pl-gutter-sm pr-7 py-1.5 rounded border border-outline bg-surface text-body-md text-on-surface focus:outline-none focus:ring-2 focus:ring-primary"
                  >
                    {PAYMENT_MODES.map((m) => (
                      <option key={m} value={m}>
                        {PAYMENT_MODE_LABELS[m]}
                      </option>
                    ))}
                  </select>
                </div>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-gutter-sm">
                <div>
                  <label className="block font-label text-label-sm text-on-surface-variant mb-1">
                    UTR / Reference No.
                  </label>
                  <input
                    type="text"
                    value={initialReference}
                    onChange={(e) => setInitialReference(e.target.value)}
                    placeholder="e.g., UPI/432910..."
                    className="w-full px-gutter-sm py-1.5 rounded border border-outline bg-surface text-body-md text-on-surface focus:outline-none focus:ring-2 focus:ring-primary"
                  />
                </div>
                <div>
                  <label className="block font-label text-label-sm text-on-surface-variant mb-1">
                    Payment Date *
                  </label>
                  <input
                    type="date"
                    value={initialPaidAt}
                    onChange={(e) => setInitialPaidAt(e.target.value)}
                    required={recordInitial}
                    className="w-full px-gutter-sm py-1.5 rounded border border-outline bg-surface text-body-md text-on-surface focus:outline-none focus:ring-2 focus:ring-primary"
                  />
                </div>
              </div>
              <div>
                <label className="block font-label text-label-sm text-on-surface-variant mb-1">
                  Receipt Note
                </label>
                <input
                  type="text"
                  value={initialNote}
                  onChange={(e) => setInitialNote(e.target.value)}
                  placeholder="Advance token, 1st installment..."
                  className="w-full px-gutter-sm py-1.5 rounded border border-outline bg-surface text-body-md text-on-surface focus:outline-none focus:ring-2 focus:ring-primary"
                />
              </div>
            </div>
          )}
        </div>

        <div className="flex items-center justify-end gap-gutter-sm pt-gutter-sm border-t border-outline-variant">
          <Button type="button" variant="secondary" onClick={() => onOpenChange(false)}>
            Cancel
          </Button>
          <Button type="submit" loading={submitting}>
            <Plus className="w-4 h-4" />
            <span>{recordInitial ? 'Save Fee & Payment' : 'Create Fee Record'}</span>
          </Button>
        </div>
      </form>
    </Modal>
  );
}

export function AddInstallmentModal({
  payment,
  open,
  onOpenChange,
  onUpdated,
}: {
  payment: PaymentRecordDTO | null;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onUpdated: (payment: PaymentRecordDTO) => void;
}) {
  const { showToast } = useToast();
  const [amount, setAmount] = useState('');
  const [mode, setMode] = useState<PaymentMode>('UPI');
  const [reference, setReference] = useState('');
  const [paidAt, setPaidAt] = useState(getTodayIstInput);
  const [note, setNote] = useState('');
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    if (!open || !payment) return;
    setAmount(payment.balanceAmount > 0 ? String(payment.balanceAmount) : '');
    setMode('UPI');
    setReference('');
    setPaidAt(getTodayIstInput());
    setNote('');
  }, [open, payment]);

  if (!payment) return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const parsedAmount = Number(amount);
    if (!Number.isFinite(parsedAmount) || parsedAmount <= 0) {
      showToast('Enter a valid amount greater than zero.', 'error');
      return;
    }

    setSubmitting(true);
    try {
      const res = await fetch(`/api/payments/${payment.id}/installments`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          amount: parsedAmount,
          mode,
          reference: reference.trim(),
          paidAt,
          note: note.trim(),
        }),
      });
      const data = await readPaymentResponse(res, 'Failed to record payment.');
      showToast(`Recorded ${formatInr(parsedAmount)} for ${payment.code}.`);
      onUpdated(data.payment);
      onOpenChange(false);
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Unable to save installment.', 'error');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <Modal
      open={open}
      onOpenChange={onOpenChange}
      title={`Record Payment · ${payment.code}`}
      description={`${payment.clientName} — ${payment.title}`}
    >
      <form onSubmit={handleSubmit} className="space-y-gutter-md">
        <div className="p-gutter-sm rounded bg-surface-container-low border border-outline-variant flex items-center justify-between">
          <div>
            <span className="block font-label text-label-sm text-outline uppercase">
              Remaining Balance
            </span>
            <span className="font-headline text-headline-sm text-on-surface tabular-nums">
              {formatInr(payment.balanceAmount)}
            </span>
          </div>
          {payment.balanceAmount > 0 && (
            <button
              type="button"
              onClick={() => setAmount(String(payment.balanceAmount))}
              className="px-gutter-sm py-1 rounded border border-outline-variant bg-surface hover:bg-surface-container font-label text-label-md text-primary"
            >
              Fill Full Balance
            </button>
          )}
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-gutter-md">
          <div>
            <label className="block font-label text-label-md text-on-surface-variant mb-1">
              Amount Received (₹) *
            </label>
            <input
              type="number"
              min="1"
              step="1"
              value={amount}
              onChange={(e) => setAmount(e.target.value)}
              required
              className="w-full px-gutter-sm py-2 rounded border border-outline bg-surface text-body-md text-on-surface tabular-nums focus:outline-none focus:ring-2 focus:ring-primary"
            />
          </div>
          <div>
            <label className="block font-label text-label-md text-on-surface-variant mb-1">
              Payment Mode *
            </label>
            <select
              value={mode}
              onChange={(e) => setMode(e.target.value as PaymentMode)}
              className="w-full pl-gutter-sm pr-7 py-2 rounded border border-outline bg-surface text-body-md text-on-surface focus:outline-none focus:ring-2 focus:ring-primary"
            >
              {PAYMENT_MODES.map((m) => (
                <option key={m} value={m}>
                  {PAYMENT_MODE_LABELS[m]}
                </option>
              ))}
            </select>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-gutter-md">
          <div>
            <label className="block font-label text-label-md text-on-surface-variant mb-1">
              UTR / Transaction Ref
            </label>
            <input
              type="text"
              value={reference}
              onChange={(e) => setReference(e.target.value)}
              placeholder="e.g., UTR / Cheque No."
              className="w-full px-gutter-sm py-2 rounded border border-outline bg-surface text-body-md text-on-surface focus:outline-none focus:ring-2 focus:ring-primary"
            />
          </div>
          <div>
            <label className="block font-label text-label-md text-on-surface-variant mb-1">
              Payment Date *
            </label>
            <input
              type="date"
              value={paidAt}
              onChange={(e) => setPaidAt(e.target.value)}
              required
              className="w-full px-gutter-sm py-2 rounded border border-outline bg-surface text-body-md text-on-surface focus:outline-none focus:ring-2 focus:ring-primary"
            />
          </div>
        </div>

        <div>
          <label className="block font-label text-label-md text-on-surface-variant mb-1">
            Note (Optional)
          </label>
          <input
            type="text"
            value={note}
            onChange={(e) => setNote(e.target.value)}
            placeholder="Part payment / final settlement"
            className="w-full px-gutter-sm py-2 rounded border border-outline bg-surface text-body-md text-on-surface focus:outline-none focus:ring-2 focus:ring-primary"
          />
        </div>

        <div className="flex items-center justify-end gap-gutter-sm pt-gutter-sm border-t border-outline-variant">
          <Button type="button" variant="secondary" onClick={() => onOpenChange(false)}>
            Cancel
          </Button>
          <Button type="submit" loading={submitting}>
            <CheckCircle2 className="w-4 h-4" />
            <span>Save Payment</span>
          </Button>
        </div>
      </form>
    </Modal>
  );
}

export function EditPaymentModal({
  payment,
  open,
  onOpenChange,
  onUpdated,
  isAdmin = true,
}: {
  payment: PaymentRecordDTO | null;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onUpdated: (payment: PaymentRecordDTO) => void;
  isAdmin?: boolean;
}) {
  const { showToast } = useToast();
  const [title, setTitle] = useState('');
  const [billedAmount, setBilledAmount] = useState('');
  const [dueDate, setDueDate] = useState('');
  const [notes, setNotes] = useState('');
  const [waived, setWaived] = useState(false);
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    if (!open || !payment) return;
    setTitle(payment.title);
    setBilledAmount(String(payment.billedAmount));
    setDueDate(toDateInputValue(payment.dueDate));
    setNotes(payment.notes || '');
    setWaived(payment.status === 'WAIVED');
  }, [open, payment]);

  if (!payment) return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const parsedBilled = Number(billedAmount);
    if (!title.trim() || !Number.isFinite(parsedBilled) || parsedBilled < 0) {
      showToast('Enter valid title and billed amount.', 'error');
      return;
    }

    setSubmitting(true);
    try {
      const payload: Record<string, unknown> = {
        title: title.trim(),
        billedAmount: parsedBilled,
        dueDate: dueDate || null,
        notes: notes.trim(),
      };
      if (isAdmin) {
        payload.status = waived ? 'WAIVED' : 'UNPAID';
      }
      const res = await fetch(`/api/payments/${payment.id}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });
      const data = await readPaymentResponse(res, 'Failed to update payment.');
      showToast(`Updated ${data.payment.code}.`);
      onUpdated(data.payment);
      onOpenChange(false);
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Unable to update charge.', 'error');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <Modal
      open={open}
      onOpenChange={onOpenChange}
      title={`Edit Charge · ${payment.code}`}
      description={payment.clientName}
    >
      <form onSubmit={handleSubmit} className="space-y-gutter-md">
        <div>
          <label className="block font-label text-label-md text-on-surface-variant mb-1">
            Charge / Service Title *
          </label>
          <input
            type="text"
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            required
            className="w-full px-gutter-sm py-2 rounded border border-outline bg-surface text-body-md text-on-surface focus:outline-none focus:ring-2 focus:ring-primary"
          />
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-gutter-md">
          <div>
            <label className="block font-label text-label-md text-on-surface-variant mb-1">
              Billed Amount (₹) *
            </label>
            <input
              type="number"
              min="0"
              step="1"
              value={billedAmount}
              onChange={(e) => setBilledAmount(e.target.value)}
              required
              className="w-full px-gutter-sm py-2 rounded border border-outline bg-surface text-body-md text-on-surface tabular-nums focus:outline-none focus:ring-2 focus:ring-primary"
            />
          </div>
          <div>
            <label className="block font-label text-label-md text-on-surface-variant mb-1">
              Due Date
            </label>
            <input
              type="date"
              value={dueDate}
              onChange={(e) => setDueDate(e.target.value)}
              className="w-full px-gutter-sm py-2 rounded border border-outline bg-surface text-body-md text-on-surface focus:outline-none focus:ring-2 focus:ring-primary"
            />
          </div>
        </div>

        <div>
          <label className="block font-label text-label-md text-on-surface-variant mb-1">
            Notes
          </label>
          <input
            type="text"
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
            className="w-full px-gutter-sm py-2 rounded border border-outline bg-surface text-body-md text-on-surface focus:outline-none focus:ring-2 focus:ring-primary"
          />
        </div>

        {isAdmin && (
          <label className="inline-flex items-center gap-gutter-sm cursor-pointer">
            <input
              type="checkbox"
              checked={waived}
              onChange={(e) => setWaived(e.target.checked)}
              className="w-4 h-4 rounded border-outline bg-surface text-primary focus:ring-primary"
            />
            <span className="font-label text-label-lg text-on-surface">
              Mark fee as Waived / Pro Bono
            </span>
          </label>
        )}

        <div className="flex items-center justify-end gap-gutter-sm pt-gutter-sm border-t border-outline-variant">
          <Button type="button" variant="secondary" onClick={() => onOpenChange(false)}>
            Cancel
          </Button>
          <Button type="submit" loading={submitting}>
            Save Changes
          </Button>
        </div>
      </form>
    </Modal>
  );
}

export function PaymentDetailDrawer({
  payment,
  open,
  onOpenChange,
  isAdmin,
  billingProfile = DEFAULT_BILLING_PROFILE,
  onAddInstallment,
  onEdit,
  onUpdated,
  onDeleted,
}: {
  payment: PaymentRecordDTO | null;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  isAdmin: boolean;
  billingProfile?: BillingProfileDTO;
  onAddInstallment: (payment: PaymentRecordDTO) => void;
  onEdit?: (payment: PaymentRecordDTO) => void;
  onUpdated: (payment: PaymentRecordDTO) => void;
  onDeleted?: (paymentId: string) => void;
}) {
  const { showToast } = useToast();
  const { openWhatsAppWithPicker } = useWhatsAppSender();
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [deletingTxId, setDeletingTxId] = useState<string | null>(null);

  useEffect(() => {
    setConfirmDelete(false);
  }, [open, payment?.id]);

  if (!payment) return null;

  const handleDeletePayment = async () => {
    setDeleting(true);
    try {
      const res = await fetch(`/api/payments/${payment.id}`, { method: 'DELETE' });
      await readPaymentResponse(res, 'Failed to delete payment record.');
      showToast(`Deleted ${payment.code}.`);
      onDeleted?.(payment.id);
      onOpenChange(false);
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Unable to delete record.', 'error');
    } finally {
      setDeleting(false);
    }
  };

  const handleDeleteInstallment = async (txId: string) => {
    setDeletingTxId(txId);
    try {
      const res = await fetch(`/api/payments/${payment.id}/installments/${txId}`, {
        method: 'DELETE',
      });
      const data = await readPaymentResponse(res, 'Failed to remove installment.');
      showToast('Installment entry removed.');
      onUpdated(data.payment);
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Unable to remove installment.', 'error');
    } finally {
      setDeletingTxId(null);
    }
  };

  return (
    <Dialog.Root open={open} onOpenChange={onOpenChange}>
      <Dialog.Portal>
        <Dialog.Overlay className="fixed inset-0 z-40 bg-black/40" />
        <Dialog.Content className="fixed right-0 top-0 bottom-0 z-50 w-full max-w-lg bg-surface border-l border-outline-variant shadow-overlay flex flex-col focus:outline-none">
          <div className="p-gutter-lg border-b border-outline-variant flex items-start justify-between gap-gutter-md">
            <div className="space-y-1 min-w-0">
              <div className="flex items-center gap-gutter-sm flex-wrap">
                <span className="font-mono text-mono-sm text-primary font-semibold">
                  {payment.code}
                </span>
                <PaymentStatusBadge status={payment.status} isOverdue={payment.isOverdue} />
              </div>
              <Dialog.Title className="font-headline text-headline-md text-on-surface truncate">
                {payment.title}
              </Dialog.Title>
              <Dialog.Description className="font-body text-body-md text-on-surface-variant">
                <Link
                  href={`${isAdmin ? '/admin/clients' : '/workspace/clients'}/${payment.clientId}`}
                  className="text-primary hover:underline"
                >
                  {payment.clientName}
                </Link>
                {payment.taskId && payment.taskCode && (
                  <>
                    {' · '}
                    <Link href={`/tasks/${payment.taskId}`} className="text-primary hover:underline">
                      {payment.taskCode}
                    </Link>
                  </>
                )}
              </Dialog.Description>
            </div>
            <Dialog.Close
              aria-label="Close drawer"
              className="inline-flex items-center justify-center w-8 h-8 rounded text-on-surface-variant hover:bg-surface-container shrink-0"
            >
              <X className="w-4 h-4" />
            </Dialog.Close>
          </div>

          <div className="flex-1 overflow-y-auto p-gutter-lg space-y-gutter-lg">
            {/* Totals Summary */}
            <div className="grid grid-cols-3 gap-gutter-sm p-gutter-md rounded-md bg-surface-container-low border border-outline-variant">
              <div>
                <span className="block font-label text-label-sm text-outline uppercase">
                  Billed
                </span>
                <span className="font-headline text-headline-sm text-on-surface tabular-nums">
                  {formatInr(payment.billedAmount)}
                </span>
              </div>
              <div>
                <span className="block font-label text-label-sm text-outline uppercase">
                  Paid
                </span>
                <span className="font-headline text-headline-sm text-success tabular-nums">
                  {formatInr(payment.paidAmount)}
                </span>
              </div>
              <div>
                <span className="block font-label text-label-sm text-outline uppercase">
                  Balance
                </span>
                <span
                  className={cn(
                    'font-headline text-headline-sm tabular-nums',
                    payment.balanceAmount > 0 ? 'text-warning' : 'text-on-surface-variant'
                  )}
                >
                  {formatInr(payment.balanceAmount)}
                </span>
              </div>
            </div>

            {/* Metadata & Actions */}
            <div className="flex flex-wrap items-center gap-gutter-sm">
              <Button
                size="sm"
                variant="secondary"
                onClick={() => downloadInvoicePdf(payment, billingProfile)}
              >
                <Download className="w-3.5 h-3.5" />
                <span>Invoice PDF</span>
              </Button>
              <Button
                size="sm"
                variant="secondary"
                onClick={() => previewInvoicePdf(payment, billingProfile)}
              >
                <Printer className="w-3.5 h-3.5" />
                <span>Print</span>
              </Button>
              {payment.status !== 'WAIVED' && payment.status !== 'PAID' && payment.balanceAmount > 0 && (
                <Button size="sm" onClick={() => onAddInstallment(payment)}>
                  <IndianRupee className="w-3.5 h-3.5" />
                  <span>Record Payment</span>
                </Button>
              )}
              {payment.balanceAmount > 0 && payment.status !== 'WAIVED' && (
                <Button
                  size="sm"
                  variant="secondary"
                  className="text-[#16A34A] dark:text-[#25D366] border-[#25D366]/40 hover:bg-[#25D366]/10"
                  onClick={() => openWhatsAppReminder(payment, openWhatsAppWithPicker, billingProfile)}
                >
                  <WhatsAppIcon className="w-3.5 h-3.5" />
                  <span>Send on WhatsApp</span>
                </Button>
              )}
              {onEdit && (isAdmin || payment.status !== 'WAIVED') && (
                <Button size="sm" variant="secondary" onClick={() => onEdit(payment)}>
                  <Edit3 className="w-3.5 h-3.5" />
                  <span>{isAdmin ? 'Edit / Waive' : 'Edit Charge'}</span>
                </Button>
              )}
            </div>

            <div className="grid grid-cols-2 gap-gutter-md text-body-sm border border-outline-variant rounded-md p-gutter-md">
              <div>
                <span className="block font-label text-label-sm text-outline uppercase">
                  Due Date
                </span>
                <span className="font-body text-body-md text-on-surface">
                  {formatDate(payment.dueDate)}
                </span>
              </div>
              <div>
                <span className="block font-label text-label-sm text-outline uppercase">
                  Created By
                </span>
                <span className="font-body text-body-md text-on-surface">
                  {payment.createdByName}
                </span>
              </div>
              {payment.notes && (
                <div className="col-span-2 pt-gutter-xs border-t border-outline-variant">
                  <span className="block font-label text-label-sm text-outline uppercase">
                    Notes
                  </span>
                  <p className="font-body text-body-md text-on-surface mt-0.5">{payment.notes}</p>
                </div>
              )}
            </div>

            {/* Itemized Breakdown (when created from Quotation) */}
            {payment.lineItems && payment.lineItems.length > 0 && (
              <div className="space-y-gutter-xs">
                <h3 className="font-headline text-headline-sm text-on-surface">
                  Invoice Particulars ({payment.lineItems.length})
                </h3>
                <div className="border border-outline-variant rounded-md divide-y divide-outline-variant">
                  {payment.lineItems.map((li, i) => (
                    <div
                      key={li.id || i}
                      className="px-gutter-md py-gutter-sm flex items-start justify-between gap-gutter-md bg-surface"
                    >
                      <div className="min-w-0">
                        <p className="font-label text-label-md text-on-surface">{li.title}</p>
                        {li.description && (
                          <p className="font-body text-body-sm text-on-surface-variant whitespace-pre-line">
                            {li.description}
                          </p>
                        )}
                      </div>
                      <span className="font-label text-label-md text-on-surface tabular-nums shrink-0">
                        {li.qty > 1 ? `${li.qty} x ` : ''}
                        {formatInr(li.amount)}
                      </span>
                    </div>
                  ))}
                  {Boolean(payment.discount && payment.discount > 0) && (
                    <div className="px-gutter-md py-gutter-xs flex items-center justify-between bg-surface-container-low font-body text-body-sm text-success">
                      <span>Discount</span>
                      <span className="tabular-nums">-{formatInr(payment.discount)}</span>
                    </div>
                  )}
                </div>
              </div>
            )}

            {/* Installment Timeline */}
            <div className="space-y-gutter-sm">
              <div className="flex items-center justify-between">
                <h3 className="font-headline text-headline-sm text-on-surface">
                  Receipts &amp; Installment History ({payment.installments.length})
                </h3>
              </div>

              {payment.installments.length === 0 ? (
                <div className="p-gutter-md rounded border border-dashed border-outline-variant text-center font-body text-body-md text-on-surface-variant">
                  No payments logged yet. Click &ldquo;Record Payment&rdquo; above to add the first installment.
                </div>
              ) : (
                <div className="divide-y divide-outline-variant border border-outline-variant rounded-md">
                  {payment.installments.map((inst) => (
                    <div
                      key={inst.id}
                      className="p-gutter-md flex items-start justify-between gap-gutter-md bg-surface"
                    >
                      <div className="space-y-1 min-w-0">
                        <div className="flex items-center gap-gutter-sm flex-wrap">
                          <span className="font-mono text-mono-sm text-primary font-semibold">
                            {inst.receiptNo}
                          </span>
                          <span className="font-headline text-headline-sm text-success tabular-nums">
                            {formatInr(inst.amount)}
                          </span>
                          <span className="px-gutter-sm py-0.5 rounded bg-surface-container font-label text-label-sm text-on-surface-variant">
                            {PAYMENT_MODE_LABELS[inst.mode] || inst.mode}
                          </span>
                          <span className="font-body text-body-sm text-on-surface-variant">
                            {formatDate(inst.paidAt)}
                          </span>
                        </div>
                        {inst.reference && (
                          <p className="font-mono text-mono-sm text-on-surface-variant">
                            Ref: {inst.reference}
                          </p>
                        )}
                        {inst.note && (
                          <p className="font-body text-body-sm text-on-surface">{inst.note}</p>
                        )}
                        <p className="font-label text-label-sm text-outline">
                          Logged by {inst.recordedByName}
                        </p>
                      </div>
                      <div className="flex items-center gap-1 shrink-0">
                        <button
                          type="button"
                          onClick={() => downloadReceiptPdf(payment, inst, billingProfile)}
                          title={`Download Receipt ${inst.receiptNo}`}
                          aria-label={`Download Receipt ${inst.receiptNo}`}
                          className="p-1.5 rounded text-on-surface-variant hover:text-primary hover:bg-surface-container"
                        >
                          <Download className="w-4 h-4" />
                        </button>
                        <button
                          type="button"
                          onClick={() =>
                            openWhatsAppReceipt(payment, inst, billingProfile, openWhatsAppWithPicker)
                          }
                          title={`Send Receipt ${inst.receiptNo} on WhatsApp`}
                          aria-label={`Send Receipt ${inst.receiptNo} on WhatsApp`}
                          className="p-1.5 rounded text-[#16A34A] dark:text-[#25D366] hover:bg-[#25D366]/10"
                        >
                          <WhatsAppIcon className="w-4 h-4" />
                        </button>
                        {isAdmin && payment.status !== 'WAIVED' && (
                          <button
                            type="button"
                            onClick={() => handleDeleteInstallment(inst.id)}
                            disabled={deletingTxId === inst.id}
                            title="Delete installment"
                            aria-label="Delete installment"
                            className="p-1.5 rounded text-on-surface-variant hover:text-error hover:bg-error-container/40 disabled:opacity-50"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        )}
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>

          {isAdmin && onDeleted && (
            <div className="p-gutter-md border-t border-outline-variant bg-surface-container-low flex items-center justify-between gap-gutter-sm">
              {!confirmDelete ? (
                <Button
                  size="sm"
                  variant="ghost"
                  className="text-error hover:bg-error-container/40"
                  onClick={() => setConfirmDelete(true)}
                >
                  <Trash2 className="w-4 h-4" />
                  <span>Delete Fee Record</span>
                </Button>
              ) : (
                <div className="flex items-center justify-between w-full gap-gutter-sm">
                  <span className="font-label text-label-md text-error">
                    Permanently delete {payment.code}?
                  </span>
                  <div className="flex items-center gap-gutter-xs">
                    <Button
                      size="sm"
                      variant="secondary"
                      onClick={() => setConfirmDelete(false)}
                    >
                      Cancel
                    </Button>
                    <Button
                      size="sm"
                      variant="destructive"
                      loading={deleting}
                      onClick={handleDeletePayment}
                    >
                      Confirm Delete
                    </Button>
                  </div>
                </div>
              )}
            </div>
          )}
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}
