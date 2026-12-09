import { Types } from 'mongoose';
import { z } from 'zod';
import { RECURRENCE_CADENCES, TASK_PRIORITIES } from '@/models/constants';

const objectIdOrNull = z
  .string()
  .nullable()
  .optional()
  .refine((v) => !v || Types.ObjectId.isValid(v), 'Invalid identifier.');

const checklistTemplateSchema = z
  .array(z.string().trim().min(1).max(200))
  .max(30)
  .optional();

export const createRuleSchema = z.object({
  name: z.string().trim().min(2, 'Rule name is required.').max(160),
  clientId: objectIdOrNull,
  serviceCategoryId: z
    .string()
    .min(1, 'Service category is required.')
    .refine((v) => Types.ObjectId.isValid(v), 'Invalid service category ID.'),
  cadence: z.enum(RECURRENCE_CADENCES),
  leadTimeDays: z.number().int().min(1).max(90).default(14),
  defaultOwnerId: objectIdOrNull,
  priority: z.enum(TASK_PRIORITIES).default('HIGH'),
  checklistTemplate: checklistTemplateSchema.default([]),
  nextSpawnAt: z
    .string()
    .min(1, 'Next spawn date is required.')
    .refine((v) => !Number.isNaN(Date.parse(v)), 'Invalid next spawn date.'),
});

export const patchRuleSchema = z
  .object({
    name: z.string().trim().min(2, 'Rule name is required.').max(160).optional(),
    clientId: objectIdOrNull,
    serviceCategoryId: z
      .string()
      .refine((v) => Types.ObjectId.isValid(v), 'Invalid service category ID.')
      .optional(),
    cadence: z.enum(RECURRENCE_CADENCES).optional(),
    leadTimeDays: z.number().int().min(1).max(90).optional(),
    defaultOwnerId: objectIdOrNull,
    priority: z.enum(TASK_PRIORITIES).optional(),
    checklistTemplate: checklistTemplateSchema,
    nextSpawnAt: z
      .string()
      .refine((v) => !Number.isNaN(Date.parse(v)), 'Invalid next spawn date.')
      .optional(),
    isActive: z.boolean().optional(),
  })
  .refine((data) => Object.keys(data).length > 0, {
    message: 'At least one field must be provided for update.',
  });
