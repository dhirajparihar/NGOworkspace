import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import mongoose from 'mongoose';
import { MongoMemoryReplSet } from 'mongodb-memory-server';
import {
  Client,
  Counter,
  getNextTaskCode,
  ServiceCategory,
  Task,
  TaskActivity,
  User,
} from '@/models';
import { hashPassword } from '@/lib/auth/password';
import { compileModel } from '@/lib/db';

let replset: MongoMemoryReplSet;

beforeAll(async () => {
  replset = await MongoMemoryReplSet.create({ replSet: { count: 1 } });
  await mongoose.connect(replset.getUri());
});

afterAll(async () => {
  await mongoose.disconnect();
  if (replset) await replset.stop();
});

describe('MongoDB Mongoose models & atomic pool pickup', () => {
  it('generates sequential TSK-### codes atomically', async () => {
    await Counter.create({ _id: 'task_code', seq: 100 });
    const c1 = await getNextTaskCode();
    const c2 = await getNextTaskCode();
    expect(c1).toBe('TSK-101');
    expect(c2).toBe('TSK-102');
  });

  it('allows only one consultant to pick up a pool task concurrently', async () => {
    const passwordHash = await hashPassword('Consultant1!');
    const [admin, empA, empB] = await User.create([
      {
        name: 'Elena Rostova',
        email: 'elena@test.org',
        role: 'ADMIN',
        passwordHash,
      },
      {
        name: 'Maya Lin',
        email: 'maya@test.org',
        role: 'EMPLOYEE',
        passwordHash,
      },
      {
        name: 'Arjun Patel',
        email: 'arjun@test.org',
        role: 'EMPLOYEE',
        passwordHash,
      },
    ]);

    const client = await Client.create({
      name: 'Helping Hands Foundation',
      orgType: 'TRUST',
    });

    const service = await ServiceCategory.create({
      name: 'Permanent 12A',
      sortOrder: 1,
      defaultChecklistSteps: ['Trust Deed', 'PAN Card'],
    });

    const task = await Task.create({
      code: await getNextTaskCode(),
      title: '12A Registration',
      clientId: client._id,
      serviceCategoryId: service._id,
      createdById: admin._id,
      currentOwnerId: null,
      status: 'AVAILABLE',
      dueDate: new Date(Date.now() + 86400000 * 7),
      lastUpdatedById: admin._id,
      checklist: [
        { label: 'Trust Deed', sortOrder: 1, isVerified: false },
        { label: 'PAN Card', sortOrder: 2, isVerified: false },
      ],
    });

    const pick = async (userId: mongoose.Types.ObjectId) =>
      Task.findOneAndUpdate(
        {
          _id: task._id,
          currentOwnerId: null,
          status: { $in: ['AVAILABLE', 'RELEASED'] },
        },
        {
          $set: {
            currentOwnerId: userId,
            status: 'IN_PROGRESS',
            lastUpdatedById: userId,
            lastUpdatedAt: new Date(),
          },
          $addToSet: { contributorIds: userId },
          $inc: { version: 1 },
        },
        { new: true }
      );

    const [resA, resB] = await Promise.all([pick(empA._id), pick(empB._id)]);
    const winners = [resA, resB].filter(Boolean);
    expect(winners).toHaveLength(1);
    expect(winners[0]?.status).toBe('IN_PROGRESS');

    await TaskActivity.create({
      taskId: task._id,
      actorId: winners[0]!.currentOwnerId,
      actorName: 'Winner',
      actorRoleSnapshot: 'Current Owner',
      actionType: 'PICKED_UP',
      note: 'Picked up from unassigned pool.',
    });

    const activities = await TaskActivity.find({ taskId: task._id });
    expect(activities).toHaveLength(1);
  });

  it('persists ServiceCategory INR price, durationDays, requiredDocuments, and checklist permanently', async () => {
    const created = await ServiceCategory.create({
      name: '12A & 80G Package',
      price: 18500,
      durationDays: 21,
      requiredDocuments: ['Trust Deed', 'PAN Card'],
      defaultChecklistSteps: ['Verify Trust Deed', 'Upload Form 10A'],
      sortOrder: 99,
      isActive: true,
    });

    const fetched = await ServiceCategory.findById(created._id).lean();
    expect(fetched?.price).toBe(18500);
    expect(fetched?.durationDays).toBe(21);
    expect(fetched?.requiredDocuments).toEqual(['Trust Deed', 'PAN Card']);
    expect(fetched?.defaultChecklistSteps).toEqual(['Verify Trust Deed', 'Upload Form 10A']);

    created.price = null;
    created.durationDays = 30;
    created.requiredDocuments = ['Trust Deed', 'PAN Card', 'Audit Report'];
    await created.save();

    const updated = await ServiceCategory.findById(created._id).lean();
    expect(updated?.price).toBeNull();
    expect(updated?.durationDays).toBe(30);
    expect(updated?.requiredDocuments).toEqual(['Trust Deed', 'PAN Card', 'Audit Report']);
  });

  it('recompiles stale cached Mongoose models when schema adds new paths', async () => {
    const oldSchema = new mongoose.Schema({ name: String }, { collection: 'hmr_test_items' });
    compileModel('HmrTestItem', oldSchema);

    const updatedSchema = new mongoose.Schema(
      {
        name: String,
        price: { type: Number, default: null },
        durationDays: { type: Number, default: null },
        requiredDocuments: { type: [String], default: [] },
      },
      { collection: 'hmr_test_items' }
    );
    const Recompiled = compileModel('HmrTestItem', updatedSchema);

    const saved = await Recompiled.create({
      name: 'Updated Service',
      price: 5000,
      durationDays: 14,
      requiredDocuments: ['PAN Card'],
    });
    const reloaded = await Recompiled.findById(saved._id).lean<{
      name?: string;
      price?: number | null;
      durationDays?: number | null;
      requiredDocuments?: string[];
    }>();
    expect(reloaded?.price).toBe(5000);
    expect(reloaded?.durationDays).toBe(14);
    expect(reloaded?.requiredDocuments).toEqual(['PAN Card']);
  });
});
