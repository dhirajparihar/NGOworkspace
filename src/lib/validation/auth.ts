import { z } from 'zod';
import { validatePasswordStrength } from '@/lib/auth/password';

export const loginSchema = z.object({
  identifier: z
    .string()
    .trim()
    .min(1, 'Please enter your email address or username.')
    .max(160, 'Identifier is too long.'),
  password: z
    .string()
    .min(1, 'Please enter your password.')
    .max(128, 'Password cannot exceed 128 characters.'),
  rememberMe: z.boolean().optional().default(false),
});

export const forgotPasswordSchema = z.object({
  email: z.string().trim().email('Please enter a valid email address.').max(160).toLowerCase(),
});

export const strongPasswordSchema = z
  .string()
  .max(128, 'Password cannot exceed 128 characters.')
  .refine((val) => validatePasswordStrength(val).valid, {
    message:
      'Password must be at least 8 characters and include an uppercase letter, a number, and a special character.',
  });

export const changePasswordSchema = z
  .object({
    currentPassword: z.string().max(128).optional(),
    resetToken: z.string().max(256).optional(),
    newPassword: strongPasswordSchema,
    confirmPassword: z.string().min(1, 'Please confirm your new password.').max(128),
  })
  .refine((data) => data.newPassword === data.confirmPassword, {
    message: 'Passwords do not match.',
    path: ['confirmPassword'],
  });
