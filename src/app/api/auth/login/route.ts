import { NextRequest, NextResponse } from 'next/server';
import { connectDB } from '@/lib/db';
import { User } from '@/models';
import { verifyPassword } from '@/lib/auth/password';
import { createUserSession, setSessionCookie } from '@/lib/auth/session';
import { loginSchema } from '@/lib/validation/auth';
import { checkRateLimit } from '@/lib/rate-limit';

export async function POST(req: NextRequest) {
  try {
    const ip = req.headers.get('x-forwarded-for')?.split(',')[0].trim() || '127.0.0.1';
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
    const user = await User.findOne({ email: identifier });

    if (!user) {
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
    });
    await setSessionCookie(rawToken, expiresAt);

    user.lastActivityAt = new Date();
    await user.save();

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
