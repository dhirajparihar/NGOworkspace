import React from 'react';
import { cn } from '@/lib/utils';
import { QUOTATION_STATUS_LABELS, QuotationStatus } from '@/models/constants';

export function QuotationStatusBadge({
  status,
  isExpired,
}: {
  status: QuotationStatus;
  isExpired?: boolean;
}) {
  if (isExpired && status !== 'CONVERTED' && status !== 'DECLINED') {
    return (
      <span className="inline-flex items-center px-2 py-0.5 rounded font-label text-label-sm bg-error-container text-on-error-container">
        Expired
      </span>
    );
  }

  const toneClass: Record<QuotationStatus, string> = {
    DRAFT: 'bg-surface-container text-on-surface-variant border border-outline-variant',
    SENT: 'bg-info-container text-on-info-container',
    ACCEPTED: 'bg-success-container text-on-success-container',
    CONVERTED: 'bg-primary-container text-on-primary-container',
    DECLINED: 'bg-error-container text-on-error-container',
    EXPIRED: 'bg-error-container text-on-error-container',
  };

  return (
    <span
      className={cn(
        'inline-flex items-center px-2 py-0.5 rounded font-label text-label-sm',
        toneClass[status]
      )}
    >
      {QUOTATION_STATUS_LABELS[status]}
    </span>
  );
}
