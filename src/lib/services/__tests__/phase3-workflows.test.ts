import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import mongoose from 'mongoose';
import { MongoMemoryReplSet } from 'mongodb-memory-server';
import {
  Client,
  Counter,
  DocumentFile,
  RecurringComplianceRule,
  ServiceCategory,
  Task,
  User,
  WorkspaceSettings,
} from '@/models';
import { hashPassword } from '@/lib/auth/password';
import { createDocumentLinkSchema } from '@/lib/validation/document';
import {
  computePeriodKey,
  spawnDueRecurringTasks,
} from '@/lib/services/recurring-service';

let replset: MongoMemoryReplSet;

beforeAll(async () => {
  replset = await MongoMemoryReplSet.create({ replSet: { count: 1 } });
  process.env.MONGODB_URI = replset.getUri();
  await mongoose.connect(replset.getUri());
  await WorkspaceSettings.create({ key: 'default' });
  await Counter.create({ _id: 'task_code', seq: 200 });
});

afterAll(async () => {
  await mongoose.disconnect();
  if (replset) await replset.stop();
});

describe('Phase 3 Document Links & Recurring Compliance Engine', () => {
  it('stores document links on both tasks and clients and rejects unsafe URLs', async () => {
    const unsafe = createDocumentLinkSchema.safeParse({
      name: 'Bad Link',
      url: 'javascript:alert(1)',
      clientId: new mongoose.Types.ObjectId().toString(),
    });
    expect(unsafe.success).toBe(false);

    const client = await Client.create({
      name: 'Narmada Valley Foundation',
      orgType: 'TRUST',
    });
    const service = await ServiceCategory.create({
      name: '12A Compliance',
      sortOrder: 1,
      defaultChecklistSteps: ['Verify Trust Deed'],
    });
    const admin = await User.create({
      name: 'Link Tester',
      email: 'links@ngo.org',
      role: 'ADMIN',
      passwordHash: await hashPassword('AdminPass1!'),
    });
    const task = await Task.create({
      code: 'TSK-901',
      title: '12A Filing',
      clientId: client._id,
      serviceCategoryId: service._id,
      createdById: admin._id,
      dueDate: new Date('2026-12-20T00:00:00.000Z'),
      lastUpdatedById: admin._id,
    });

    const [taskDoc, clientDoc] = await DocumentFile.create([
      {
        taskId: task._id,
        clientId: client._id,
        fileName: 'Audited Statements FY25',
        url: 'https://drive.google.com/file/d/abc123/view',
        docType: 'Task Document Link',
        uploadedByUserId: admin._id,
        uploadedByLabel: admin.name,
      },
      {
        taskId: null,
        clientId: client._id,
        fileName: 'Master Trust Deed',
        url: 'https://onedrive.live.com/trust-deed',
        docType: 'Client Document Link',
        uploadedByUserId: admin._id,
        uploadedByLabel: admin.name,
      },
    ]);

    expect(String(taskDoc.taskId)).toBe(String(task._id));
    expect(taskDoc.url).toBe('https://drive.google.com/file/d/abc123/view');
    expect(clientDoc.taskId).toBeNull();
    expect(clientDoc.url).toBe('https://onedrive.live.com/trust-deed');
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
