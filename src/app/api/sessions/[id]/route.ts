import { NextRequest, NextResponse } from 'next/server';
import { Types } from 'mongoose';
import { connectDB } from '@/lib/db';
import { UserSession } from '@/models';
import { requireApiAuth, handleApiError, ApiError } from '@/lib/auth/api-guard';

export async function DELETE(
  _req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { user, sessionId } = await requireApiAuth();
    const { id } = await params;
    if (!Types.ObjectId.isValid(id)) {
      throw new ApiError(400, 'INVALID_ID', 'Invalid session ID.');
    }
    if (id === sessionId) {
      throw new ApiError(400, 'CURRENT_SESSION', 'Use Sign Out to end your current session.');
    }

    await connectDB();
    const filter =
      user.role === 'ADMIN'
        ? { _id: id, revokedAt: null }
        : { _id: id, userId: user.id, revokedAt: null };
    await UserSession.updateOne(filter, { $set: { revokedAt: new Date() } });
    return NextResponse.json({ ok: true });
  } catch (err) {
    return handleApiError(err);
  }
}
