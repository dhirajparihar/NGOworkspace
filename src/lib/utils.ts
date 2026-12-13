import type { KeyboardEvent } from 'react';
import { clsx, type ClassValue } from 'clsx';
import { extendTailwindMerge } from 'tailwind-merge';

const customTwMerge = extendTailwindMerge({
  extend: {
    classGroups: {
      'font-size': [
        {
          text: [
            'headline-lg',
            'headline-md',
            'headline-sm',
            'title-md',
            'body-lg',
            'body-md',
            'body-sm',
            'label-lg',
            'label-md',
            'label-sm',
            'mono-sm',
          ],
        },
      ],
    },
  },
});

export function cn(...inputs: ClassValue[]) {
  return customTwMerge(clsx(inputs));
}

export function getInitials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return '??';
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
}

const IST_DISPLAY_DATE_FMT = new Intl.DateTimeFormat('en-US', {
  month: 'short',
  day: '2-digit',
  year: 'numeric',
  timeZone: 'Asia/Kolkata',
});

const UTC_DISPLAY_DATE_FMT = new Intl.DateTimeFormat('en-US', {
  month: 'short',
  day: '2-digit',
  year: 'numeric',
  timeZone: 'UTC',
});

const INR_CURRENCY_FMT = new Intl.NumberFormat('en-IN', {
  style: 'currency',
  currency: 'INR',
  maximumFractionDigits: 0,
});

export function formatDate(date: Date | string | null | undefined): string {
  if (!date) return '—';
  const d = typeof date === 'string' ? new Date(date) : date;
  if (Number.isNaN(d.getTime())) return '—';
  return IST_DISPLAY_DATE_FMT.format(d);
}

export function formatUtcDate(date: Date | string | null | undefined): string {
  if (!date) return '—';
  const d = typeof date === 'string' ? new Date(date) : date;
  if (Number.isNaN(d.getTime())) return '—';
  return UTC_DISPLAY_DATE_FMT.format(d);
}

export function formatInr(amount: number | null | undefined): string {
  if (amount === null || amount === undefined || Number.isNaN(amount)) return '—';
  return INR_CURRENCY_FMT.format(amount);
}

export function formatRequiredDocsMessage(serviceName: string, docs: string[]): string {
  const cleaned = docs.map((doc) => doc.trim()).filter(Boolean);
  if (cleaned.length === 0) {
    return `Required documents for ${serviceName}: None specified`;
  }
  const lines = cleaned.map((doc, idx) => `${idx + 1}. ${doc}`);
  return `Required documents for ${serviceName}:\n${lines.join('\n')}`;
}

export function buildWhatsAppDocsUrl(params: {
  phone?: string | null;
  clientName?: string | null;
  serviceName: string;
  docs: string[];
}): { url: string; hasPhone: boolean; message: string } {
  const greeting = params.clientName?.trim() ? `Hello ${params.clientName.trim()},\n\n` : '';
  const body = formatRequiredDocsMessage(params.serviceName, params.docs);
  const message = `${greeting}${body}`;
  const normalizedPhone = normalizeWhatsAppPhone(params.phone);
  const base = normalizedPhone ? `https://wa.me/${normalizedPhone}` : 'https://wa.me/';
  return {
    url: `${base}?text=${encodeURIComponent(message)}`,
    hasPhone: Boolean(normalizedPhone),
    message,
  };
}

export function formatPaymentReminderMessage(params: {
  clientName: string;
  invoiceCode?: string | null;
  title: string;
  taskCode?: string | null;
  lineItems?: Array<{
    title: string;
    feeType?: string;
    qty?: number;
    amount: number;
  }>;
  billedAmount: number;
  paidAmount: number;
  dueDate?: Date | string | null;
  upiId?: string | null;
  consultancyName?: string | null;
  website?: string | null;
  contactPhone?: string | null;
}): string {
  const balance = Math.max(0, params.billedAmount - params.paidAmount);
  const serviceLine = params.taskCode ? `${params.title} (${params.taskCode})` : params.title;
  const invLine = params.invoiceCode ? `\nInvoice No.: ${params.invoiceCode}` : '';
  const dueLine = params.dueDate ? `\nDue Date: ${formatDate(params.dueDate)}` : '';
  const upiLine = params.upiId?.trim() ? `\nUPI ID: ${params.upiId.trim()}` : '';
  const signature = [
    params.consultancyName?.trim(),
    params.website?.trim(),
    params.contactPhone?.trim(),
  ]
    .filter(Boolean)
    .join(' | ');

  const itemLines =
    Array.isArray(params.lineItems) && params.lineItems.length > 1
      ? [
          '',
          ...params.lineItems.map((li, i) => {
            const typeLabel = li.feeType === 'STATUTORY' ? ' [Statutory / Govt Fee]' : ' [Professional Fee]';
            const qtyLabel = li.qty && li.qty > 1 ? ` x${li.qty}` : '';
            return `${i + 1}. ${li.title}${typeLabel}${qtyLabel} — ${formatInr(li.amount)}`;
          }),
        ]
      : [];

  return [
    `Hello ${params.clientName},`,
    '',
    `This is a gentle reminder regarding the fee for ${serviceLine}:${invLine}`,
    ...itemLines,
    ...(itemLines.length > 0 ? [''] : []),
    `Total Fee: ${formatInr(params.billedAmount)}`,
    `Paid So Far: ${formatInr(params.paidAmount)}`,
    `Balance Due: ${formatInr(balance)}${dueLine}${upiLine}`,
    '',
    'Kindly share the payment screenshot or UTR reference once paid. Thank you!',
    ...(signature ? ['', `— ${signature}`] : []),
  ].join('\n');
}

export function normalizeWhatsAppPhone(phone?: string | null): string | null {
  if (!phone) return null;
  const parts = phone
    .split(/[,;/\n]+/)
    .map((part) => part.trim())
    .filter(Boolean);

  for (const part of parts) {
    const digits = part.replace(/\D/g, '');
    if (digits.length === 10) return `91${digits}`;
    if (digits.length === 11 && digits.startsWith('0')) return `91${digits.slice(1)}`;
    if (digits.length >= 10) return digits;
  }
  return null;
}

export function buildWhatsAppReminderUrl(params: {
  phone?: string | null;
  clientName: string;
  invoiceCode?: string | null;
  title: string;
  taskCode?: string | null;
  lineItems?: Array<{
    title: string;
    feeType?: string;
    qty?: number;
    amount: number;
  }>;
  billedAmount: number;
  paidAmount: number;
  dueDate?: Date | string | null;
  upiId?: string | null;
  consultancyName?: string | null;
  website?: string | null;
  contactPhone?: string | null;
}): { url: string; hasPhone: boolean; message: string } {
  const message = formatPaymentReminderMessage(params);
  const normalizedPhone = normalizeWhatsAppPhone(params.phone);
  const base = normalizedPhone ? `https://wa.me/${normalizedPhone}` : 'https://wa.me/';
  return {
    url: `${base}?text=${encodeURIComponent(message)}`,
    hasPhone: Boolean(normalizedPhone),
    message,
  };
}

export function getEffectiveDurationDays(
  durationDays: number | null | undefined,
  fallbackDays = 7
): number {
  return typeof durationDays === 'number' && Number.isFinite(durationDays) && durationDays > 0
    ? Math.round(durationDays)
    : fallbackDays;
}

export function calculateDueDateFromDuration(
  durationDays: number | null | undefined,
  fallbackDays = 7,
  baseDate: Date = new Date(),
  timeZone = 'Asia/Kolkata'
): string {
  const effectiveDays = getEffectiveDurationDays(durationDays, fallbackDays);
  const target = new Date(baseDate.getTime() + effectiveDays * 86_400_000);
  return new Intl.DateTimeFormat('en-CA', {
    timeZone,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(target);
}

export function sanitizeCsvCell(value: unknown): string {
  const str = String(value ?? '');
  const formulaSafe = /^(?:[\s\u0000-\u001F]*[=+\-@]|[\s\S]*[\r\n][=+\-@])/.test(str)
    ? `'${str}`
    : str;
  return `"${formulaSafe.replace(/"/g, '""')}"`;
}

export function triggerCsvDownload(csvContent: string, filename: string): void {
  const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  link.remove();
  URL.revokeObjectURL(url);
}

export function handleRowKeyDown(e: KeyboardEvent<HTMLElement>, onActivate: () => void): void {
  if (e.key !== 'Enter' && e.key !== ' ') return;
  const target = e.target as HTMLElement | null;
  if (target && target !== e.currentTarget && target.closest('a,button,input,select,textarea')) {
    return;
  }
  e.preventDefault();
  onActivate();
}

export function formatRelativeTime(date: Date | string | null | undefined): string {
  if (!date) return 'Never';
  const d = typeof date === 'string' ? new Date(date) : date;
  const diffMs = Date.now() - d.getTime();
  if (diffMs < 60_000) return 'Just now';
  const mins = Math.floor(diffMs / 60_000);
  if (mins < 60) return `${mins}m ago`;
  const hours = Math.floor(mins / 60);
  if (hours < 24) return `${hours}h ago`;
  const days = Math.floor(hours / 24);
  if (days === 1) return 'Yesterday';
  if (days < 7) return `${days}d ago`;
  return formatDate(d);
}

export function escapeRegex(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

export function parsePaginationInput(
  pageRaw: string | number | null | undefined,
  limitRaw: string | number | null | undefined,
  defaultLimit = 25,
  maxLimit = 100
): { page: number; limit: number } {
  const parsedPage = Number(pageRaw);
  const page = Number.isFinite(parsedPage) && parsedPage >= 1 ? Math.floor(parsedPage) : 1;

  const parsedLimit = Number(limitRaw);
  const limit =
    Number.isFinite(parsedLimit) && parsedLimit >= 1
      ? Math.min(maxLimit, Math.floor(parsedLimit))
      : defaultLimit;

  return { page, limit };
}
