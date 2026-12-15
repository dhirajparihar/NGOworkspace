import { describe, expect, it } from 'vitest';
import { INDIA_CITIES, MP_CITIES } from '@/models/constants';
import {
  decryptClientCredentials,
  decryptSecret,
  encryptCredentialList,
  encryptSecret,
  isEncryptedSecret,
} from '@/lib/auth/credentials-crypto';
import { formatClientsCsv } from '@/lib/utils/client-csv';
import {
  bulkUpdateLeadsSchema,
  createClientSchema,
  createLeadFollowUpLogSchema,
  createLeadTodoSchema,
  parseOptionalUtcDate,
  updateClientSchema,
} from '../client';

describe('Client validation schema & helpers', () => {
  it('accepts valid client payload with MP city, org reg date, client type, and credentials', () => {
    const parsed = createClientSchema.safeParse({
      name: 'Narmada Seva Samiti',
      clientType: 'LEAD',
      orgType: 'SOCIETY',
      registrationNumber: 'MP-REG-2024-99',
      organizationRegDate: '2024-11-18',
      contactPerson: 'Aarav Verma',
      phone: '9826012345',
      email: 'contact@narmadaseva.org',
      city: 'Indore',
      credentialId: 'darpan_nss_01',
      credentialPassword: 'Pass#123',
      notes: 'Initial inquiry',
    });

    expect(parsed.success).toBe(true);
    if (parsed.success) {
      expect(parsed.data.clientType).toBe('LEAD');
      expect(parsed.data.city).toBe('Indore');
      expect(parsed.data.organizationRegDate).toBe('2024-11-18');
      expect(parsed.data.credentialId).toBe('darpan_nss_01');
      expect(parsed.data.credentialPassword).toBe('Pass#123');
    }
  });

  it('keeps optional fields optional and defaults clientType to CLIENT', () => {
    const parsed = createClientSchema.safeParse({
      name: 'Bhopal Welfare Trust',
      orgType: 'TRUST',
    });

    expect(parsed.success).toBe(true);
    if (parsed.success) {
      expect(parsed.data.clientType).toBe('CLIENT');
      expect(parsed.data.city).toBe('');
      expect(parsed.data.organizationRegDate).toBeNull();
      expect(parsed.data.credentialId).toBe('');
      expect(parsed.data.credentialPassword).toBe('');
    }
  });

  it('accepts other Indian state cities from INDIA_CITIES and rejects unlisted free-text cities and bad dates', () => {
    for (const city of ['Mumbai', 'Lucknow', 'Raipur']) {
      const okClient = createClientSchema.safeParse({
        name: 'Test NGO',
        orgType: 'TRUST',
        city,
      });
      expect(okClient.success).toBe(true);
    }

    const badClientCity = createClientSchema.safeParse({
      name: 'Test NGO',
      orgType: 'TRUST',
      city: 'AtlantisXYZ',
    });
    expect(badClientCity.success).toBe(false);

    const badLeadCity = createClientSchema.safeParse({
      clientType: 'LEAD',
      contactPerson: 'Rajesh Verma',
      phone: '9826012345',
      city: 'AtlantisXYZ',
    });
    expect(badLeadCity.success).toBe(false);

    const badDate = createClientSchema.safeParse({
      name: 'Test NGO',
      orgType: 'TRUST',
      organizationRegDate: 'not-a-date',
    });
    expect(badDate.success).toBe(false);
  });

  it('allows clearing optional reg date and city on update', () => {
    const parsed = updateClientSchema.safeParse({
      clientType: 'CLIENT',
      city: '',
      organizationRegDate: null,
    });
    expect(parsed.success).toBe(true);
    expect(parseOptionalUtcDate('2025-12-01')?.toISOString()).toBe('2025-12-01T00:00:00.000Z');
    expect(parseOptionalUtcDate('')).toBeNull();
    expect(MP_CITIES).toContain('Bhopal');
    expect(MP_CITIES).toContain('Indore');
    expect(MP_CITIES).toContain('Jabalpur');
    expect(MP_CITIES).toContain('Gwalior');
    expect(INDIA_CITIES).toContain('Lucknow');
    expect(INDIA_CITIES).toContain('Raipur');
    expect(INDIA_CITIES).toContain('Mumbai');
  });

  it('encrypts and decrypts multi-portal client credentials using AES-256-GCM', () => {
    const encrypted = encryptSecret('Darpan@Secret#99');
    expect(isEncryptedSecret(encrypted)).toBe(true);
    expect(encrypted).not.toContain('Darpan@Secret#99');
    expect(decryptSecret(encrypted)).toBe('Darpan@Secret#99');
    expect(decryptSecret('legacy-plain')).toBe('legacy-plain');

    const storedCreds = encryptCredentialList([
      { portal: 'NGO Darpan', credentialId: 'MP/2025/001', credentialPassword: 'pw1' },
      { portal: 'Income Tax (12A/80G)', credentialId: 'AAATN1234F', credentialPassword: 'pw2' },
    ]);
    expect(storedCreds).toHaveLength(2);
    expect(isEncryptedSecret(storedCreds[0].credentialPassword)).toBe(true);
    expect(isEncryptedSecret(storedCreds[1].credentialPassword)).toBe(true);

    const decrypted = decryptClientCredentials({ credentials: storedCreds });
    expect(decrypted).toEqual([
      { portal: 'NGO Darpan', credentialId: 'MP/2025/001', credentialPassword: 'pw1' },
      { portal: 'Income Tax (12A/80G)', credentialId: 'AAATN1234F', credentialPassword: 'pw2' },
    ]);
  });

  it('exports clients to CSV with formula sanitization, decrypted portal credentials, and notes', () => {
    const csv = formatClientsCsv([
      {
        name: '=Malwa Trust',
        clientType: 'LEAD',
        orgType: 'TRUST',
        city: 'Ujjain',
        registrationNumber: 'REG-99',
        organizationRegDate: '2025-11-12T00:00:00.000Z',
        leadFollowUpDate: '2026-12-10T00:00:00.000Z',
        contactPerson: '+Aarav',
        phone: '9826000000',
        email: 'lead@malwa.org',
        credentials: [
          { portal: 'NGO Darpan', credentialId: 'darpan_99', credentialPassword: 'Secret#99' },
          { portal: 'Income Tax', credentialId: 'PAN1234', credentialPassword: 'Tax@99' },
        ],
        notes: 'Priority onboarding',
        status: 'ACTIVE',
        activeTasks: 0,
        completedTasks: 0,
      },
    ]);
    expect(csv).toContain(`"'=Malwa Trust"`);
    expect(csv).toContain(`"'+Aarav"`);
    expect(csv).toContain('Ujjain');
    expect(csv).toContain('Portal ID');
    expect(csv).toContain('Portal Password');
    expect(csv).toContain('darpan_99');
    expect(csv).toContain('Secret#99');
    expect(csv).toContain('Income Tax: ID=PAN1234 | Pass=Tax@99');
    expect(csv).toContain('Priority onboarding');
  });

  it('allows quick-add LEAD payloads with person name, mobile, city, and optional NGO details', () => {
    const leadParsed = createClientSchema.safeParse({
      clientType: 'LEAD',
      contactPerson: 'Rajesh Verma',
      phone: '9826012345',
      city: 'Nagpur',
    });
    expect(leadParsed.success).toBe(true);
    if (leadParsed.success) {
      expect(leadParsed.data.orgType ?? null).toBeNull();
      expect(leadParsed.data.name).toBe('');
      expect(leadParsed.data.registrationNumber).toBe('');
    }

    const emptyLead = createClientSchema.safeParse({
      clientType: 'LEAD',
      phone: '9826012345',
      city: 'Indore',
    });
    expect(emptyLead.success).toBe(false);
  });

  it('encrypts/decrypts in production using SESSION_SECRET fallback and recovers ciphertexts across key changes', () => {
    const prevNodeEnv = process.env.NODE_ENV;
    const prevCredKey = process.env.CLIENT_CRED_ENCRYPTION_KEY;
    const prevSession = process.env.SESSION_SECRET;
    try {
      (process.env as Record<string, string | undefined>).NODE_ENV = 'production';
      delete process.env.CLIENT_CRED_ENCRYPTION_KEY;
      process.env.SESSION_SECRET = 'prod-session-secret-with-plenty-length-12345';

      const cipherFromSession = encryptSecret('Darpan@Prod#1');
      expect(isEncryptedSecret(cipherFromSession)).toBe(true);
      expect(decryptSecret(cipherFromSession)).toBe('Darpan@Prod#1');

      // Even if a dedicated CLIENT_CRED_ENCRYPTION_KEY is later configured, old SESSION_SECRET ciphertexts still decrypt
      process.env.CLIENT_CRED_ENCRYPTION_KEY = 'dedicated-cred-key-configured-later-98765';
      const cipherFromDedicated = encryptSecret('IncomeTax@Prod#2');
      expect(decryptSecret(cipherFromDedicated)).toBe('IncomeTax@Prod#2');
      expect(decryptSecret(cipherFromSession)).toBe('Darpan@Prod#1');
    } finally {
      (process.env as Record<string, string | undefined>).NODE_ENV = prevNodeEnv;
      if (prevCredKey === undefined) delete process.env.CLIENT_CRED_ENCRYPTION_KEY;
      else process.env.CLIENT_CRED_ENCRYPTION_KEY = prevCredKey;
      if (prevSession === undefined) delete process.env.SESSION_SECRET;
      else process.env.SESSION_SECRET = prevSession;
    }
  });

  it('validates leadStage, leadFollowUpDate, lead to-do, and follow-up log payloads', () => {
    const patchRes = updateClientSchema.safeParse({
      leadStage: 'FOLLOW_UP',
      leadOwnerId: null,
      leadFollowUpDate: '2026-12-20',
    });
    expect(patchRes.success).toBe(true);

    const todoRes = createLeadTodoSchema.safeParse({
      title: 'Send 12A quotation',
      dueDate: null,
      assignedToId: null,
    });
    expect(todoRes.success).toBe(true);

    const logRes = createLeadFollowUpLogSchema.safeParse({
      channel: 'CALL',
      outcome: 'CONNECTED',
      note: 'Spoke to trustee',
      leadStage: 'CONTACTED',
    });
    expect(logRes.success).toBe(true);

    expect(
      bulkUpdateLeadsSchema.safeParse({
        ids: ['6b2103821cb785a49d5853d0'],
        leadStage: 'HOT',
        leadFollowUpDate: '2026-12-25',
      }).success
    ).toBe(true);

    expect(
      bulkUpdateLeadsSchema.safeParse({
        ids: ['6b2103821cb785a49d5853d0'],
      }).success
    ).toBe(false);
  });
});
