import type {
  ClientType,
  OrgType,
  PaymentMode,
  PaymentStatus,
  QuotationFeeType,
} from '@/models/constants';
import type { ClientContactPerson } from '@/lib/clients/contact-helpers';

export interface PaymentLineItemDTO {
  id?: string;
  title: string;
  description: string;
  feeType: QuotationFeeType;
  qty: number;
  rate: number;
  amount: number;
}

export interface PaymentInstallmentDTO {
  id: string;
  receiptNo: string;
  amount: number;
  mode: PaymentMode;
  reference: string;
  paidAt: string;
  note: string;
  recordedById: string;
  recordedByName: string;
}

export interface PaymentRecordDTO {
  id: string;
  code: string;
  clientId: string;
  clientName: string;
  clientPhone: string;
  clientContacts?: ClientContactPerson[];
  clientType: ClientType;
  clientOrgType?: OrgType;
  clientRegistrationNumber?: string;
  clientContactPerson?: string;
  clientEmail?: string;
  clientCity?: string;
  taskId: string | null;
  taskCode: string | null;
  quotationId?: string | null;
  title: string;
  lineItems?: PaymentLineItemDTO[];
  discount?: number;
  billedAmount: number;
  paidAmount: number;
  balanceAmount: number;
  status: PaymentStatus;
  isOverdue: boolean;
  dueDate: string | null;
  lastPaidAt: string | null;
  notes: string;
  installments: PaymentInstallmentDTO[];
  createdByName: string;
  createdAt: string;
  updatedAt: string;
}

export interface PaymentSummaryKPI {
  totalBilled: number;
  totalCollected: number;
  totalPending: number;
  overdueAmount: number;
  overdueCount: number;
  unpaidCount: number;
  partialCount: number;
  paidCount: number;
  waivedCount: number;
  totalCount: number;
}

export type PaymentScopeFilter = 'all' | 'unpaid' | 'partial' | 'paid' | 'overdue' | 'waived';
export type PaymentSortOption = 'created_desc' | 'due_asc' | 'balance_desc' | 'billed_desc';

export interface PaymentFilterParams {
  scope?: string;
  clientId?: string;
  linked?: string;
  q?: string;
  sort?: string;
  page?: number;
  limit?: number;
}

const IST_DATE_KEY_FMT = new Intl.DateTimeFormat('en-CA', {
  timeZone: 'Asia/Kolkata',
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
});

function toIstDateKey(date: Date): string {
  return IST_DATE_KEY_FMT.format(date);
}

export function computePaymentStatus(
  billedAmount: number,
  paidAmount: number,
  currentStatus?: PaymentStatus
): PaymentStatus {
  if (currentStatus === 'WAIVED') return 'WAIVED';
  if (billedAmount >= 0 && paidAmount >= billedAmount) return 'PAID';
  if (paidAmount > 0) return 'PARTIAL';
  return 'UNPAID';
}

export function isPaymentOverdue(
  status: PaymentStatus,
  dueDate: Date | string | null | undefined,
  nowMs: number = Date.now()
): boolean {
  if (status !== 'UNPAID' && status !== 'PARTIAL') return false;
  if (!dueDate) return false;
  const parsed = typeof dueDate === 'string' ? new Date(dueDate) : dueDate;
  if (Number.isNaN(parsed.getTime())) return false;
  return toIstDateKey(parsed) < toIstDateKey(new Date(nowMs));
}

export function computePaymentKpis(records: PaymentRecordDTO[]): PaymentSummaryKPI {
  let totalBilled = 0;
  let totalCollected = 0;
  let totalPending = 0;
  let overdueAmount = 0;
  let overdueCount = 0;
  let unpaidCount = 0;
  let partialCount = 0;
  let paidCount = 0;
  let waivedCount = 0;

  for (const r of records) {
    if (r.status !== 'WAIVED') {
      totalBilled += r.billedAmount;
      totalPending += r.balanceAmount;
    } else if (r.paidAmount > 0) {
      totalBilled += r.paidAmount;
    }
    totalCollected += r.paidAmount;

    if (r.isOverdue) {
      overdueAmount += r.balanceAmount;
      overdueCount += 1;
    }
    if (r.status === 'UNPAID') unpaidCount += 1;
    else if (r.status === 'PARTIAL') partialCount += 1;
    else if (r.status === 'PAID') paidCount += 1;
    else if (r.status === 'WAIVED') waivedCount += 1;
  }

  return {
    totalBilled,
    totalCollected,
    totalPending,
    overdueAmount,
    overdueCount,
    unpaidCount,
    partialCount,
    paidCount,
    waivedCount,
    totalCount: records.length,
  };
}

export function filterAndSortPayments(
  records: PaymentRecordDTO[],
  params: PaymentFilterParams
): PaymentRecordDTO[] {
  const scope = (params.scope || 'all').toLowerCase();
  const clientId = params.clientId || 'all';
  const linked = params.linked || 'all';
  const query = (params.q || '').trim().toLowerCase();
  const sort = params.sort || 'created_desc';

  const filtered = records.filter((r) => {
    if (scope === 'unpaid' && r.status !== 'UNPAID') return false;
    if (scope === 'partial' && r.status !== 'PARTIAL') return false;
    if (scope === 'paid' && r.status !== 'PAID') return false;
    if (scope === 'waived' && r.status !== 'WAIVED') return false;
    if (scope === 'overdue' && !r.isOverdue) return false;

    if (clientId !== 'all' && r.clientId !== clientId) return false;
    if (linked === 'task' && !r.taskId) return false;
    if (linked === 'general' && r.taskId) return false;

    if (query) {
      const hay = [
        r.code,
        r.title,
        r.clientName,
        r.taskCode || '',
        r.notes || '',
        ...r.installments.map((inst) => `${inst.reference || ''} ${inst.receiptNo || ''}`),
      ]
        .join(' ')
        .toLowerCase();
      if (!hay.includes(query)) return false;
    }

    return true;
  });

  filtered.sort((a, b) => {
    if (sort === 'due_asc') {
      const aTime = a.dueDate ? new Date(a.dueDate).getTime() : Number.MAX_SAFE_INTEGER;
      const bTime = b.dueDate ? new Date(b.dueDate).getTime() : Number.MAX_SAFE_INTEGER;
      if (aTime !== bTime) return aTime - bTime;
      return new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime();
    }
    if (sort === 'balance_desc') {
      if (b.balanceAmount !== a.balanceAmount) return b.balanceAmount - a.balanceAmount;
      return b.billedAmount - a.billedAmount;
    }
    if (sort === 'billed_desc') {
      if (b.billedAmount !== a.billedAmount) return b.billedAmount - a.billedAmount;
      return b.balanceAmount - a.balanceAmount;
    }
    return new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime();
  });

  return filtered;
}
