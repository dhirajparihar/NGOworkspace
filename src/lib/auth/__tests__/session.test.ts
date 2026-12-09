import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import mongoose from 'mongoose';
import { MongoMemoryReplSet } from 'mongodb-memory-server';
import { User, UserSession, WorkspaceSettings } from '@/models';
import { hashPassword } from '@/lib/auth/password';
import { generateOpaqueToken, hashToken } from '@/lib/auth/tokens';

let mockedSessionCookie: string | undefined;

vi.mock('next/headers', () => ({
  cookies: async () => ({
    get: (name: string) =>
      name === 'ngo_session' && mockedSessionCookie
        ? { name: 'ngo_session', value: mockedSessionCookie }
        : undefined,
    set: () => {},
    delete: () => {},
  }),
  headers: async () => new Headers(),
}));

import { lookupSession } from '@/lib/auth/session';

let replset: MongoMemoryReplSet;

beforeAll(async () => {
  replset = await MongoMemoryReplSet.create({ replSet: { count: 1 } });
  process.env.MONGODB_URI = replset.getUri();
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

  it('slides expiresAt forward for active non-rememberMe sessions and expires idle ones', async () => {
    const user = await User.findOne({ email: 'session@test.org' }).lean();
    expect(user).toBeTruthy();

    const activeToken = generateOpaqueToken(32);
    const oldLastSeen = new Date(Date.now() - 10 * 60_000);
    const oldExpiresAt = new Date(Date.now() + 50 * 60_000);

    const activeSession = await UserSession.create({
      userId: user!._id,
      tokenHash: hashToken(activeToken),
      rememberMe: false,
      expiresAt: oldExpiresAt,
      lastSeenAt: oldLastSeen,
    });

    mockedSessionCookie = activeToken;
    const activeRes = await lookupSession();
    expect(activeRes.status).toBe('authenticated');

    const refreshed = await UserSession.findById(activeSession._id).lean();
    expect(refreshed?.expiresAt.getTime()).toBeGreaterThan(oldExpiresAt.getTime());
    expect(refreshed?.lastSeenAt.getTime()).toBeGreaterThan(oldLastSeen.getTime());

    const idleToken = generateOpaqueToken(32);
    const idleSession = await UserSession.create({
      userId: user!._id,
      tokenHash: hashToken(idleToken),
      rememberMe: false,
      expiresAt: new Date(Date.now() + 5 * 60_000),
      lastSeenAt: new Date(Date.now() - 65 * 60_000),
    });

    mockedSessionCookie = idleToken;
    const idleRes = await lookupSession();
    expect(idleRes).toEqual({ status: 'unauthenticated', reason: 'expired' });

    const revokedIdle = await UserSession.findById(idleSession._id).lean();
    expect(revokedIdle?.revokedAt).toBeInstanceOf(Date);
    mockedSessionCookie = undefined;
  });
});
