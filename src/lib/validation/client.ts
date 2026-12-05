import { z } from 'zod';
import { ACCOUNT_STATUSES, CLIENT_TYPES, MP_CITIES, ORG_TYPES } from '@/models/constants';

export function parseOptionalUtcDate(value: string | null | undefined): Date | null {
  if (!value) return null;
  const trimmed = value.trim();
  if (!trimmed) return null;
  const normalized = /^\d{4}-\d{2}-\d{2}$/.test(trimmed)
    ? `${trimmed}T00:00:00.000Z`
    : trimmed;
  const date = new Date(normalized);
  return Number.isNaN(date.getTime()) ? null : date;
}

const optionalDateInputSchema = z
  .union([z.string().trim(), z.null()])
  .optional()
  .refine(
    (val) => {
      if (val === undefined || val === null || val === '') return true;
      return parseOptionalUtcDate(val) !== null;
    },
    { message: 'Please enter a valid date.' }
  );

export const clientCredentialItemSchema = z.object({
  portal: z.string().trim().optional().default('Primary Portal'),
  credentialId: z.string().trim().optional().default(''),
  credentialPassword: z.string().optional().default(''),
});

export const createClientSchema = z.object({
  name: z.string().trim().min(2, 'Organization name must be at least 2 characters.'),
  clientType: z.enum(CLIENT_TYPES).optional().default('CLIENT'),
  orgType: z.enum(ORG_TYPES),
  registrationNumber: z.string().trim().optional().default(''),
  organizationRegDate: optionalDateInputSchema.default(null),
  leadFollowUpDate: optionalDateInputSchema.default(null),
  contactPerson: z.string().trim().optional().default(''),
  phone: z.string().trim().optional().default(''),
  email: z
    .string()
    .trim()
    .email('Please enter a valid email address.')
    .or(z.literal(''))
    .optional()
    .default(''),
  city: z
    .string()
    .trim()
    .optional()
    .default('')
    .refine(
      (val) => val === '' || (MP_CITIES as readonly string[]).includes(val),
      'Please select a valid Madhya Pradesh city.'
    ),
  credentialId: z.string().trim().optional().default(''),
  credentialPassword: z.string().optional().default(''),
  credentials: z.array(clientCredentialItemSchema).optional().default([]),
  notes: z.string().trim().optional().default(''),
});

export const updateClientSchema = createClientSchema.partial().extend({
  status: z.enum(ACCOUNT_STATUSES).optional(),
  portalEnabled: z.boolean().optional(),
  regeneratePortalToken: z.boolean().optional(),
});
