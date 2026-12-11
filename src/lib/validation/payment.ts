import { z } from 'zod';
import { PAYMENT_MODES, PAYMENT_STATUSES, QUOTATION_FEE_TYPES } from '@/models/constants';

export const paymentLineItemSchema = z.object({
  title: z.string().trim().min(1, 'Item title is required.').max(160),
  description: z.string().trim().max(400).optional().default(''),
  feeType: z.enum(QUOTATION_FEE_TYPES).default('PROFESSIONAL'),
  qty: z.number().finite().min(1).default(1),
  rate: z.number().finite().min(0),
});

export const initialInstallmentSchema = z.object({
  amount: z.number().finite().min(1, 'Installment amount must be at least ₹1.'),
  mode: z.enum(PAYMENT_MODES),
  reference: z.string().trim().max(120).optional().default(''),
  paidAt: z
    .string()
    .min(1, 'Payment date is required.')
    .refine((val) => !Number.isNaN(Date.parse(val)), 'Invalid payment date.'),
  note: z.string().trim().max(300).optional().default(''),
});

export const createPaymentSchema = z
  .object({
    clientId: z.string().min(1, 'Please select a client.'),
    taskId: z.string().nullable().optional().default(null),
    title: z.string().trim().min(2, 'Charge title is required.').max(160),
    billedAmount: z.number().finite().min(0, 'Billed amount cannot be negative.'),
    dueDate: z
      .string()
      .nullable()
      .optional()
      .default(null)
      .refine((val) => !val || !Number.isNaN(Date.parse(val)), 'Invalid due date.'),
    notes: z.string().trim().max(500).optional().default(''),
    lineItems: z.array(paymentLineItemSchema).max(30).optional(),
    initialInstallment: initialInstallmentSchema.optional(),
  })
  .refine(
    (d) => !d.initialInstallment || d.initialInstallment.amount <= d.billedAmount,
    {
      message: 'Initial payment cannot exceed billed amount.',
      path: ['initialInstallment', 'amount'],
    }
  );

export const addInstallmentSchema = initialInstallmentSchema;

export const updatePaymentSchema = z.object({
  title: z.string().trim().min(2, 'Charge title is required.').max(160).optional(),
  billedAmount: z.number().finite().min(0, 'Billed amount cannot be negative.').optional(),
  dueDate: z
    .string()
    .nullable()
    .optional()
    .refine((val) => !val || !Number.isNaN(Date.parse(val)), 'Invalid due date.'),
  notes: z.string().trim().max(500).optional(),
  status: z.enum(PAYMENT_STATUSES).optional(),
});
