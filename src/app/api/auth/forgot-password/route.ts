import { NextRequest, NextResponse } from 'next/server';
import { connectDB } from '@/lib/db';
import { PasswordResetToken, User } from '@/models';
import { forgotPasswordSchema } from '@/lib/validation/auth';
import { generateOpaqueToken, hashToken } from '@/lib/auth/tokens';
import { checkRateLimit, getRateLimitClientIp } from '@/lib/rate-limit';

export async function POST(req: NextRequest) {
  try {
    const ip = getRateLimitClientIp(req.headers);
    const rl = checkRateLimit(`forgot:${ip}`, 5, 60_000);
    if (!rl.allowed) {
      return NextResponse.json(
        {
          error: {
            code: 'RATE_LIMITED',
            message: `Too many requests. Please wait ${rl.retryAfterSeconds}s.`,
          },
        },
        { status: 429 }
      );
    }

    const body = await req.json();
    const parsed = forgotPasswordSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        {
          error: {
            code: 'VALIDATION_ERROR',
            message: parsed.error.issues[0]?.message || 'Please enter a valid email address.',
          },
        },
        { status: 400 }
      );
    }

    const emailLimit = checkRateLimit(`forgot:email:${parsed.data.email}`, 3, 60_000);
    if (!emailLimit.allowed) {
      return NextResponse.json({
        ok: true,
        message:
          'If an account is associated with that email address, you will receive a password reset link shortly.',
      });
    }

    await connectDB();
    const user = await User.findOne({ email: parsed.data.email, status: 'ACTIVE' });

    if (user) {
      const now = new Date();
      await PasswordResetToken.updateMany(
        { userId: user._id, usedAt: null },
        { $set: { usedAt: now } }
      );

      const rawToken = generateOpaqueToken(32);
      const tokenHash = hashToken(rawToken);
      const expiresAt = new Date(now.getTime() + 30 * 60 * 1000); // 30 minutes

      await PasswordResetToken.create({
        userId: user._id,
        tokenHash,
        expiresAt,
      });

      const appUrl = process.env.APP_URL || 'http://localhost:3000';
      const resetLink = `${appUrl}/change-password?token=${encodeURIComponent(rawToken)}`;

      if (process.env.RESEND_API_KEY) {
        await fetch('https://api.resend.com/emails', {
          method: 'POST',
          headers: {
            Authorization: `Bearer ${process.env.RESEND_API_KEY}`,
            'Content-Type': 'application/json',
          },
          body: JSON.stringify({
            from: process.env.EMAIL_FROM || 'NGO Workspace <noreply@ngoworkspace.org>',
            to: user.email,
            subject: 'Reset your NGO Workspace password',
            text: `Reset your password using this link (valid for 30 minutes): ${resetLink}`,
          }),
        }).catch((e) => console.error('[forgot-password email error]', e));
      } else if (process.env.NODE_ENV !== 'production') {
        console.info(`[forgot-password] Dev reset link for ${user.email}: ${resetLink}`);
      }
    }

    // Privacy-preserving response regardless of whether account exists
    return NextResponse.json({
      ok: true,
      message:
        'If an account is associated with that email address, you will receive a password reset link shortly.',
    });
  } catch (err) {
    console.error('[POST /api/auth/forgot-password]', err);
    return NextResponse.json(
      { error: { code: 'INTERNAL_ERROR', message: 'Unable to process request.' } },
      { status: 500 }
    );
  }
}
