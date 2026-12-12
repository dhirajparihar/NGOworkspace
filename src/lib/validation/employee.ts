import { z } from 'zod';
import { USER_ROLES } from '@/models/constants';
import { strongPasswordSchema } from './auth';

export const createEmployeeSchema = z.object({
  name: z.string().trim().min(2, 'Full name is required.'),
  email: z.string().trim().email('Valid email address is required.').toLowerCase(),
  phone: z.string().trim().optional().default(''),
  title: z.string().trim().optional().default('Compliance Consultant'),
  role: z.enum(USER_ROLES).optional().default('EMPLOYEE'),
  password: strongPasswordSchema.optional(),
  temporaryPassword: strongPasswordSchema.optional(),
  requirePasswordChange: z.boolean().optional().default(false),
});

export const resetEmployeePasswordSchema = z.object({
  password: strongPasswordSchema.optional(),
  requirePasswordChange: z.boolean().optional().default(false),
});

export const updateEmployeeSchema = z.object({
  name: z.string().trim().min(2).max(120).optional(),
  phone: z.string().trim().max(40).optional(),
  title: z.string().trim().max(120).optional(),
  role: z.enum(USER_ROLES).optional(),
  status: z.enum(['ACTIVE']).optional(),
});

export const deactivateEmployeeSchema = z.object({
  resolution: z.enum(['REASSIGN', 'RELEASE_TO_POOL']),
  targetEmployeeId: z.string().optional(),
});
