import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import mongoose from 'mongoose';
import { MongoMemoryReplSet } from 'mongodb-memory-server';
import {
  Client,
  Counter,
  RecurringComplianceRule,
  ServiceCategory,
  Task,
  User,
  WorkspaceSettings,
} from '@/models';
import { hashPassword } from '@/lib/auth/password';
import {
  readStoredFile,
  storeFileBuffer,
  validateUploadFile,
} from '@/lib/storage/storage';
import {
  computePeriodKey,
  spawnDueRecurringTasks,
} from '@/lib/services/recurring-service';

let replset: MongoMemoryReplSet;

beforeAll(async () => {
  replset = await MongoMemoryReplSet.create({ replSet: { count: 1 } });
  process.env.MONGODB_URI = replset.getUri();
  process.env.STORAGE_PROVIDER = 'gridfs';
  await mongoose.connect(replset.getUri());
  await WorkspaceSettings.create({ key: 'default' });
  await Counter.create({ _id: 'task_code', seq: 200 });
});

afterAll(async () => {
  await mongoose.disconnect();
  if (replset) await replset.stop();
});

describe('Phase 3 Storage Vault & Recurring Compliance Engine', () => {
  it('stores and retrieves files via GridFS and rejects disallowed extensions', async () => {
    expect(() =>
      validateUploadFile({ name: 'payload.exe', type: 'application/x-msdownload', size: 1024 })
    ).toThrow(/Allowed file types/i);

    const payload = Buffer.from('%PDF-1.4 NGO Trust Deed Content', 'utf-8');
    const saved = await storeFileBuffer(payload, 'TrustDeed.pdf', 'application/pdf');
    expect(saved.storageProvider).toBe('gridfs');

    const loaded = await readStoredFile(saved.storageProvider, saved.storageKey);
    expect(loaded.toString('utf-8')).toBe('%PDF-1.4 NGO Trust Deed Content');
  });

  it('spawns recurring compliance tasks idempotently and advances nextSpawnAt', async () => {
    const pwHash = await hashPassword('AdminPass1!');
    await User.create({
      name: 'Elena Rostova',
      email: 'elena-rec@ngo.org',
      role: 'ADMIN',
      passwordHash: pwHash,
    });
    const client = await Client.create({
      name: 'Sahel Education Trust',
      orgType: 'TRUST',
      portalToken: 'portal-sahel-rec',
    });
    const service = await ServiceCategory.create({
      name: 'FCRA Filing',
      sortOrder: 1,
      defaultChecklistSteps: ['Verify bank statement'],
    });

    const spawnDate = new Date('2026-12-01T00:00:00.000Z');
    expect(computePeriodKey(spawnDate, 'QUARTERLY')).toBe('2026-Q4');
    expect(computePeriodKey(spawnDate, 'MONTHLY')).toBe('2026-12');
    expect(computePeriodKey(spawnDate, 'ANNUAL')).toBe('2026');

    const rule = await RecurringComplianceRule.create({
      name: 'FCRA Quarterly Return',
      clientId: client._id,
      serviceCategoryId: service._id,
      cadence: 'QUARTERLY',
      leadTimeDays: 14,
      priority: 'HIGH',
      checklistTemplate: ['Verify foreign receipts'],
      nextSpawnAt: spawnDate,
      isActive: true,
    });

    const firstRun = await spawnDueRecurringTasks(new Date('2026-12-03T00:00:00.000Z'));
    expect(firstRun.spawnedCount).toBe(1);

    const tasks = await Task.find({ recurringRuleId: rule._id });
    expect(tasks).toHaveLength(1);
    expect(tasks[0].title).toContain('2026-Q4');

    // Second run on same date should spawn 0 tasks because nextSpawnAt advanced to Q1 2027
    const secondRun = await spawnDueRecurringTasks(new Date('2026-12-03T00:00:00.000Z'));
    expect(secondRun.spawnedCount).toBe(0);
  });
});
