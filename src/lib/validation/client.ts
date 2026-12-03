import { z } from 'zod';
import { ACCOUNT_STATUSES, ORG_TYPES } from '@/models/constants';

export const createClientSchema = z.object({
  name: z.string().trim().min(2, 'Organization name must be at least 2 characters.'),
  orgType: z.enum(ORG_TYPES),
  registrationNumber: z.string().trim().optional().default(''),
  contactPerson: z.string().trim().optional().default(''),
  phone: z.string().trim().optional().default(''),
  email: z
    .string()
    .trim()
    .email('Please enter a valid email address.')
    .or(z.literal(''))
    .optional()
    .default(''),
  address: z.string().trim().optional().default(''),
  notes: z.string().trim().optional().default(''),
});

export const updateClientSchema = createClientSchema.partial().extend({
  status: z.enum(ACCOUNT_STATUSES).optional(),
  portalEnabled: z.boolean().optional(),
  regeneratePortalToken: z.boolean().optional(),
});
