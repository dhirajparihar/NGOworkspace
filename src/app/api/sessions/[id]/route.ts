import { NextRequest, NextResponse } from 'next/server';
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
    if (id === sessionId) {
      throw new ApiError(400, 'CURRENT_SESSION', 'Use Sign Out to end your current session.');
    }

    await connectDB();
    await UserSession.updateOne(
      { _id: id, userId: user.id, revokedAt: null },
      { $set: { revokedAt: new Date() } }
    );
    return NextResponse.json({ ok: true });
  } catch (err) {
    return handleApiError(err);
  }
}
