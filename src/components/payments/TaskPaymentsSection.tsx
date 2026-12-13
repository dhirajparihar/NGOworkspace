'use client';

import React, { useEffect, useMemo, useState } from 'react';
import { FileDown, IndianRupee, Plus } from 'lucide-react';
import { WhatsAppIcon } from '@/components/ui/WhatsAppIcon';
import { BillingProfileDTO, DEFAULT_BILLING_PROFILE } from '@/lib/billing/billing-types';
import { ServiceFeeItemDTO } from '@/lib/services/service-fees';
import { downloadInvoicePdf } from '@/lib/pdf/billing-pdf-client';
import { PaymentRecordDTO } from '@/lib/payments/payment-helpers';
import {
  cn,
  formatDate,
  formatInr,
} from '@/lib/utils';
import { Button } from '@/components/ui/Button';
import { useWhatsAppSender } from '@/components/ui/WhatsAppPicker';
import { PaymentStatusBadge } from './PaymentStatusBadge';
import {
  AddInstallmentModal,
  CreatePaymentModal,
  EditPaymentModal,
  openWhatsAppReminder,
  PaymentDetailDrawer,
} from './PaymentModals';

function getIstDateInput(iso: string | null | undefined): string {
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

export function TaskPaymentsSection({
  taskId,
  taskCode,
  clientId,
  clientName,
  serviceName,
  servicePrice,
  serviceFeeStructure,
  taskDueDate,
  initialPayments = [],
  billingProfile = DEFAULT_BILLING_PROFILE,
  isAdmin,
}: {
  taskId: string;
  taskCode: string;
  clientId: string;
  clientName: string;
  serviceName: string;
  servicePrice?: number | null;
  serviceFeeStructure?: ServiceFeeItemDTO[];
  taskDueDate: string;
  initialPayments?: PaymentRecordDTO[];
  billingProfile?: BillingProfileDTO;
  isAdmin: boolean;
}) {
  const { openWhatsAppWithPicker } = useWhatsAppSender();
  const [payments, setPayments] = useState<PaymentRecordDTO[]>(initialPayments);
  useEffect(() => {
    setPayments(initialPayments);
  }, [initialPayments]);
  const [createOpen, setCreateOpen] = useState(false);
  const [installmentTarget, setInstallmentTarget] = useState<PaymentRecordDTO | null>(null);
  const [editTarget, setEditTarget] = useState<PaymentRecordDTO | null>(null);
  const [drawerPaymentId, setDrawerPaymentId] = useState<string | null>(null);

  const totals = useMemo(() => {
    let billed = 0;
    let paid = 0;
    let balance = 0;
    for (const p of payments) {
      if (p.status !== 'WAIVED') {
        billed += p.billedAmount;
        balance += p.balanceAmount;
      }
      paid += p.paidAmount;
    }
    return { billed, paid, balance };
  }, [payments]);

  const drawerPayment = useMemo(
    () => payments.find((p) => p.id === drawerPaymentId) || null,
    [payments, drawerPaymentId]
  );

  const upsertPayment = (updated: PaymentRecordDTO) => {
    setPayments((prev) => {
      const exists = prev.some((p) => p.id === updated.id);
      if (exists) {
        return prev.map((p) => (p.id === updated.id ? updated : p));
      }
      return [updated, ...prev];
    });
  };

  const handleDeleted = (paymentId: string) => {
    setPayments((prev) => prev.filter((p) => p.id !== paymentId));
    if (drawerPaymentId === paymentId) {
      setDrawerPaymentId(null);
    }
  };

  return (
    <div className="rounded-lg border border-outline-variant bg-surface p-gutter-lg space-y-gutter-md">
      <div className="flex items-start justify-between gap-gutter-sm">
        <div>
          <h2 className="font-headline text-headline-sm text-on-surface">Fee &amp; Payments</h2>
          <p className="font-body text-body-sm text-on-surface-variant">
            {payments.length === 0
              ? 'No fee record logged for this task yet.'
              : `${payments.length} fee record${payments.length === 1 ? '' : 's'} linked to ${taskCode}`}
          </p>
        </div>
        <Button size="sm" variant="secondary" onClick={() => setCreateOpen(true)}>
          <Plus className="w-3.5 h-3.5" />
          <span>Record Fee</span>
        </Button>
      </div>

      {payments.length > 0 && (
        <div className="grid grid-cols-3 gap-gutter-sm p-gutter-sm rounded bg-surface-container-low border border-outline-variant">
          <div>
            <span className="block font-label text-label-sm text-outline uppercase">Billed</span>
            <span className="font-label text-label-lg text-on-surface tabular-nums">
              {formatInr(totals.billed)}
            </span>
          </div>
          <div>
            <span className="block font-label text-label-sm text-outline uppercase">Paid</span>
            <span className="font-label text-label-lg text-success tabular-nums">
              {formatInr(totals.paid)}
            </span>
          </div>
          <div>
            <span className="block font-label text-label-sm text-outline uppercase">Balance</span>
            <span
              className={cn(
                'font-label text-label-lg tabular-nums',
                totals.balance > 0 ? 'text-warning' : 'text-on-surface-variant'
              )}
            >
              {formatInr(totals.balance)}
            </span>
          </div>
        </div>
      )}

      {payments.length > 0 ? (
        <div className="divide-y divide-outline-variant border border-outline-variant rounded-md overflow-hidden">
          {payments.map((p) => (
            <div
              key={p.id}
              role="button"
              tabIndex={0}
              onClick={() => setDrawerPaymentId(p.id)}
              onKeyDown={(e) => {
                if (e.key === 'Enter' || e.key === ' ') {
                  e.preventDefault();
                  setDrawerPaymentId(p.id);
                }
              }}
              className="p-gutter-md bg-surface hover:bg-surface-container-low cursor-pointer space-y-gutter-xs"
            >
              <div className="flex items-start justify-between gap-gutter-sm">
                <div className="min-w-0">
                  <div className="flex items-center gap-gutter-xs">
                    <span className="font-mono text-mono-sm text-outline">{p.code}</span>
                    <span className="font-label text-label-lg text-on-surface truncate">
                      {p.title}
                    </span>
                  </div>
                  <p className="font-body text-body-sm text-on-surface-variant tabular-nums">
                    {formatInr(p.paidAmount)} paid of {formatInr(p.billedAmount)}
                    {p.dueDate ? ` · Due ${formatDate(p.dueDate)}` : ''}
                  </p>
                </div>
                <PaymentStatusBadge status={p.status} isOverdue={p.isOverdue} />
              </div>

              <div
                className="flex flex-wrap items-center gap-gutter-xs pt-1"
                onClick={(e) => e.stopPropagation()}
              >
                <Button
                  size="sm"
                  variant="secondary"
                  onClick={() => downloadInvoicePdf(p, billingProfile)}
                >
                  <FileDown className="w-3.5 h-3.5" />
                  <span>Invoice PDF</span>
                </Button>
                {p.status !== 'WAIVED' && p.status !== 'PAID' && p.balanceAmount > 0 && (
                  <Button size="sm" variant="secondary" onClick={() => setInstallmentTarget(p)}>
                    <IndianRupee className="w-3 h-3" />
                    <span>+ Pay</span>
                  </Button>
                )}
                {p.balanceAmount > 0 && p.status !== 'WAIVED' && (
                  <Button
                    size="sm"
                    variant="secondary"
                    className="text-[#16A34A] dark:text-[#25D366] border-[#25D366]/40 hover:bg-[#25D366]/10"
                    onClick={(e) => {
                      e.stopPropagation();
                      openWhatsAppReminder(p, openWhatsAppWithPicker, billingProfile);
                    }}
                  >
                    <WhatsAppIcon className="w-3.5 h-3.5" />
                    <span>WhatsApp</span>
                  </Button>
                )}
              </div>
            </div>
          ))}
        </div>
      ) : (
        <div className="p-gutter-md rounded border border-dashed border-outline-variant bg-surface-container-low/50 space-y-gutter-xs">
          <p className="font-body text-body-sm text-on-surface-variant">
            {servicePrice != null
              ? `Standard fee for ${serviceName} is ${formatInr(servicePrice)}. Click "Record Fee" to track client payment or partial installments.`
              : `Click "Record Fee" to log charges and installments for this task.`}
          </p>
        </div>
      )}

      <CreatePaymentModal
        open={createOpen}
        onOpenChange={setCreateOpen}
        onCreated={upsertPayment}
        lockedClientId={clientId}
        lockedClientName={clientName}
        lockedTaskId={taskId}
        lockedTaskCode={taskCode}
        defaultTitle={serviceName}
        defaultBilledAmount={servicePrice != null ? String(servicePrice) : ''}
        defaultDueDate={getIstDateInput(taskDueDate)}
        defaultLineItems={
          serviceFeeStructure && serviceFeeStructure.length > 0
            ? serviceFeeStructure.map((f) => ({
                title:
                  serviceFeeStructure.length === 1 && f.label === 'Consultancy Fee'
                    ? serviceName
                    : `${serviceName} — ${f.label}`,
                feeType: f.feeType,
                qty: 1,
                rate: f.amount,
              }))
            : undefined
        }
      />

      <AddInstallmentModal
        payment={installmentTarget}
        open={Boolean(installmentTarget)}
        onOpenChange={(isOpen) => {
          if (!isOpen) setInstallmentTarget(null);
        }}
        onUpdated={upsertPayment}
      />

      <EditPaymentModal
        payment={editTarget}
        open={Boolean(editTarget)}
        onOpenChange={(isOpen) => {
          if (!isOpen) setEditTarget(null);
        }}
        onUpdated={upsertPayment}
        isAdmin={isAdmin}
      />

      <PaymentDetailDrawer
        payment={drawerPayment}
        open={Boolean(drawerPayment)}
        onOpenChange={(isOpen) => {
          if (!isOpen) setDrawerPaymentId(null);
        }}
        isAdmin={isAdmin}
        billingProfile={billingProfile}
        onAddInstallment={(p) => setInstallmentTarget(p)}
        onEdit={(p) => setEditTarget(p)}
        onUpdated={upsertPayment}
        onDeleted={handleDeleted}
      />
    </div>
  );
}
