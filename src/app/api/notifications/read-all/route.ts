import { NextResponse } from 'next/server';
import { connectDB } from '@/lib/db';
import { Notification } from '@/models';
import { requireApiAuth, handleApiError } from '@/lib/auth/api-guard';

export async function POST() {
  try {
    const { user } = await requireApiAuth();
    await connectDB();
    await Notification.updateMany(
      { userId: user.id, isRead: false },
      { $set: { isRead: true } }
    );
    return NextResponse.json({ ok: true });
  } catch (err) {
    return handleApiError(err);
  }
}
