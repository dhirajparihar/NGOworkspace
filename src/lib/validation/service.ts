import { z } from 'zod';
import { QUOTATION_FEE_TYPES } from '@/models/constants';

const optionalPriceSchema = z
  .union([
    z.number().finite().min(0, 'Price cannot be negative.'),
    z.null(),
  ])
  .optional();

export const serviceFeeItemSchema = z.object({
  label: z.string().trim().min(1, 'Fee name is required.').max(120),
  feeType: z.enum(QUOTATION_FEE_TYPES).default('PROFESSIONAL'),
  amount: z.number().finite().min(0, 'Fee amount cannot be negative.'),
});

const optionalDurationDaysSchema = z
  .union([
    z.number().int('Duration must be whole days.').min(1, 'Duration must be at least 1 day.').max(3650),
    z.null(),
  ])
  .optional();

const stringListSchema = z.array(z.string().trim().min(1)).optional();

export const createServiceSchema = z.object({
  name: z.string().trim().min(2, 'Service name must be at least 2 characters.'),
  price: optionalPriceSchema.default(null),
  feeStructure: z.array(serviceFeeItemSchema).max(20).optional(),
  durationDays: optionalDurationDaysSchema.default(null),
  requiredDocuments: stringListSchema.default([]),
  defaultChecklistSteps: stringListSchema.default([]),
});

export const updateServiceSchema = z.object({
  name: z.string().trim().min(2, 'Service name must be at least 2 characters.').optional(),
  price: optionalPriceSchema,
  feeStructure: z.array(serviceFeeItemSchema).max(20).optional(),
  durationDays: optionalDurationDaysSchema,
  requiredDocuments: stringListSchema,
  defaultChecklistSteps: stringListSchema,
  isActive: z.boolean().optional(),
  direction: z.enum(['UP', 'DOWN']).optional(),
});

export const reorderServicesSchema = z.object({
  orderedIds: z
    .array(z.string().trim().min(1))
    .min(1, 'Provide at least one service ID.')
    .refine((ids) => new Set(ids).size === ids.length, 'Duplicate service IDs in order.'),
});
