import { z } from 'zod';
import {
  ACCOUNT_STATUSES,
  CLIENT_TYPES,
  FOLLOWUP_CHANNELS,
  FOLLOWUP_OUTCOMES,
  INDIA_CITIES,
  LEAD_STAGES,
  ORG_TYPES,
} from '@/models/constants';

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

export const contactPhoneItemSchema = z.object({
  number: z.string().trim().optional().default(''),
  isCall: z.boolean().optional().default(true),
  isWhatsApp: z.boolean().optional().default(true),
});

export const clientContactItemSchema = z.object({
  name: z.string().trim().optional().default(''),
  role: z.string().trim().optional().default(''),
  phones: z.array(contactPhoneItemSchema).optional().default([]),
});

export const clientBaseSchema = z.object({
  name: z.string().trim().optional().default(''),
  clientType: z.enum(CLIENT_TYPES).optional().default('CLIENT'),
  orgType: z.enum(ORG_TYPES).nullable().optional(),
  registrationNumber: z.string().trim().optional().default(''),
  organizationRegDate: optionalDateInputSchema.default(null),
  leadFollowUpDate: optionalDateInputSchema.default(null),
  leadStage: z.enum(LEAD_STAGES).optional(),
  leadOwnerId: z.string().trim().nullable().optional(),
  interestedServices: z.array(z.string().trim().min(1)).optional(),
  contactPerson: z.string().trim().optional().default(''),
  phone: z.string().trim().optional().default(''),
  contacts: z.array(clientContactItemSchema).optional(),
  email: z
    .string()
    .trim()
    .email('Please enter a valid email address.')
    .or(z.literal(''))
    .optional()
    .default(''),
  city: z.string().trim().optional().default(''),
  credentialId: z.string().trim().optional().default(''),
  credentialPassword: z.string().optional().default(''),
  credentials: z.array(clientCredentialItemSchema).optional().default([]),
  notes: z.string().trim().optional().default(''),
});

export const createClientSchema = clientBaseSchema.superRefine((data, ctx) => {
  if (data.city && !INDIA_CITIES.includes(data.city)) {
    ctx.addIssue({
      code: z.ZodIssueCode.custom,
      path: ['city'],
      message: 'Please select a city from the list.',
    });
  }

  if (data.clientType === 'LEAD') {
    const hasContactName =
      Array.isArray(data.contacts) && data.contacts.some((c) => c.name.trim().length >= 2);
    if (
      !hasContactName &&
      (!data.contactPerson || data.contactPerson.length < 2) &&
      (!data.name || data.name.length < 2)
    ) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['contactPerson'],
        message: 'Person name (or NGO name) must be at least 2 characters.',
      });
    }
    return;
  }

  if (!data.name || data.name.length < 2) {
    ctx.addIssue({
      code: z.ZodIssueCode.custom,
      path: ['name'],
      message: 'Organization name must be at least 2 characters.',
    });
  }
});

export const updateClientSchema = clientBaseSchema
  .partial()
  .extend({
    status: z.enum(ACCOUNT_STATUSES).optional(),
  })
  .superRefine((data, ctx) => {
    if (data.name !== undefined && data.name.length > 0 && data.name.length < 2) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['name'],
        message: 'Organization name must be at least 2 characters.',
      });
    }
    if (data.city && !INDIA_CITIES.includes(data.city)) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['city'],
        message: 'Please select a city from the list.',
      });
    }
  });

export const createLeadTodoSchema = z.object({
  title: z.string().trim().min(2, 'To-do title must be at least 2 characters.').max(200),
  dueDate: optionalDateInputSchema.default(null),
  assignedToId: z.string().trim().nullable().optional().default(null),
});

export const updateLeadTodoSchema = z.object({
  title: z.string().trim().min(2, 'To-do title must be at least 2 characters.').max(200).optional(),
  isDone: z.boolean().optional(),
  dueDate: optionalDateInputSchema.optional(),
  assignedToId: z.string().trim().nullable().optional(),
});

export const createLeadFollowUpLogSchema = z.object({
  channel: z.enum(FOLLOWUP_CHANNELS).optional().default('CALL'),
  outcome: z.enum(FOLLOWUP_OUTCOMES).optional().default('CONNECTED'),
  note: z.string().trim().max(1000).optional().default(''),
  nextFollowUpDate: optionalDateInputSchema.default(null),
  leadStage: z.enum(LEAD_STAGES).optional(),
});

export const bulkUpdateLeadsSchema = z
  .object({
    ids: z.array(z.string().trim().min(1)).min(1, 'Select at least one lead.').max(500),
    leadOwnerId: z.string().trim().nullable().optional(),
    leadStage: z.enum(LEAD_STAGES).optional(),
    leadFollowUpDate: optionalDateInputSchema.optional(),
  })
  .refine(
    (d) =>
      d.leadOwnerId !== undefined ||
      d.leadStage !== undefined ||
      d.leadFollowUpDate !== undefined,
    { message: 'Choose at least one field to update.' }
  );
