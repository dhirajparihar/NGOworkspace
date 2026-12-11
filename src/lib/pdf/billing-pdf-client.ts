import type { BillingProfileDTO } from '@/lib/billing/billing-types';
import type { QuotationDTO } from '@/lib/billing/quotation-helpers';
import type { PaymentInstallmentDTO, PaymentRecordDTO } from '@/lib/payments/payment-helpers';

export async function downloadQuotationPdf(
  quotation: QuotationDTO,
  profile: BillingProfileDTO
): Promise<void> {
  const { downloadQuotationPdf: run } = await import('./billing-pdf');
  run(quotation, profile);
}

export async function previewQuotationPdf(
  quotation: QuotationDTO,
  profile: BillingProfileDTO
): Promise<void> {
  const { previewQuotationPdf: run } = await import('./billing-pdf');
  run(quotation, profile);
}

export async function downloadInvoicePdf(
  payment: PaymentRecordDTO,
  profile: BillingProfileDTO
): Promise<void> {
  const { downloadInvoicePdf: run } = await import('./billing-pdf');
  run(payment, profile);
}

export async function previewInvoicePdf(
  payment: PaymentRecordDTO,
  profile: BillingProfileDTO
): Promise<void> {
  const { previewInvoicePdf: run } = await import('./billing-pdf');
  run(payment, profile);
}

export async function downloadReceiptPdf(
  payment: PaymentRecordDTO,
  installment: PaymentInstallmentDTO,
  profile: BillingProfileDTO
): Promise<void> {
  const { downloadReceiptPdf: run } = await import('./billing-pdf');
  run(payment, installment, profile);
}

export async function previewReceiptPdf(
  payment: PaymentRecordDTO,
  installment: PaymentInstallmentDTO,
  profile: BillingProfileDTO
): Promise<void> {
  const { previewReceiptPdf: run } = await import('./billing-pdf');
  run(payment, installment, profile);
}
