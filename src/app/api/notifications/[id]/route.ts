import { NextRequest, NextResponse } from 'next/server';
import { connectDB } from '@/lib/db';
import { Notification } from '@/models';
import { requireApiAuth, handleApiError } from '@/lib/auth/api-guard';

export async function PATCH(
  _req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { user } = await requireApiAuth();
    const { id } = await params;
    await connectDB();

    await Notification.updateOne(
      { _id: id, userId: user.id },
      { $set: { isRead: true } }
    );
    return NextResponse.json({ ok: true });
  } catch (err) {
    return handleApiError(err);
  }
}
