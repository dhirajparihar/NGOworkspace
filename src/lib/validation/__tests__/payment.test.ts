import { describe, expect, it } from 'vitest';
import {
  addInstallmentSchema,
  createPaymentSchema,
  updatePaymentSchema,
} from '@/lib/validation/payment';
import {
  buildWhatsAppReminderUrl,
  formatPaymentReminderMessage,
  normalizeWhatsAppPhone,
} from '@/lib/utils';
import { formatPaymentsCsv } from '@/lib/utils/payment-csv';

describe('payment validation & formatting helpers', () => {
  it('validates createPaymentSchema with and without initial installment', () => {
    const basic = createPaymentSchema.safeParse({
      clientId: 'client-1',
      taskId: 'task-1',
      title: '12A Registration Fee',
      billedAmount: 15000,
      dueDate: '2026-12-20',
      notes: 'Advance agreed',
    });
    expect(basic.success).toBe(true);

    const withInstallment = createPaymentSchema.safeParse({
      clientId: 'client-1',
      title: 'Annual Retainer',
      billedAmount: 20000,
      initialInstallment: {
        amount: 5000,
        mode: 'UPI',
        reference: 'UPI/998877',
        paidAt: '2026-12-05',
      },
    });
    expect(withInstallment.success).toBe(true);

    const invalidAmount = createPaymentSchema.safeParse({
      clientId: 'client-1',
      title: 'Bad Fee',
      billedAmount: -100,
    });
    expect(invalidAmount.success).toBe(false);

    const overpaymentInit = createPaymentSchema.safeParse({
      clientId: 'client-1',
      title: 'Overpay Init',
      billedAmount: 1000,
      initialInstallment: {
        amount: 1500,
        mode: 'UPI',
        paidAt: '2026-12-05',
      },
    });
    expect(overpaymentInit.success).toBe(false);

    const subRupeeInstallment = addInstallmentSchema.safeParse({
      amount: 0.5,
      mode: 'UPI',
      paidAt: '2026-12-05',
    });
    expect(subRupeeInstallment.success).toBe(false);
  });

  it('validates addInstallmentSchema and updatePaymentSchema', () => {
    expect(
      addInstallmentSchema.safeParse({
        amount: 0,
        mode: 'CASH',
        paidAt: '2026-12-05',
      }).success
    ).toBe(false);

    expect(
      addInstallmentSchema.safeParse({
        amount: 2500,
        mode: 'BANK_TRANSFER',
        reference: 'NEFT1234',
        paidAt: '2026-12-05',
      }).success
    ).toBe(true);

    expect(
      updatePaymentSchema.safeParse({
        status: 'WAIVED',
        notes: 'Pro bono NGO support',
      }).success
    ).toBe(true);
  });

  it('formats WhatsApp payment reminder cleanly with INR and IST date', () => {
    const msg = formatPaymentReminderMessage({
      clientName: 'Jal dhara Trust',
      title: '12A Registration',
      taskCode: 'TSK-104',
      billedAmount: 15000,
      paidAmount: 5000,
      dueDate: '2026-12-20T00:00:00.000Z',
    });

    expect(msg).toContain('Hello Jal dhara Trust');
    expect(msg).toContain('12A Registration (TSK-104)');
    expect(msg).toContain('Total Fee: ₹15,000');
    expect(msg).toContain('Paid So Far: ₹5,000');
    expect(msg).toContain('Balance Due: ₹10,000');
    expect(msg).toContain('Due Date: Dec 20, 2026');
  });

  it('normalizes phone numbers and builds WhatsApp deep links cleanly', () => {
    expect(normalizeWhatsAppPhone('9876543210')).toBe('919876543210');
    expect(normalizeWhatsAppPhone('09876543210')).toBe('919876543210');
    expect(normalizeWhatsAppPhone('+91 98765-43210')).toBe('919876543210');
    expect(normalizeWhatsAppPhone('9876543210, 9123456780')).toBe('919876543210');
    expect(normalizeWhatsAppPhone('12345')).toBeNull();

    const withPhone = buildWhatsAppReminderUrl({
      phone: '9876543210',
      clientName: 'Jal dhara Trust',
      title: '12A Registration',
      taskCode: 'TSK-104',
      billedAmount: 15000,
      paidAmount: 5000,
    });
    expect(withPhone.hasPhone).toBe(true);
    expect(withPhone.url.startsWith('https://wa.me/919876543210?text=')).toBe(true);

    const withoutPhone = buildWhatsAppReminderUrl({
      phone: '',
      clientName: 'Jal dhara Trust',
      title: '12A Registration',
      billedAmount: 15000,
      paidAmount: 5000,
    });
    expect(withoutPhone.hasPhone).toBe(false);
    expect(withoutPhone.url.startsWith('https://wa.me/?text=')).toBe(true);
  });

  it('sanitizes formula cells and renders payment CSV export rows', () => {
    const csv = formatPaymentsCsv([
      {
        code: 'PAY-101',
        clientName: '=SUM(A1)',
        title: '12A Registration',
        taskCode: 'TSK-101',
        billedAmount: 15000,
        paidAmount: 5000,
        balanceAmount: 10000,
        status: 'PARTIAL',
        dueDate: '2026-12-20T00:00:00.000Z',
        lastPaidAt: '2026-12-05T00:00:00.000Z',
        notes: '+check',
      },
    ]);

    expect(csv).toContain('"Payment ID","Client","Charge / Service"');
    expect(csv).toContain('"\'=SUM(A1)"');
    expect(csv).toContain('"\'+check"');
    expect(csv).toContain('"Partial"');
  });
});
