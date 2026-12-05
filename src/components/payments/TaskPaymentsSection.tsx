'use client';

import React, { useMemo, useState } from 'react';
import { Copy, IndianRupee, Plus } from 'lucide-react';
import { PaymentRecordDTO } from '@/lib/payments/payment-helpers';
import {
  cn,
  formatDate,
  formatInr,
  formatPaymentReminderMessage,
} from '@/lib/utils';
import { Button } from '@/components/ui/Button';
import { useToast } from '@/components/ui/Toast';
import { PaymentStatusBadge } from './PaymentStatusBadge';
import {
  AddInstallmentModal,
  CreatePaymentModal,
  EditPaymentModal,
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
  taskDueDate,
  initialPayments = [],
  isAdmin,
}: {
  taskId: string;
  taskCode: string;
  clientId: string;
  clientName: string;
  serviceName: string;
  servicePrice?: number | null;
  taskDueDate: string;
  initialPayments?: PaymentRecordDTO[];
  isAdmin: boolean;
}) {
  const { showToast } = useToast();
  const [payments, setPayments] = useState<PaymentRecordDTO[]>(initialPayments);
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

  const handleCopyReminder = async (e: React.MouseEvent, p: PaymentRecordDTO) => {
    e.stopPropagation();
    try {
      const text = formatPaymentReminderMessage({
        clientName: p.clientName,
        title: p.title,
        taskCode: p.taskCode,
        billedAmount: p.billedAmount,
        paidAmount: p.paidAmount,
        dueDate: p.dueDate,
      });
      await navigator.clipboard.writeText(text);
      showToast('WhatsApp payment reminder copied.');
    } catch {
      showToast('Unable to copy reminder.', 'error');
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
                {p.status !== 'WAIVED' && (
                  <Button size="sm" variant="secondary" onClick={() => setInstallmentTarget(p)}>
                    <IndianRupee className="w-3 h-3" />
                    <span>+ Pay</span>
                  </Button>
                )}
                {p.balanceAmount > 0 && p.status !== 'WAIVED' && (
                  <Button
                    size="sm"
                    variant="ghost"
                    onClick={(e) => handleCopyReminder(e, p)}
                  >
                    <Copy className="w-3 h-3" />
                    <span>Copy Reminder</span>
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
      />

      <AddInstallmentModal
        payment={installmentTarget}
        open={Boolean(installmentTarget)}
        onOpenChange={(isOpen) => {
          if (!isOpen) setInstallmentTarget(null);
        }}
        onUpdated={upsertPayment}
      />

      {isAdmin && (
        <EditPaymentModal
          payment={editTarget}
          open={Boolean(editTarget)}
          onOpenChange={(isOpen) => {
            if (!isOpen) setEditTarget(null);
          }}
          onUpdated={upsertPayment}
        />
      )}

      <PaymentDetailDrawer
        payment={drawerPayment}
        open={Boolean(drawerPayment)}
        onOpenChange={(isOpen) => {
          if (!isOpen) setDrawerPaymentId(null);
        }}
        isAdmin={isAdmin}
        onAddInstallment={(p) => setInstallmentTarget(p)}
        onEdit={isAdmin ? (p) => setEditTarget(p) : undefined}
        onUpdated={upsertPayment}
        onDeleted={isAdmin ? handleDeleted : undefined}
      />
    </div>
  );
}
