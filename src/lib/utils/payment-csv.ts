import { sanitizeCsvCell } from '@/lib/utils';
import { PAYMENT_STATUS_LABELS, PaymentStatus } from '@/models/constants';

export interface PaymentCsvRow {
  code: string;
  clientName: string;
  title: string;
  taskCode: string | null;
  billedAmount: number;
  paidAmount: number;
  balanceAmount: number;
  status: PaymentStatus;
  dueDate: string | null;
  lastPaidAt: string | null;
  notes: string;
}

const IST_DATE_KEY_FMT = new Intl.DateTimeFormat('en-CA', {
  timeZone: 'Asia/Kolkata',
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
});

function formatIstDateOnly(date: Date | string | null): string {
  if (!date) return '';
  const d = typeof date === 'string' ? new Date(date) : date;
  if (Number.isNaN(d.getTime())) return '';
  return IST_DATE_KEY_FMT.format(d);
}

export function formatPaymentsCsv(rows: PaymentCsvRow[]): string {
  const header = [
    'Payment ID',
    'Client',
    'Charge / Service',
    'Linked Task',
    'Billed Amount (INR)',
    'Paid Amount (INR)',
    'Balance Due (INR)',
    'Status',
    'Due Date',
    'Last Payment Date',
    'Notes',
  ];
  const lines = [header.map(sanitizeCsvCell).join(',')];
  for (const r of rows) {
    lines.push(
      [
        r.code,
        r.clientName,
        r.title,
        r.taskCode || 'General Retainer',
        r.billedAmount,
        r.paidAmount,
        r.balanceAmount,
        PAYMENT_STATUS_LABELS[r.status] || r.status,
        formatIstDateOnly(r.dueDate),
        formatIstDateOnly(r.lastPaidAt),
        r.notes || '',
      ]
        .map(sanitizeCsvCell)
        .join(',')
    );
  }
  return lines.join('\r\n');
}
