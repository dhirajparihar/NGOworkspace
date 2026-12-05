import React from 'react';
import { cn } from '@/lib/utils';
import { PAYMENT_STATUS_LABELS, PaymentStatus } from '@/models/constants';

const STATUS_STYLE: Record<PaymentStatus, { container: string; dot: string }> = {
  PAID: {
    container: 'bg-success-container text-on-success-container',
    dot: 'bg-success',
  },
  PARTIAL: {
    container: 'bg-warning-container text-on-warning-container',
    dot: 'bg-warning',
  },
  UNPAID: {
    container: 'bg-surface-container text-on-surface-variant border border-outline-variant',
    dot: 'bg-outline',
  },
  WAIVED: {
    container: 'bg-tertiary-container text-on-tertiary-container',
    dot: 'bg-tertiary',
  },
};

export function PaymentStatusBadge({
  status,
  isOverdue = false,
  className,
}: {
  status: PaymentStatus;
  isOverdue?: boolean;
  className?: string;
}) {
  if (isOverdue && (status === 'UNPAID' || status === 'PARTIAL')) {
    return (
      <span
        className={cn(
          'inline-flex items-center gap-gutter-xs px-gutter-sm py-0.5 rounded-full bg-error-container text-on-error-container font-label text-label-md whitespace-nowrap',
          className
        )}
      >
        <span className="w-1.5 h-1.5 rounded-full bg-error" aria-hidden="true" />
        <span>{status === 'PARTIAL' ? 'Overdue · Partial' : 'Overdue'}</span>
      </span>
    );
  }

  const style = STATUS_STYLE[status] || STATUS_STYLE.UNPAID;
  return (
    <span
      className={cn(
        'inline-flex items-center gap-gutter-xs px-gutter-sm py-0.5 rounded-full font-label text-label-md whitespace-nowrap',
        style.container,
        className
      )}
    >
      <span className={cn('w-1.5 h-1.5 rounded-full', style.dot)} aria-hidden="true" />
      <span>{PAYMENT_STATUS_LABELS[status] || status}</span>
    </span>
  );
}
