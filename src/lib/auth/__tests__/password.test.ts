import { describe, expect, it } from 'vitest';
import {
  generateTemporaryPassword,
  hashPassword,
  validatePasswordStrength,
  verifyPassword,
} from '../password';

describe('password utilities', () => {
  it('hashes and verifies passwords with per-user salts', async () => {
    const hash1 = await hashPassword('SecurePass1!');
    const hash2 = await hashPassword('SecurePass1!');

    expect(hash1).not.toBe(hash2);
    expect(await verifyPassword('SecurePass1!', hash1)).toBe(true);
    expect(await verifyPassword('WrongPass1!', hash1)).toBe(false);
  });

  it('validates all 4 password strength rules', () => {
    expect(validatePasswordStrength('short1!')).toEqual({
      valid: false,
      checks: { minLength: false, hasUpper: false, hasNumber: true, hasSpecial: true },
    });
    expect(validatePasswordStrength('lowercase1!')).toEqual({
      valid: false,
      checks: { minLength: true, hasUpper: false, hasNumber: true, hasSpecial: true },
    });
    expect(validatePasswordStrength('NoNumber!abc')).toEqual({
      valid: false,
      checks: { minLength: true, hasUpper: true, hasNumber: false, hasSpecial: true },
    });
    expect(validatePasswordStrength('NoSpecial123')).toEqual({
      valid: false,
      checks: { minLength: true, hasUpper: true, hasNumber: true, hasSpecial: false },
    });
    expect(validatePasswordStrength('StrongPass1!')).toEqual({
      valid: true,
      checks: { minLength: true, hasUpper: true, hasNumber: true, hasSpecial: true },
    });
  });

  it('generates temporary passwords that always pass strength rules', () => {
    for (let i = 0; i < 10; i++) {
      const pw = generateTemporaryPassword();
      expect(pw.length).toBeGreaterThanOrEqual(8);
      expect(validatePasswordStrength(pw).valid).toBe(true);
    }
  });
});
