import { NextRequest, NextResponse, after } from 'next/server';
import { connectDB } from '@/lib/db';
import { User } from '@/models';
import { verifyPassword } from '@/lib/auth/password';
import { createUserSession, setSessionCookie } from '@/lib/auth/session';
import { getCachedWorkspaceSettings } from '@/lib/settings-cache';
import { loginSchema } from '@/lib/validation/auth';
import { checkRateLimit, getRateLimitClientIp } from '@/lib/rate-limit';

const DUMMY_SCRYPT_HASH =
  'scrypt$00000000000000000000000000000000$' + '0'.repeat(128);

export async function POST(req: NextRequest) {
  try {
    const ip = getRateLimitClientIp(req.headers);
    const rl = checkRateLimit(`login:${ip}`, 15, 60_000);
    if (!rl.allowed) {
      return NextResponse.json(
        {
          error: {
            code: 'RATE_LIMITED',
            message: `Too many sign-in attempts. Try again in ${rl.retryAfterSeconds}s.`,
          },
        },
        { status: 429 }
      );
    }

    const body = await req.json();
    const parsed = loginSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        {
          error: {
            code: 'VALIDATION_ERROR',
            message: parsed.error.issues[0]?.message || 'Invalid credentials format.',
          },
        },
        { status: 400 }
      );
    }

    await connectDB();
    const identifier = parsed.data.identifier.toLowerCase();
    const acctLimit = checkRateLimit(`login:acct:${identifier}`, 10, 60_000);
    if (!acctLimit.allowed) {
      return NextResponse.json(
        {
          error: {
            code: 'RATE_LIMITED',
            message: `Too many sign-in attempts for this account. Try again in ${acctLimit.retryAfterSeconds}s.`,
          },
        },
        { status: 429 }
      );
    }

    const [user, settings] = await Promise.all([
      User.findOne({ email: identifier })
        .select('_id name email phone title role status mustChangePassword passwordHash')
        .lean(),
      parsed.data.rememberMe ? Promise.resolve(null) : getCachedWorkspaceSettings(),
    ]);

    if (!user) {
      await verifyPassword(parsed.data.password, DUMMY_SCRYPT_HASH);
      return NextResponse.json(
        {
          error: {
            code: 'INVALID_CREDENTIALS',
            message: 'Invalid username or password. Please check your credentials and try again.',
          },
        },
        { status: 401 }
      );
    }

    const passwordValid = await verifyPassword(parsed.data.password, user.passwordHash);
    if (!passwordValid) {
      return NextResponse.json(
        {
          error: {
            code: 'INVALID_CREDENTIALS',
            message: 'Invalid username or password. Please check your credentials and try again.',
          },
        },
        { status: 401 }
      );
    }

    if (user.status !== 'ACTIVE') {
      return NextResponse.json(
        {
          error: {
            code: 'ACCOUNT_DEACTIVATED',
            message:
              'Your account has been deactivated. Contact your workspace administrator for access.',
          },
        },
        { status: 403 }
      );
    }

    const { rawToken, expiresAt } = await createUserSession(user._id, {
      rememberMe: parsed.data.rememberMe,
      timeoutMinutes: settings?.sessionTimeoutMinutes,
    });
    // Use a browser session cookie unless "Remember me" is checked so active users stay signed in via sliding DB timeout
    await setSessionCookie(rawToken, parsed.data.rememberMe ? expiresAt : undefined);

    const markActive = () =>
      User.updateOne({ _id: user._id }, { $set: { lastActivityAt: new Date() } });
    if (process.env.VITEST || process.env.NODE_ENV === 'test') {
      await markActive();
    } else {
      try {
        after(async () => {
          await markActive().catch(() => {});
        });
      } catch {
        void markActive().catch(() => {});
      }
    }

    const redirectTo = user.mustChangePassword
      ? '/change-password'
      : user.role === 'ADMIN'
        ? '/admin'
        : '/workspace';

    return NextResponse.json({
      user: {
        id: String(user._id),
        name: user.name,
        email: user.email,
        title: user.title,
        role: user.role,
        mustChangePassword: user.mustChangePassword,
      },
      redirectTo,
    });
  } catch (err) {
    console.error('[POST /api/auth/login]', err);
    return NextResponse.json(
      { error: { code: 'INTERNAL_ERROR', message: 'Unable to sign in right now.' } },
      { status: 500 }
    );
  }
}
