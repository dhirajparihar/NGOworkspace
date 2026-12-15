import { NextResponse } from 'next/server';
import { connectDB } from '@/lib/db';
import { Notification } from '@/models';
import { requireApiAuth, handleApiError } from '@/lib/auth/api-guard';

export async function GET() {
  try {
    const { user } = await requireApiAuth();
    await connectDB();

    const items = await Notification.find({ userId: user.id })
      .sort({ createdAt: -1 })
      .limit(100)
      .lean();

    return NextResponse.json({
      items: items.map((n) => ({
        id: String(n._id),
        category: n.category,
        title: n.title,
        body: n.body,
        taskId: n.taskId ? String(n.taskId) : null,
        taskCode: n.taskCode || '',
        clientId: n.clientId ? String(n.clientId) : null,
        isRead: n.isRead,
        createdAt: n.createdAt,
      })),
    });
  } catch (err) {
    return handleApiError(err);
  }
}
