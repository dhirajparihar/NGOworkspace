import type {
  ClientType,
  OrgType,
  QuotationFeeType,
  QuotationStatus,
} from '@/models/constants';
import type { ClientContactPerson } from '@/lib/clients/contact-helpers';

export interface QuotationLineItemDTO {
  id?: string;
  serviceCategoryId: string | null;
  serviceName?: string | null;
  title: string;
  description: string;
  feeType: QuotationFeeType;
  qty: number;
  rate: number;
  amount: number;
}

export interface QuotationDTO {
  id: string;
  code: string;
  clientId: string;
  clientName: string;
  clientType: ClientType;
  clientOrgType: OrgType;
  clientRegistrationNumber: string;
  clientContactPerson: string;
  clientPhone: string;
  clientContacts?: ClientContactPerson[];
  clientEmail: string;
  clientCity: string;
  title: string;
  status: QuotationStatus;
  isExpired: boolean;
  issueDate: string;
  validUntil: string | null;
  lineItems: QuotationLineItemDTO[];
  professionalTotal: number;
  statutoryTotal: number;
  subtotal: number;
  discount: number;
  totalAmount: number;
  includedRequiredDocs: string[];
  notes: string;
  termsAndConditions: string;
  convertedPaymentId: string | null;
  convertedInvoiceCode: string | null;
  convertedTaskIds: string[];
  convertedAt: string | null;
  createdByName: string;
  createdAt: string;
  updatedAt: string;
}

export interface QuotationSummaryKPI {
  totalCount: number;
  draftCount: number;
  sentCount: number;
  acceptedCount: number;
  convertedCount: number;
  declinedOrExpiredCount: number;
  pipelineValue: number;
  acceptedValue: number;
  convertedValue: number;
}

export type QuotationScopeFilter =
  | 'all'
  | 'draft'
  | 'sent'
  | 'accepted'
  | 'converted'
  | 'declined'
  | 'expired';

export type QuotationSortOption = 'created_desc' | 'valid_asc' | 'total_desc';

export interface QuotationFilterParams {
  scope?: string;
  clientId?: string;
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

export function isQuotationExpired(
  status: QuotationStatus,
  validUntil: Date | string | null | undefined,
  nowMs: number = Date.now()
): boolean {
  if (status === 'EXPIRED') return true;
  if (status !== 'DRAFT' && status !== 'SENT') return false;
  if (!validUntil) return false;
  const parsed = typeof validUntil === 'string' ? new Date(validUntil) : validUntil;
  if (Number.isNaN(parsed.getTime())) return false;
  return IST_DATE_KEY_FMT.format(parsed) < IST_DATE_KEY_FMT.format(new Date(nowMs));
}

export function computeQuotationTotals(
  items: Array<{ qty: number; rate: number; feeType?: QuotationFeeType }>,
  discount = 0
): {
  subtotal: number;
  professionalTotal: number;
  statutoryTotal: number;
  discount: number;
  totalAmount: number;
} {
  let professionalTotal = 0;
  let statutoryTotal = 0;

  for (const item of items) {
    const qty = Math.max(1, Number(item.qty) || 1);
    const rate = Math.max(0, Number(item.rate) || 0);
    const amount = Math.round(qty * rate * 100) / 100;
    if (item.feeType === 'STATUTORY') {
      statutoryTotal += amount;
    } else {
      professionalTotal += amount;
    }
  }

  const subtotal = Math.round((professionalTotal + statutoryTotal) * 100) / 100;
  const safeDiscount = Math.min(subtotal, Math.max(0, Number(discount) || 0));
  const totalAmount = Math.max(0, Math.round((subtotal - safeDiscount) * 100) / 100);

  return {
    subtotal,
    professionalTotal,
    statutoryTotal,
    discount: safeDiscount,
    totalAmount,
  };
}

export function computeQuotationKpis(quotations: QuotationDTO[]): QuotationSummaryKPI {
  let draftCount = 0;
  let sentCount = 0;
  let acceptedCount = 0;
  let convertedCount = 0;
  let declinedOrExpiredCount = 0;
  let pipelineValue = 0;
  let acceptedValue = 0;
  let convertedValue = 0;

  for (const q of quotations) {
    if (q.status === 'DRAFT') {
      draftCount += 1;
      pipelineValue += q.totalAmount;
    } else if (q.status === 'SENT' && !q.isExpired) {
      sentCount += 1;
      pipelineValue += q.totalAmount;
    } else if (q.status === 'ACCEPTED') {
      acceptedCount += 1;
      acceptedValue += q.totalAmount;
    } else if (q.status === 'CONVERTED') {
      convertedCount += 1;
      convertedValue += q.totalAmount;
    } else {
      declinedOrExpiredCount += 1;
    }
  }

  return {
    totalCount: quotations.length,
    draftCount,
    sentCount,
    acceptedCount,
    convertedCount,
    declinedOrExpiredCount,
    pipelineValue,
    acceptedValue,
    convertedValue,
  };
}

export function filterAndSortQuotations(
  records: QuotationDTO[],
  params: QuotationFilterParams
): QuotationDTO[] {
  const scope = (params.scope || 'all').toLowerCase();
  const clientId = params.clientId || 'all';
  const query = (params.q || '').trim().toLowerCase();
  const sort = params.sort || 'created_desc';

  const filtered = records.filter((item) => {
    if (scope === 'draft' && item.status !== 'DRAFT') return false;
    if (scope === 'sent' && (item.status !== 'SENT' || item.isExpired)) return false;
    if (scope === 'accepted' && item.status !== 'ACCEPTED') return false;
    if (scope === 'converted' && item.status !== 'CONVERTED') return false;
    if (scope === 'declined' && item.status !== 'DECLINED') return false;
    if (scope === 'expired' && !item.isExpired && item.status !== 'EXPIRED') return false;

    if (clientId !== 'all' && item.clientId !== clientId) return false;

    if (query) {
      const hay = [
        item.code,
        item.title,
        item.clientName,
        item.clientContactPerson,
        item.clientCity,
        item.convertedInvoiceCode || '',
        ...item.lineItems.map((li) => li.title),
      ]
        .join(' ')
        .toLowerCase();
      if (!hay.includes(query)) return false;
    }

    return true;
  });

  const sorted = [...filtered];
  if (sort === 'total_desc') {
    sorted.sort((a, b) => b.totalAmount - a.totalAmount);
  } else if (sort === 'valid_asc') {
    sorted.sort((a, b) => {
      if (!a.validUntil && !b.validUntil) return 0;
      if (!a.validUntil) return 1;
      if (!b.validUntil) return -1;
      return new Date(a.validUntil).getTime() - new Date(b.validUntil).getTime();
    });
  } else {
    sorted.sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());
  }

  return sorted;
}
