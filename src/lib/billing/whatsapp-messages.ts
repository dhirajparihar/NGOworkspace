import { formatDate, formatInr, normalizeWhatsAppPhone } from '@/lib/utils';
import {
  PAYMENT_MODE_LABELS,
  PaymentMode,
  QUOTATION_FEE_TYPE_LABELS,
} from '@/models/constants';
import { QuotationLineItemDTO } from './quotation-helpers';

function buildConsultancySignoff(
  consultancyName?: string,
  website?: string,
  contactPhone?: string
): string {
  return [consultancyName?.trim(), website?.trim(), contactPhone?.trim()]
    .filter(Boolean)
    .join(' | ');
}

export function formatQuotationWhatsAppMessage(params: {
  clientName: string;
  code: string;
  title: string;
  lineItems: QuotationLineItemDTO[];
  subtotal: number;
  discount: number;
  totalAmount: number;
  validUntil?: Date | string | null;
  includedRequiredDocs?: string[];
  consultancyName?: string;
  website?: string;
  contactPhone?: string;
}): string {
  let professionalTotal = 0;
  let statutoryTotal = 0;
  for (const li of params.lineItems) {
    if (li.feeType === 'STATUTORY') statutoryTotal += Number(li.amount || 0);
    else professionalTotal += Number(li.amount || 0);
  }
  const hasMixedFeeTypes = professionalTotal > 0 && statutoryTotal > 0;

  const itemLines = params.lineItems.map((li, idx) => {
    const qtyLabel = li.qty > 1 ? ` x${li.qty}` : '';
    const feeTypeTag =
      hasMixedFeeTypes || li.feeType === 'STATUTORY'
        ? ` [${QUOTATION_FEE_TYPE_LABELS[li.feeType] || 'Professional Fee'}]`
        : '';
    return `${idx + 1}. ${li.title}${feeTypeTag}${qtyLabel} — ${formatInr(li.amount)}`;
  });

  const feeBreakdownLine = hasMixedFeeTypes
    ? [
        `Consultancy Fee: ${formatInr(professionalTotal)} | Statutory / Govt Fee: ${formatInr(
          statutoryTotal
        )}`,
      ]
    : [];
  const discountLine = params.discount > 0 ? [`Discount: -${formatInr(params.discount)}`] : [];
  const validLine = params.validUntil ? [`Valid Until: ${formatDate(params.validUntil)}`] : [];
  const docs = (params.includedRequiredDocs || []).filter(Boolean);
  const docsSection =
    docs.length > 0
      ? ['', 'Documents Needed Upon Approval:', ...docs.slice(0, 10).map((d, i) => `• ${i + 1}. ${d}`)]
      : [];

  return [
    `Hello ${params.clientName},`,
    '',
    `Please find the fee proposal *${params.code}* for *${params.title}*:`,
    '',
    ...itemLines,
    '',
    ...feeBreakdownLine,
    ...discountLine,
    `Total Payable: *${formatInr(params.totalAmount)}*`,
    ...validLine,
    ...docsSection,
    '',
    `Please let us know if you would like to proceed${
      buildConsultancySignoff(params.consultancyName, params.website, params.contactPhone)
        ? ` — ${buildConsultancySignoff(
            params.consultancyName,
            params.website,
            params.contactPhone
          )}`
        : ''
    }.`,
  ].join('\n');
}

export function buildWhatsAppQuotationUrl(params: {
  phone?: string | null;
  clientName: string;
  code: string;
  title: string;
  lineItems: QuotationLineItemDTO[];
  subtotal: number;
  discount: number;
  totalAmount: number;
  validUntil?: Date | string | null;
  includedRequiredDocs?: string[];
  consultancyName?: string;
  website?: string;
  contactPhone?: string;
}): { url: string; hasPhone: boolean; message: string } {
  const message = formatQuotationWhatsAppMessage(params);
  const normalizedPhone = normalizeWhatsAppPhone(params.phone);
  const base = normalizedPhone ? `https://wa.me/${normalizedPhone}` : 'https://wa.me/';
  return {
    url: `${base}?text=${encodeURIComponent(message)}`,
    hasPhone: Boolean(normalizedPhone),
    message,
  };
}

export function formatReceiptWhatsAppMessage(params: {
  clientName: string;
  receiptNo: string;
  invoiceCode: string;
  title: string;
  installmentAmount: number;
  mode: PaymentMode;
  reference?: string;
  paidAt: Date | string;
  totalBilled: number;
  totalPaid: number;
  consultancyName?: string;
  website?: string;
  contactPhone?: string;
}): string {
  const balance = Math.max(0, params.totalBilled - params.totalPaid);
  const refLine = params.reference?.trim() ? [`Ref / UTR: ${params.reference.trim()}`] : [];

  return [
    `Hello ${params.clientName},`,
    '',
    `Thank you! We acknowledge receipt of your payment (*${params.receiptNo}*).`,
    '',
    `Invoice: ${params.invoiceCode} — ${params.title}`,
    `Amount Received: *${formatInr(params.installmentAmount)}*`,
    `Mode: ${PAYMENT_MODE_LABELS[params.mode] || params.mode}`,
    `Date: ${formatDate(params.paidAt)}`,
    ...refLine,
    '',
    `Total Fee: ${formatInr(params.totalBilled)} | Paid: ${formatInr(params.totalPaid)} | Balance: ${
      balance === 0 ? '₹0 (Settled in Full)' : formatInr(balance)
    }`,
    '',
    `Warm regards,${
      buildConsultancySignoff(params.consultancyName, params.website, params.contactPhone)
        ? `\n${buildConsultancySignoff(
            params.consultancyName,
            params.website,
            params.contactPhone
          )}`
        : ''
    }`,
  ].join('\n');
}

export function buildWhatsAppReceiptUrl(params: {
  phone?: string | null;
  clientName: string;
  receiptNo: string;
  invoiceCode: string;
  title: string;
  installmentAmount: number;
  mode: PaymentMode;
  reference?: string;
  paidAt: Date | string;
  totalBilled: number;
  totalPaid: number;
  consultancyName?: string;
  website?: string;
  contactPhone?: string;
}): { url: string; hasPhone: boolean; message: string } {
  const message = formatReceiptWhatsAppMessage(params);
  const normalizedPhone = normalizeWhatsAppPhone(params.phone);
  const base = normalizedPhone ? `https://wa.me/${normalizedPhone}` : 'https://wa.me/';
  return {
    url: `${base}?text=${encodeURIComponent(message)}`,
    hasPhone: Boolean(normalizedPhone),
    message,
  };
}
