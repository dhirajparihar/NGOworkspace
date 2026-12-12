import { describe, expect, it } from 'vitest';
import { changePasswordSchema, forgotPasswordSchema, loginSchema } from '../auth';
import { createEmployeeSchema, resetEmployeePasswordSchema } from '../employee';

describe('auth Zod validation schemas', () => {
  it('validates login payloads', () => {
    expect(loginSchema.safeParse({ identifier: 'maya@ngo.org', password: 'secret' }).success).toBe(
      true
    );
    expect(loginSchema.safeParse({ identifier: '', password: 'secret' }).success).toBe(false);
    expect(loginSchema.safeParse({ identifier: 'maya@ngo.org', password: '' }).success).toBe(false);
  });

  it('normalizes and validates forgot-password emails', () => {
    const res = forgotPasswordSchema.safeParse({ email: '  Elena@NGO.org ' });
    expect(res.success).toBe(true);
    if (res.success) {
      expect(res.data.email).toBe('elena@ngo.org');
    }
    expect(forgotPasswordSchema.safeParse({ email: 'not-an-email' }).success).toBe(false);
  });

  it('rejects mismatched or weak passwords on change-password', () => {
    expect(
      changePasswordSchema.safeParse({
        newPassword: 'StrongPass1!',
        confirmPassword: 'DifferentPass1!',
      }).success
    ).toBe(false);

    expect(
      changePasswordSchema.safeParse({
        newPassword: 'weak',
        confirmPassword: 'weak',
      }).success
    ).toBe(false);

    expect(
      changePasswordSchema.safeParse({
        newPassword: 'StrongPass1!',
        confirmPassword: 'StrongPass1!',
      }).success
    ).toBe(true);
  });

  it('validates direct admin employee passwords with strong rule and optional password-change flag', () => {
    const validCreate = createEmployeeSchema.safeParse({
      name: 'Rohan Sharma',
      email: 'rohan@ngojankari.in',
      password: 'Rohan@2026!',
    });
    expect(validCreate.success).toBe(true);
    if (validCreate.success) {
      expect(validCreate.data.requirePasswordChange).toBe(false);
    }

    expect(
      createEmployeeSchema.safeParse({
        name: 'Rohan Sharma',
        email: 'rohan@ngojankari.in',
        password: 'weak',
      }).success
    ).toBe(false);

    expect(
      resetEmployeePasswordSchema.safeParse({
        password: 'weakpassword',
      }).success
    ).toBe(false);

    const validReset = resetEmployeePasswordSchema.safeParse({
      password: 'NewStrong1!',
      requirePasswordChange: true,
    });
    expect(validReset.success).toBe(true);
  });
});
