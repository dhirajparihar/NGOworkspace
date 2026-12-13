'use client';

import React, { useEffect, useMemo, useState } from 'react';
import { AppLink as Link } from '@/components/ui/AppLink';
import { FileDown, Plus } from 'lucide-react';
import { WhatsAppIcon } from '@/components/ui/WhatsAppIcon';
import { BillingProfileDTO, DEFAULT_BILLING_PROFILE } from '@/lib/billing/billing-types';
import { downloadInvoicePdf } from '@/lib/pdf/billing-pdf-client';
import {
  computePaymentKpis,
  PaymentRecordDTO,
} from '@/lib/payments/payment-helpers';
import {
  cn,
  formatDate,
  formatInr,
  handleRowKeyDown,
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
  PaymentTaskOption,
} from './PaymentModals';

export function ClientPaymentsTab({
  clientId,
  clientName,
  initialPayments,
  clientTasks,
  billingProfile = DEFAULT_BILLING_PROFILE,
  isAdmin = true,
}: {
  clientId: string;
  clientName: string;
  initialPayments: PaymentRecordDTO[];
  clientTasks: PaymentTaskOption[];
  billingProfile?: BillingProfileDTO;
  isAdmin?: boolean;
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

  const kpis = useMemo(() => computePaymentKpis(payments), [payments]);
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
    <div className="space-y-gutter-lg">
      {/* Header + Action */}
      <div className="flex flex-wrap items-center justify-between gap-gutter-md">
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-gutter-md flex-1">
          <div className="p-gutter-sm rounded border border-outline-variant bg-surface-container-low">
            <span className="block font-label text-label-sm text-outline uppercase">Billed</span>
            <span className="font-headline text-headline-sm text-on-surface tabular-nums">
              {formatInr(kpis.totalBilled)}
            </span>
          </div>
          <div className="p-gutter-sm rounded border border-outline-variant bg-surface-container-low">
            <span className="block font-label text-label-sm text-outline uppercase">
              Collected
            </span>
            <span className="font-headline text-headline-sm text-success tabular-nums">
              {formatInr(kpis.totalCollected)}
            </span>
          </div>
          <div className="p-gutter-sm rounded border border-outline-variant bg-surface-container-low">
            <span className="block font-label text-label-sm text-outline uppercase">
              Balance Due
            </span>
            <span className="font-headline text-headline-sm text-warning tabular-nums">
              {formatInr(kpis.totalPending)}
            </span>
          </div>
          <div className="p-gutter-sm rounded border border-outline-variant bg-surface-container-low">
            <span className="block font-label text-label-sm text-outline uppercase">Overdue</span>
            <span className="font-headline text-headline-sm text-error tabular-nums">
              {formatInr(kpis.overdueAmount)}
            </span>
          </div>
        </div>

        <Button size="sm" onClick={() => setCreateOpen(true)}>
          <Plus className="w-4 h-4" />
          <span>Record Charge</span>
        </Button>
      </div>

      {payments.length === 0 ? (
        <div className="p-gutter-xl border border-dashed border-outline-variant rounded-md text-center space-y-gutter-xs">
          <p className="font-headline text-headline-sm text-on-surface">
            No charges recorded for {clientName}
          </p>
          <p className="font-body text-body-md text-on-surface-variant">
            Log a task fee or retainer charge to track installments and payment reminders.
          </p>
        </div>
      ) : (
        <div className="overflow-x-auto border border-outline-variant rounded-md">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-outline-variant bg-surface-container-low font-label text-label-md text-on-surface-variant">
                <th className="px-gutter-md py-gutter-sm">Payment &amp; Charge</th>
                <th className="px-gutter-md py-gutter-sm">Linked Task</th>
                <th className="px-gutter-md py-gutter-sm text-right">Billed</th>
                <th className="px-gutter-md py-gutter-sm text-right">Paid</th>
                <th className="px-gutter-md py-gutter-sm text-right">Balance</th>
                <th className="px-gutter-md py-gutter-sm">Status</th>
                <th className="px-gutter-md py-gutter-sm">Due Date</th>
                <th className="px-gutter-md py-gutter-sm text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-outline-variant">
              {payments.map((p) => (
                <tr
                  key={p.id}
                  tabIndex={0}
                  onClick={() => setDrawerPaymentId(p.id)}
                  onKeyDown={(e) => handleRowKeyDown(e, () => setDrawerPaymentId(p.id))}
                  className="hover:bg-surface-container-low cursor-pointer"
                >
                  <td className="px-gutter-md py-gutter-sm">
                    <div className="flex items-center gap-gutter-sm">
                      <span className="font-mono text-mono-sm text-outline">{p.code}</span>
                      <span className="font-label text-label-lg text-on-surface">{p.title}</span>
                    </div>
                  </td>
                  <td className="px-gutter-md py-gutter-sm">
                    {p.taskId && p.taskCode ? (
                      <Link
                        href={`/tasks/${p.taskId}`}
                        onClick={(e) => e.stopPropagation()}
                        className="font-mono text-mono-sm text-primary hover:underline"
                      >
                        {p.taskCode}
                      </Link>
                    ) : (
                      <span className="font-body text-body-sm text-on-surface-variant">
                        General
                      </span>
                    )}
                  </td>
                  <td className="px-gutter-md py-gutter-sm text-right font-label text-label-md tabular-nums">
                    {formatInr(p.billedAmount)}
                  </td>
                  <td className="px-gutter-md py-gutter-sm text-right font-label text-label-md text-success tabular-nums">
                    {formatInr(p.paidAmount)}
                  </td>
                  <td
                    className={cn(
                      'px-gutter-md py-gutter-sm text-right font-label text-label-md tabular-nums',
                      p.balanceAmount > 0 ? 'text-warning' : 'text-on-surface-variant'
                    )}
                  >
                    {formatInr(p.balanceAmount)}
                  </td>
                  <td className="px-gutter-md py-gutter-sm">
                    <PaymentStatusBadge status={p.status} isOverdue={p.isOverdue} />
                  </td>
                  <td className="px-gutter-md py-gutter-sm font-body text-body-sm tabular-nums">
                    {formatDate(p.dueDate)}
                  </td>
                  <td
                    className="px-gutter-md py-gutter-sm text-right"
                    onClick={(e) => e.stopPropagation()}
                  >
                    <div className="inline-flex items-center gap-gutter-xs">
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          downloadInvoicePdf(p, billingProfile);
                        }}
                        title={`Download Invoice PDF ${p.code}`}
                        aria-label={`Download Invoice PDF ${p.code}`}
                        className="p-1.5 rounded border border-outline-variant bg-surface text-on-surface-variant hover:text-primary hover:border-primary/40"
                      >
                        <FileDown className="w-4 h-4" />
                      </button>
                      {p.status !== 'WAIVED' && p.status !== 'PAID' && p.balanceAmount > 0 && (
                        <Button
                          size="sm"
                          variant="secondary"
                          onClick={() => setInstallmentTarget(p)}
                        >
                          + Pay
                        </Button>
                      )}
                      {p.balanceAmount > 0 && p.status !== 'WAIVED' && (
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            openWhatsAppReminder(p, openWhatsAppWithPicker, billingProfile);
                          }}
                          title="Send Payment Reminder on WhatsApp"
                          aria-label="Send Payment Reminder on WhatsApp"
                          className="p-1.5 rounded border border-[#25D366]/40 bg-surface text-[#16A34A] dark:text-[#25D366] hover:bg-[#25D366]/10"
                        >
                          <WhatsAppIcon className="w-4 h-4" />
                        </button>
                      )}
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      <CreatePaymentModal
        open={createOpen}
        onOpenChange={setCreateOpen}
        onCreated={upsertPayment}
        lockedClientId={clientId}
        lockedClientName={clientName}
        tasks={clientTasks}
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
