import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import mongoose from 'mongoose';
import { MongoMemoryReplSet } from 'mongodb-memory-server';
import { User, UserSession, WorkspaceSettings } from '@/models';
import { hashPassword } from '@/lib/auth/password';
import { generateOpaqueToken, hashToken } from '@/lib/auth/tokens';

let replset: MongoMemoryReplSet;

beforeAll(async () => {
  replset = await MongoMemoryReplSet.create({ replSet: { count: 1 } });
  await mongoose.connect(replset.getUri());
});

afterAll(async () => {
  await mongoose.disconnect();
  if (replset) await replset.stop();
});

describe('user session security lifecycle', () => {
  it('stores hashed tokens and supports immediate session revocation', async () => {
    await WorkspaceSettings.create({ key: 'default', sessionTimeoutMinutes: 60 });
    const passwordHash = await hashPassword('AdminPass1!');
    const user = await User.create({
      name: 'Session Tester',
      email: 'session@test.org',
      role: 'ADMIN',
      passwordHash,
    });

    const rawToken = generateOpaqueToken(32);
    const tokenHash = hashToken(rawToken);
    expect(tokenHash).not.toBe(rawToken);

    const session = await UserSession.create({
      userId: user._id,
      tokenHash,
      deviceLabel: 'Chrome on Windows',
      expiresAt: new Date(Date.now() + 3600_000),
      lastSeenAt: new Date(),
    });

    expect(session.revokedAt).toBeNull();

    await UserSession.updateMany(
      { userId: user._id, revokedAt: null },
      { $set: { revokedAt: new Date() } }
    );

    const updated = await UserSession.findById(session._id);
    expect(updated?.revokedAt).toBeInstanceOf(Date);
  });
});
