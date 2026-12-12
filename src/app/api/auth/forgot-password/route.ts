import { NextRequest, NextResponse } from 'next/server';
import { connectDB } from '@/lib/db';
import { PasswordResetToken, User } from '@/models';
import { forgotPasswordSchema } from '@/lib/validation/auth';
import { generateOpaqueToken, hashToken } from '@/lib/auth/tokens';
import { checkRateLimit, getRateLimitClientIp } from '@/lib/rate-limit';
import { getCachedWorkspaceSettings } from '@/lib/settings-cache';
import { DEFAULT_BILLING_PROFILE } from '@/lib/billing/billing-types';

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
    const [user, settings] = await Promise.all([
      User.findOne({ email: parsed.data.email, status: 'ACTIVE' }),
      getCachedWorkspaceSettings(),
    ]);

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

      const appUrl = (
        process.env.APP_URL ||
        (process.env.VERCEL_PROJECT_PRODUCTION_URL
          ? `https://${process.env.VERCEL_PROJECT_PRODUCTION_URL}`
          : req.nextUrl.origin)
      ).replace(/\/+$/, '');
      const resetLink = `${appUrl}/change-password?token=${encodeURIComponent(rawToken)}`;
      const brandName = settings?.consultancyName || DEFAULT_BILLING_PROFILE.consultancyName;
      const supportEmail = settings?.contactEmail || DEFAULT_BILLING_PROFILE.contactEmail;
      const website = settings?.website || DEFAULT_BILLING_PROFILE.website;

      if (process.env.RESEND_API_KEY) {
        await fetch('https://api.resend.com/emails', {
          method: 'POST',
          headers: {
            Authorization: `Bearer ${process.env.RESEND_API_KEY}`,
            'Content-Type': 'application/json',
          },
          body: JSON.stringify({
            from: process.env.EMAIL_FROM || `${brandName} <noreply@ngojankari.in>`,
            to: user.email,
            subject: `Reset your ${brandName} (NJI Manager) password`,
            text: [
              `Hello ${user.name},`,
              '',
              `Reset your NJI Manager password using the link below (valid for 30 minutes):`,
              resetLink,
              '',
              `If you did not request this, you can safely ignore this email or contact ${supportEmail}.`,
              `${brandName} · ${website}`,
            ].join('\n'),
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
