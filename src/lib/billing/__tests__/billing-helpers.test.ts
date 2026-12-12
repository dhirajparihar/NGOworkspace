import { describe, expect, it } from 'vitest';
import { amountToIndianWords } from '../amount-in-words';
import { computeQuotationTotals } from '../quotation-helpers';
import {
  buildWhatsAppQuotationUrl,
  buildWhatsAppReceiptUrl,
} from '../whatsapp-messages';
import { formatPaymentReminderMessage } from '@/lib/utils';
import { toSafeExternalUrl } from '../billing-types';
import { sanitizePdfText } from '@/lib/pdf/billing-pdf';
import { createQuotationSchema } from '@/lib/validation/quotation';

describe('NGO Billing & Quotation Pure Helpers', () => {
  it('converts INR figures into accurate Indian numbering words', () => {
    expect(amountToIndianWords(0)).toBe('Indian Rupee Zero Only');
    expect(amountToIndianWords(19946)).toBe(
      'Indian Rupee Nineteen Thousand Nine Hundred Forty Six Only'
    );
    expect(amountToIndianWords(125500)).toBe(
      'Indian Rupee One Lakh Twenty Five Thousand Five Hundred Only'
    );
    expect(amountToIndianWords(10000000)).toBe('Indian Rupee One Crore Only');
  });

  it('computes quotation totals separated by professional vs statutory fees without GST', () => {
    const totals = computeQuotationTotals(
      [
        { qty: 1, rate: 8000, feeType: 'PROFESSIONAL' },
        { qty: 2, rate: 1500, feeType: 'PROFESSIONAL' },
        { qty: 1, rate: 4500, feeType: 'STATUTORY' },
      ],
      1000
    );

    expect(totals.professionalTotal).toBe(11000);
    expect(totals.statutoryTotal).toBe(4500);
    expect(totals.subtotal).toBe(15500);
    expect(totals.discount).toBe(1000);
    expect(totals.totalAmount).toBe(14500);
  });

  it('validates quotation payloads and rejects discount above subtotal', () => {
    const valid = createQuotationSchema.safeParse({
      clientId: 'client-1',
      title: '12A & 80G Package',
      lineItems: [{ title: 'Permanent 12A', feeType: 'PROFESSIONAL', qty: 1, rate: 10000 }],
      discount: 1500,
    });
    expect(valid.success).toBe(true);

    const badDiscount = createQuotationSchema.safeParse({
      clientId: 'client-1',
      title: '12A & 80G Package',
      lineItems: [{ title: 'Permanent 12A', feeType: 'PROFESSIONAL', qty: 1, rate: 5000 }],
      discount: 7000,
    });
    expect(badDiscount.success).toBe(false);
  });

  it('formats WhatsApp proposal and receipt messages cleanly', () => {
    const quoteWa = buildWhatsAppQuotationUrl({
      phone: '9876543210',
      clientName: 'Sankalp Trust',
      code: 'QT-101',
      title: 'Trust + 12A Setup',
      lineItems: [
        {
          serviceCategoryId: null,
          title: 'Trust Registration',
          description: '',
          feeType: 'PROFESSIONAL',
          qty: 1,
          rate: 8000,
          amount: 8000,
        },
      ],
      subtotal: 8000,
      discount: 500,
      totalAmount: 7500,
      includedRequiredDocs: ['Trust Deed', 'PAN Card'],
      consultancyName: 'Indori Advisory',
    });

    expect(quoteWa.hasPhone).toBe(true);
    expect(quoteWa.url.startsWith('https://wa.me/919876543210?text=')).toBe(true);
    expect(quoteWa.message).toContain('QT-101');
    expect(quoteWa.message).toContain('₹7,500');
    expect(quoteWa.message).toContain('Trust Deed');

    const mixedQuoteWa = buildWhatsAppQuotationUrl({
      phone: '9876543210',
      clientName: 'Sankalp Trust',
      code: 'QT-102',
      title: 'Trust Registration',
      lineItems: [
        {
          serviceCategoryId: null,
          title: 'Trust Registration — Consultancy Fee',
          description: '',
          feeType: 'PROFESSIONAL',
          qty: 1,
          rate: 8000,
          amount: 8000,
        },
        {
          serviceCategoryId: null,
          title: 'Trust Registration — Stamp Duty',
          description: '',
          feeType: 'STATUTORY',
          qty: 1,
          rate: 2500,
          amount: 2500,
        },
      ],
      subtotal: 10500,
      discount: 0,
      totalAmount: 10500,
    });
    expect(mixedQuoteWa.message).toContain('[Professional Fee]');
    expect(mixedQuoteWa.message).toContain('[Statutory / Govt Fee]');
    expect(mixedQuoteWa.message).toContain('Consultancy Fee: ₹8,000 | Statutory / Govt Fee: ₹2,500');

    const reminderMsg = formatPaymentReminderMessage({
      clientName: 'Sankalp Trust',
      invoiceCode: 'INV-102',
      title: 'Trust Registration',
      lineItems: [
        { title: 'Trust Registration — Consultancy Fee', feeType: 'PROFESSIONAL', qty: 1, amount: 8000 },
        { title: 'Trust Registration — Stamp Duty', feeType: 'STATUTORY', qty: 1, amount: 2500 },
      ],
      billedAmount: 10500,
      paidAmount: 0,
    });
    expect(reminderMsg).toContain('1. Trust Registration — Consultancy Fee [Professional Fee] — ₹8,000');
    expect(reminderMsg).toContain('2. Trust Registration — Stamp Duty [Statutory / Govt Fee] — ₹2,500');
    expect(reminderMsg).toContain('Total Fee: ₹10,500');

    const receiptWa = buildWhatsAppReceiptUrl({
      phone: '9876543210',
      clientName: 'Sankalp Trust',
      receiptNo: 'RCP-101',
      invoiceCode: 'INV-101',
      title: 'Trust + 12A Setup',
      installmentAmount: 5000,
      mode: 'UPI',
      reference: 'UPI/9988',
      paidAt: '2026-12-06',
      totalBilled: 7500,
      totalPaid: 5000,
      consultancyName: 'Indori Advisory',
    });

    expect(receiptWa.hasPhone).toBe(true);
    expect(receiptWa.message).toContain('RCP-101');
    expect(receiptWa.message).toContain('INV-101');
    expect(receiptWa.message).toContain('₹2,500');
  });

  it('sanitizes markdown and non-WinAnsi Unicode characters for jsPDF Helvetica rendering', () => {
    const dirty = '**Registration Certificate (RC)** – Copy’s “Official” ₹10,000 📄';
    const cleaned = sanitizePdfText(dirty);
    expect(cleaned).toBe('Registration Certificate (RC) - Copy\'s "Official" Rs.10,000');
  });

  it('includes website and contact phone in WhatsApp signatures and validates external URLs safely', () => {
    const quote = buildWhatsAppQuotationUrl({
      phone: '9876543210',
      clientName: 'Seva Trust',
      code: 'QT-108',
      title: '12A Registration',
      lineItems: [
        {
          serviceCategoryId: null,
          title: 'Permanent 12A',
          description: '',
          feeType: 'PROFESSIONAL',
          qty: 1,
          rate: 10000,
          amount: 10000,
        },
      ],
      subtotal: 10000,
      discount: 0,
      totalAmount: 10000,
      consultancyName: 'NGOJankari',
      website: 'https://ngojankari.in',
      contactPhone: '+91 9826863307',
    });
    expect(quote.message).toContain('NGOJankari | https://ngojankari.in | +91 9826863307');

    const reminder = formatPaymentReminderMessage({
      clientName: 'Seva Trust',
      title: '12A Registration',
      billedAmount: 10000,
      paidAmount: 2000,
      consultancyName: 'NGOJankari',
      website: 'https://ngojankari.in',
      contactPhone: '+91 9826863307',
    });
    expect(reminder).toContain('— NGOJankari | https://ngojankari.in | +91 9826863307');

    expect(toSafeExternalUrl('ngojankari.in')).toBe('https://ngojankari.in/');
    expect(toSafeExternalUrl('https://ngojankari.in')).toBe('https://ngojankari.in/');
    expect(toSafeExternalUrl('javascript:alert(1)')).toBeNull();
  });
});
