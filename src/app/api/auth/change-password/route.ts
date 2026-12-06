import { NextRequest, NextResponse } from 'next/server';
import { connectDB, withTransaction } from '@/lib/db';
import { PasswordResetToken, User, UserSession } from '@/models';
import { hashPassword, verifyPassword } from '@/lib/auth/password';
import { hashToken } from '@/lib/auth/tokens';
import { lookupSession, revokeCurrentSession } from '@/lib/auth/session';
import { changePasswordSchema } from '@/lib/validation/auth';
import { checkRateLimit, getRateLimitClientIp } from '@/lib/rate-limit';

export async function POST(req: NextRequest) {
  try {
    const ip = getRateLimitClientIp(req.headers);
    const rl = checkRateLimit(`change-pw:${ip}`, 10, 60_000);
    if (!rl.allowed) {
      return NextResponse.json(
        {
          error: {
            code: 'RATE_LIMITED',
            message: `Too many password attempts. Please wait ${rl.retryAfterSeconds}s.`,
          },
        },
        { status: 429 }
      );
    }

    const body = await req.json();
    const parsed = changePasswordSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        {
          error: {
            code: 'VALIDATION_ERROR',
            message:
              parsed.error.issues[0]?.message ||
              'Ensure your new password meets all requirements and both fields match.',
          },
        },
        { status: 400 }
      );
    }

    await connectDB();
    const now = new Date();

    // Case 1: Password reset token flow (from Forgot Password email link)
    if (parsed.data.resetToken) {
      const tokenHash = hashToken(parsed.data.resetToken);
      const nextHash = await hashPassword(parsed.data.newPassword);

      const txOutcome = await withTransaction(async (session) => {
        const resetDoc = await PasswordResetToken.findOneAndUpdate(
          { tokenHash, usedAt: null, expiresAt: { $gt: now } },
          { $set: { usedAt: now } },
          { new: true, session: session ?? undefined }
        );
        if (!resetDoc) {
          return { ok: false as const, status: 400, code: 'RESET_TOKEN_EXPIRED', message: 'This reset link is no longer valid. Request a new password reset link.' };
        }

        const user = await User.findById(resetDoc.userId).session(session);
        if (!user || user.status !== 'ACTIVE') {
          return { ok: false as const, status: 403, code: 'ACCOUNT_DEACTIVATED', message: 'Account is inactive.' };
        }

        user.passwordHash = nextHash;
        user.mustChangePassword = false;
        user.passwordUpdatedAt = now;
        await user.save({ session: session ?? undefined });

        await UserSession.updateMany(
          { userId: user._id, revokedAt: null },
          { $set: { revokedAt: now } },
          { session: session ?? undefined }
        );

        return { ok: true as const };
      });

      if (!txOutcome.ok) {
        return NextResponse.json(
          { error: { code: txOutcome.code, message: txOutcome.message } },
          { status: txOutcome.status }
        );
      }

      return NextResponse.json({ ok: true, requiresRelogin: true });
    }

    // Case 2: Authenticated user (forced temp-password rotation or voluntary password change)
    const sessionLookup = await lookupSession();
    if (sessionLookup.status !== 'authenticated') {
      return NextResponse.json(
        { error: { code: 'UNAUTHENTICATED', message: 'Authentication required.' } },
        { status: 401 }
      );
    }

    const user = await User.findById(sessionLookup.context.user.id);
    if (!user) {
      return NextResponse.json(
        { error: { code: 'NOT_FOUND', message: 'User not found.' } },
        { status: 404 }
      );
    }

    // Require currentPassword unless user is completing forced first-login rotation
    if (!user.mustChangePassword) {
      if (!parsed.data.currentPassword) {
        return NextResponse.json(
          {
            error: {
              code: 'VALIDATION_ERROR',
              message: 'Please enter your current password.',
            },
          },
          { status: 400 }
        );
      }
      const validCurrent = await verifyPassword(parsed.data.currentPassword, user.passwordHash);
      if (!validCurrent) {
        return NextResponse.json(
          {
            error: {
              code: 'INVALID_CURRENT_PASSWORD',
              message: 'Current password is incorrect.',
            },
          },
          { status: 400 }
        );
      }
    }

    const wasForced = user.mustChangePassword;
    user.passwordHash = await hashPassword(parsed.data.newPassword);
    user.mustChangePassword = false;
    user.passwordUpdatedAt = now;
    await user.save();

    // Revoke other sessions on password change
    await UserSession.updateMany(
      {
        userId: user._id,
        _id: { $ne: sessionLookup.context.sessionId },
        revokedAt: null,
      },
      { $set: { revokedAt: now } }
    );

    if (wasForced) {
      await revokeCurrentSession();
    }

    return NextResponse.json({
      ok: true,
      requiresRelogin: wasForced,
    });
  } catch (err) {
    console.error('[POST /api/auth/change-password]', err);
    return NextResponse.json(
      { error: { code: 'INTERNAL_ERROR', message: 'Unable to update password.' } },
      { status: 500 }
    );
  }
}
