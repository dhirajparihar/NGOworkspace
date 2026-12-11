import { QUOTATION_FEE_TYPE_LABELS, type QuotationFeeType } from '@/models/constants';

export interface ServiceFeeItemDTO {
  label: string;
  feeType: QuotationFeeType;
  amount: number;
}

export interface ServiceFeeTotals {
  items: ServiceFeeItemDTO[];
  professionalTotal: number;
  statutoryTotal: number;
  total: number | null;
}

function roundMoney(val: number): number {
  return Math.round(val * 100) / 100;
}

export function normalizeServiceFeeItems(
  items?: ReadonlyArray<{ label?: string; feeType?: string; amount?: number | null }> | null
): ServiceFeeItemDTO[] {
  if (!Array.isArray(items)) return [];
  const cleaned: ServiceFeeItemDTO[] = [];
  for (const item of items) {
    const label = typeof item?.label === 'string' ? item.label.trim() : '';
    const amount = Number(item?.amount ?? 0);
    if (!label || !Number.isFinite(amount) || amount < 0) continue;
    const feeType: QuotationFeeType = item?.feeType === 'STATUTORY' ? 'STATUTORY' : 'PROFESSIONAL';
    cleaned.push({
      label: label.slice(0, 120),
      feeType,
      amount: roundMoney(amount),
    });
  }
  return cleaned;
}

/**
 * Returns the effective fee breakdown for a service.
 * Falls back to a single Professional Fee item if only legacy `price` exists.
 */
export function getEffectiveServiceFees(service: {
  price?: number | null;
  feeStructure?: ReadonlyArray<{ label?: string; feeType?: string; amount?: number | null }> | null;
}): ServiceFeeItemDTO[] {
  const normalized = normalizeServiceFeeItems(service.feeStructure);
  if (normalized.length > 0) return normalized;
  if (typeof service.price === 'number' && Number.isFinite(service.price) && service.price >= 0) {
    return [
      {
        label: 'Consultancy Fee',
        feeType: 'PROFESSIONAL',
        amount: roundMoney(service.price),
      },
    ];
  }
  return [];
}

export function computeServiceFeeTotals(service: {
  price?: number | null;
  feeStructure?: ReadonlyArray<{ label?: string; feeType?: string; amount?: number | null }> | null;
}): ServiceFeeTotals {
  const items = getEffectiveServiceFees(service);
  let professionalTotal = 0;
  let statutoryTotal = 0;

  for (const item of items) {
    if (item.feeType === 'STATUTORY') {
      statutoryTotal += item.amount;
    } else {
      professionalTotal += item.amount;
    }
  }

  professionalTotal = roundMoney(professionalTotal);
  statutoryTotal = roundMoney(statutoryTotal);
  const hasExplicitStructure = Array.isArray(service.feeStructure) && service.feeStructure.length > 0;
  const total =
    items.length > 0
      ? roundMoney(professionalTotal + statutoryTotal)
      : hasExplicitStructure
        ? null
        : service.price ?? null;

  return {
    items,
    professionalTotal,
    statutoryTotal,
    total,
  };
}

/**
 * Resolves stored `feeStructure` + `price` total from API create/update inputs.
 */
export function resolveServiceFeePayload(input: {
  feeStructure?: ReadonlyArray<{ label?: string; feeType?: string; amount?: number | null }> | null;
  price?: number | null;
}): { feeStructure: ServiceFeeItemDTO[]; price: number | null } {
  if (input.feeStructure !== undefined && input.feeStructure !== null) {
    const cleaned = normalizeServiceFeeItems(input.feeStructure);
    if (cleaned.length === 0) {
      return { feeStructure: [], price: null };
    }
    const total = roundMoney(cleaned.reduce((sum, item) => sum + item.amount, 0));
    return { feeStructure: cleaned, price: total };
  }

  if (typeof input.price === 'number' && Number.isFinite(input.price) && input.price >= 0) {
    const rounded = roundMoney(input.price);
    return {
      feeStructure: [{ label: 'Consultancy Fee', feeType: 'PROFESSIONAL', amount: rounded }],
      price: rounded,
    };
  }

  return { feeStructure: [], price: null };
}

export function expandServiceToLineItems(service: {
  id: string;
  name: string;
  price?: number | null;
  feeStructure?: ReadonlyArray<{ label?: string; feeType?: string; amount?: number | null }> | null;
  requiredDocuments?: string[];
}): Array<{
  serviceCategoryId: string;
  title: string;
  description: string;
  feeType: QuotationFeeType;
  qty: number;
  rate: number;
}> {
  const fees = getEffectiveServiceFees(service);
  const docsHint =
    service.requiredDocuments && service.requiredDocuments.length > 0
      ? `Required docs: ${service.requiredDocuments.join(', ')}`
      : '';

  if (fees.length === 0) {
    return [
      {
        serviceCategoryId: service.id,
        title: service.name.slice(0, 160),
        description: docsHint,
        feeType: 'PROFESSIONAL',
        qty: 1,
        rate: 0,
      },
    ];
  }

  return fees.map((item, idx) => {
    const isGenericSingle =
      fees.length === 1 &&
      (item.label.toLowerCase() === 'consultancy fee' ||
        item.label.toLowerCase() === service.name.trim().toLowerCase());
    const rawTitle = isGenericSingle ? service.name : `${service.name} — ${item.label}`;
    return {
      serviceCategoryId: service.id,
      title: rawTitle.slice(0, 160),
      description: idx === 0 ? docsHint : '',
      feeType: item.feeType,
      qty: 1,
      rate: item.amount,
    };
  });
}

export function formatServiceFeeSummaryLine(
  service: {
    price?: number | null;
    feeStructure?: ReadonlyArray<{ label?: string; feeType?: string; amount?: number | null }> | null;
  },
  formatInrFn: (amount: number | null | undefined) => string
): string {
  const { items, professionalTotal, statutoryTotal, total } = computeServiceFeeTotals(service);
  if (total === null) return '—';
  if (items.length <= 1 && statutoryTotal === 0) {
    return formatInrFn(total);
  }
  const parts: string[] = [];
  if (professionalTotal > 0) parts.push(`${QUOTATION_FEE_TYPE_LABELS.PROFESSIONAL}: ${formatInrFn(professionalTotal)}`);
  if (statutoryTotal > 0) parts.push(`${QUOTATION_FEE_TYPE_LABELS.STATUTORY}: ${formatInrFn(statutoryTotal)}`);
  return parts.length > 0 ? `${formatInrFn(total)} (${parts.join(' · ')})` : formatInrFn(total);
}
