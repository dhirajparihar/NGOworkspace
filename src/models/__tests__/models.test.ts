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
      portalToken: 'test-token-123',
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
});
