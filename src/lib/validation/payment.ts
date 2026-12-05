import { z } from 'zod';
import { PAYMENT_MODES, PAYMENT_STATUSES } from '@/models/constants';

export const initialInstallmentSchema = z.object({
  amount: z.number().finite().positive('Installment amount must be greater than zero.'),
  mode: z.enum(PAYMENT_MODES),
  reference: z.string().trim().max(120).optional().default(''),
  paidAt: z.string().min(1, 'Payment date is required.'),
  note: z.string().trim().max(300).optional().default(''),
});

export const createPaymentSchema = z.object({
  clientId: z.string().min(1, 'Please select a client.'),
  taskId: z.string().nullable().optional().default(null),
  title: z.string().trim().min(2, 'Charge title is required.').max(160),
  billedAmount: z.number().finite().min(0, 'Billed amount cannot be negative.'),
  dueDate: z.string().nullable().optional().default(null),
  notes: z.string().trim().max(500).optional().default(''),
  initialInstallment: initialInstallmentSchema.optional(),
});

export const addInstallmentSchema = initialInstallmentSchema;

export const updatePaymentSchema = z.object({
  title: z.string().trim().min(2, 'Charge title is required.').max(160).optional(),
  billedAmount: z.number().finite().min(0, 'Billed amount cannot be negative.').optional(),
  dueDate: z.string().nullable().optional(),
  notes: z.string().trim().max(500).optional(),
  status: z.enum(PAYMENT_STATUSES).optional(),
});
