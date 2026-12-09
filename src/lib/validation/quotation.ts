import { z } from 'zod';
import { QUOTATION_FEE_TYPES, QUOTATION_STATUSES } from '@/models/constants';
import { initialInstallmentSchema } from './payment';

export const quotationLineItemSchema = z.object({
  serviceCategoryId: z.string().nullable().optional().default(null),
  title: z.string().trim().min(2, 'Item title is required.').max(160),
  description: z.string().trim().max(2000).optional().default(''),
  feeType: z.enum(QUOTATION_FEE_TYPES).default('PROFESSIONAL'),
  qty: z.number().finite().min(1, 'Qty must be at least 1.').max(999),
  rate: z.number().finite().min(0, 'Rate cannot be negative.'),
});

const baseQuotationFields = {
  clientId: z.string().min(1, 'Please select a client or lead.'),
  title: z.string().trim().min(2, 'Proposal title is required.').max(180),
  status: z
    .enum(['DRAFT', 'SENT', 'ACCEPTED', 'DECLINED', 'EXPIRED'] as const)
    .optional()
    .default('DRAFT'),
  issueDate: z
    .string()
    .optional()
    .refine((val) => !val || !Number.isNaN(Date.parse(val)), 'Invalid issue date.'),
  validUntil: z
    .string()
    .nullable()
    .optional()
    .default(null)
    .refine((val) => !val || !Number.isNaN(Date.parse(val)), 'Invalid valid-until date.'),
  lineItems: z.array(quotationLineItemSchema).min(1, 'Add at least one service or fee line item.'),
  discount: z.number().finite().min(0, 'Discount cannot be negative.').optional().default(0),
  includedRequiredDocs: z.array(z.string().trim().min(1)).optional().default([]),
  notes: z.string().trim().max(1500).optional().default(''),
  termsAndConditions: z.string().trim().max(2500).optional().default(''),
};

export const createQuotationSchema = z
  .object(baseQuotationFields)
  .refine(
    (data) => {
      const subtotal = data.lineItems.reduce((sum, li) => sum + li.qty * li.rate, 0);
      return (data.discount ?? 0) <= subtotal;
    },
    {
      message: 'Discount cannot exceed quotation subtotal.',
      path: ['discount'],
    }
  );

export const updateQuotationSchema = z
  .object({
    clientId: z.string().min(1).optional(),
    title: z.string().trim().min(2, 'Proposal title is required.').max(180).optional(),
    status: z.enum(QUOTATION_STATUSES).optional(),
    issueDate: z
      .string()
      .optional()
      .refine((val) => !val || !Number.isNaN(Date.parse(val)), 'Invalid issue date.'),
    validUntil: z
      .string()
      .nullable()
      .optional()
      .refine((val) => !val || !Number.isNaN(Date.parse(val)), 'Invalid valid-until date.'),
    lineItems: z.array(quotationLineItemSchema).min(1).optional(),
    discount: z.number().finite().min(0).optional(),
    includedRequiredDocs: z.array(z.string().trim().min(1)).optional(),
    notes: z.string().trim().max(1500).optional(),
    termsAndConditions: z.string().trim().max(2500).optional(),
  })
  .refine(
    (data) => {
      if (!data.lineItems || data.discount === undefined) return true;
      const subtotal = data.lineItems.reduce((sum, li) => sum + li.qty * li.rate, 0);
      return data.discount <= subtotal;
    },
    {
      message: 'Discount cannot exceed quotation subtotal.',
      path: ['discount'],
    }
  );

export const convertQuotationSchema = z.object({
  createTasks: z.boolean().default(true),
  createInvoice: z.boolean().default(true),
  convertLeadToClient: z.boolean().default(true),
  taskDueDate: z
    .string()
    .nullable()
    .optional()
    .default(null)
    .refine((val) => !val || !Number.isNaN(Date.parse(val)), 'Invalid task due date.'),
  invoiceDueDate: z
    .string()
    .nullable()
    .optional()
    .default(null)
    .refine((val) => !val || !Number.isNaN(Date.parse(val)), 'Invalid invoice due date.'),
  initialOwnerId: z.string().nullable().optional().default(null),
  initialInstallment: initialInstallmentSchema.optional(),
});
