import { z } from 'zod';
import { validatePasswordStrength } from '@/lib/auth/password';

export const loginSchema = z.object({
  identifier: z.string().trim().min(1, 'Please enter your email address or username.'),
  password: z.string().min(1, 'Please enter your password.'),
  rememberMe: z.boolean().optional().default(false),
});

export const forgotPasswordSchema = z.object({
  email: z.string().trim().email('Please enter a valid email address.').toLowerCase(),
});

export const strongPasswordSchema = z
  .string()
  .refine((val) => validatePasswordStrength(val).valid, {
    message:
      'Password must be at least 8 characters and include an uppercase letter, a number, and a special character.',
  });

export const changePasswordSchema = z
  .object({
    currentPassword: z.string().optional(),
    resetToken: z.string().optional(),
    newPassword: strongPasswordSchema,
    confirmPassword: z.string().min(1, 'Please confirm your new password.'),
  })
  .refine((data) => data.newPassword === data.confirmPassword, {
    message: 'Passwords do not match.',
    path: ['confirmPassword'],
  });
