import { NextRequest, NextResponse } from 'next/server';
import { connectDB } from '@/lib/db';
import { PasswordResetToken, User, UserSession } from '@/models';
import { hashPassword, verifyPassword } from '@/lib/auth/password';
import { hashToken } from '@/lib/auth/tokens';
import { lookupSession, revokeCurrentSession } from '@/lib/auth/session';
import { changePasswordSchema } from '@/lib/validation/auth';

export async function POST(req: NextRequest) {
  try {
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
      const resetDoc = await PasswordResetToken.findOne({ tokenHash });
      if (!resetDoc || resetDoc.usedAt || resetDoc.expiresAt.getTime() <= now.getTime()) {
        return NextResponse.json(
          {
            error: {
              code: 'RESET_TOKEN_EXPIRED',
              message: 'This reset link is no longer valid. Request a new password reset link.',
            },
          },
          { status: 400 }
        );
      }

      const user = await User.findById(resetDoc.userId);
      if (!user || user.status !== 'ACTIVE') {
        return NextResponse.json(
          { error: { code: 'ACCOUNT_DEACTIVATED', message: 'Account is inactive.' } },
          { status: 403 }
        );
      }

      user.passwordHash = await hashPassword(parsed.data.newPassword);
      user.mustChangePassword = false;
      user.passwordUpdatedAt = now;
      await user.save();

      resetDoc.usedAt = now;
      await resetDoc.save();

      await UserSession.updateMany(
        { userId: user._id, revokedAt: null },
        { $set: { revokedAt: now } }
      );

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
