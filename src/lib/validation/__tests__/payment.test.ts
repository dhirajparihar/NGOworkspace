import { describe, expect, it } from 'vitest';
import {
  addInstallmentSchema,
  createPaymentSchema,
  updatePaymentSchema,
} from '@/lib/validation/payment';
import { formatPaymentReminderMessage } from '@/lib/utils';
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
