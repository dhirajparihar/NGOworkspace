import { describe, expect, it } from 'vitest';
import { changePasswordSchema, forgotPasswordSchema, loginSchema } from '../auth';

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
});
