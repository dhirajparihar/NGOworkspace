import { cache } from 'react';
import { cookies, headers } from 'next/headers';
import { redirect } from 'next/navigation';
import { after } from 'next/server';
import { Types } from 'mongoose';
import { connectDB } from '@/lib/db';
import { User, IUser, UserSession, UserRole } from '@/models';
import { getCachedWorkspaceSettings } from '@/lib/settings-cache';
import { generateOpaqueToken, hashToken, parseDeviceLabel } from './tokens';

export const SESSION_COOKIE_NAME = 'ngo_session';

export interface AuthUserDTO {
  id: string;
  name: string;
  email: string;
  phone: string;
  title: string;
  role: UserRole;
  mustChangePassword: boolean;
}

export interface SessionContext {
  user: AuthUserDTO;
  sessionId: string;
}

export type SessionLookupResult =
  | { status: 'authenticated'; context: SessionContext }
  | { status: 'unauthenticated'; reason: 'missing' | 'expired' | 'revoked' | 'deactivated' };

function toAuthUserDTO(
  u: Pick<IUser, '_id' | 'name' | 'email' | 'phone' | 'title' | 'role' | 'mustChangePassword'>
): AuthUserDTO {
  return {
    id: String(u._id),
    name: u.name,
    email: u.email,
    phone: u.phone || '',
    title: u.title,
    role: u.role,
    mustChangePassword: u.mustChangePassword,
  };
}

export async function createUserSession(
  userId: string | Types.ObjectId,
  options: { rememberMe?: boolean; timeoutMinutes?: number } = {}
): Promise<{ rawToken: string; expiresAt: Date; sessionId: string }> {
  await connectDB();
  let timeoutMinutes = options.timeoutMinutes;
  if (!options.rememberMe && timeoutMinutes === undefined) {
    const settings = await getCachedWorkspaceSettings();
    timeoutMinutes = settings?.sessionTimeoutMinutes ?? 480;
  }

  const now = new Date();
  const ttlMs = options.rememberMe
    ? 30 * 24 * 60 * 60 * 1000
    : (timeoutMinutes ?? 480) * 60 * 1000;
  const expiresAt = new Date(now.getTime() + ttlMs);

  const hdrs = await headers();
  const userAgent = hdrs.get('user-agent') || 'Unknown browser';
  const forwarded = hdrs.get('x-forwarded-for');
  const ipAddress = forwarded ? forwarded.split(',')[0].trim() : '127.0.0.1';

  const rawToken = generateOpaqueToken(32);
  const tokenHash = hashToken(rawToken);

  const session = await UserSession.create({
    userId,
    tokenHash,
    userAgent,
    ipAddress,
    deviceLabel: parseDeviceLabel(userAgent),
    rememberMe: Boolean(options.rememberMe),
    expiresAt,
    lastSeenAt: now,
  });

  return { rawToken, expiresAt, sessionId: String(session._id) };
}

export async function setSessionCookie(rawToken: string, expiresAt?: Date): Promise<void> {
  const cookieStore = await cookies();
  cookieStore.set(SESSION_COOKIE_NAME, rawToken, {
    httpOnly: true,
    sameSite: 'lax',
    secure: process.env.NODE_ENV === 'production',
    path: '/',
    ...(expiresAt ? { expires: expiresAt } : {}),
  });
}

export async function clearSessionCookie(): Promise<void> {
  const cookieStore = await cookies();
  cookieStore.delete(SESSION_COOKIE_NAME);
}

async function lookupSessionUncached(): Promise<SessionLookupResult> {
  const cookieStore = await cookies();
  const rawToken = cookieStore.get(SESSION_COOKIE_NAME)?.value;
  if (!rawToken) {
    return { status: 'unauthenticated', reason: 'missing' };
  }

  await connectDB();
  const tokenHash = hashToken(rawToken);

  // Single $lookup aggregation instead of sequential populate round-trips
  const [sessionRows, settings] = await Promise.all([
    UserSession.aggregate<{
      _id: Types.ObjectId;
      revokedAt?: Date | null;
      expiresAt: Date;
      rememberMe: boolean;
      lastSeenAt: Date;
      userDoc?: Pick<
        IUser,
        '_id' | 'name' | 'email' | 'phone' | 'title' | 'role' | 'status' | 'mustChangePassword'
      > | null;
    }>([
      { $match: { tokenHash } },
      { $limit: 1 },
      {
        $lookup: {
          from: User.collection.collectionName,
          localField: 'userId',
          foreignField: '_id',
          pipeline: [
            {
              $project: {
                _id: 1,
                name: 1,
                email: 1,
                phone: 1,
                title: 1,
                role: 1,
                status: 1,
                mustChangePassword: 1,
              },
            },
          ],
          as: 'userDoc',
        },
      },
      { $unwind: { path: '$userDoc', preserveNullAndEmptyArrays: true } },
    ]),
    getCachedWorkspaceSettings(),
  ]);

  const session = sessionRows[0];
  if (!session) {
    return { status: 'unauthenticated', reason: 'missing' };
  }

  if (session.revokedAt) {
    return { status: 'unauthenticated', reason: 'revoked' };
  }

  const now = new Date();
  if (new Date(session.expiresAt).getTime() <= now.getTime()) {
    return { status: 'unauthenticated', reason: 'expired' };
  }

  if (!session.rememberMe) {
    const inactivityMs = (settings?.sessionTimeoutMinutes ?? 480) * 60 * 1000;
    if (now.getTime() - new Date(session.lastSeenAt).getTime() > inactivityMs) {
      await UserSession.updateOne({ _id: session._id }, { $set: { revokedAt: now } });
      return { status: 'unauthenticated', reason: 'expired' };
    }
  }

  const populatedUser = session.userDoc ?? null;

  if (!populatedUser || populatedUser.status !== 'ACTIVE') {
    await UserSession.updateOne({ _id: session._id }, { $set: { revokedAt: now } });
    return { status: 'unauthenticated', reason: 'deactivated' };
  }

  // Throttle session & user activity writes to once per 60 seconds and slide non-rememberMe expiry
  if (now.getTime() - new Date(session.lastSeenAt).getTime() > 60_000) {
    const inactivityMs = (settings?.sessionTimeoutMinutes ?? 480) * 60 * 1000;
    const sessionUpdate: { lastSeenAt: Date; expiresAt?: Date } = { lastSeenAt: now };
    if (!session.rememberMe) {
      sessionUpdate.expiresAt = new Date(now.getTime() + inactivityMs);
    }
    const persistTouch = () =>
      Promise.all([
        UserSession.updateOne({ _id: session._id }, { $set: sessionUpdate }),
        User.updateOne({ _id: populatedUser._id }, { $set: { lastActivityAt: now } }),
      ]);

    if (process.env.VITEST || process.env.NODE_ENV === 'test') {
      await persistTouch();
    } else {
      try {
        after(async () => {
          await persistTouch().catch(() => {});
        });
      } catch {
        void persistTouch().catch(() => {});
      }
    }
  }

  return {
    status: 'authenticated',
    context: {
      user: toAuthUserDTO(populatedUser),
      sessionId: String(session._id),
    },
  };
}

export const lookupSession = cache(lookupSessionUncached);

export async function getCurrentSession(): Promise<SessionContext | null> {
  const res = await lookupSession();
  return res.status === 'authenticated' ? res.context : null;
}

/**
 * Server Component / Page guard with automatic redirects for unauthenticated,
 * forced password change, or insufficient role permissions.
 */
export async function requirePageAuth(options?: {
  role?: UserRole;
  allowMustChangePassword?: boolean;
}): Promise<SessionContext> {
  const res = await lookupSession();
  if (res.status !== 'authenticated') {
    if (res.reason === 'expired') {
      redirect('/login?state=session-expired');
    }
    if (res.reason === 'deactivated') {
      redirect('/login?state=deactivated');
    }
    redirect('/login');
  }

  const { context } = res;
  if (context.user.mustChangePassword && !options?.allowMustChangePassword) {
    redirect('/change-password');
  }

  if (options?.role && context.user.role !== options.role) {
    redirect('/forbidden');
  }

  return context;
}

export async function revokeCurrentSession(): Promise<void> {
  const cookieStore = await cookies();
  const rawToken = cookieStore.get(SESSION_COOKIE_NAME)?.value;
  if (rawToken) {
    await connectDB();
    await UserSession.updateOne(
      { tokenHash: hashToken(rawToken), revokedAt: null },
      { $set: { revokedAt: new Date() } }
    );
  }
  await clearSessionCookie();
}
