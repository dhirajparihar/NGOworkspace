import { connectDB } from '@/lib/db';
import { Notification } from '@/models';

/**
 * Marks all unread notifications belonging to a specific user + task as read.
 */
export async function markTaskNotificationsRead(userId: string, taskId: string): Promise<number> {
  await connectDB();
  const res = await Notification.updateMany(
    { userId, taskId, isRead: false },
    { $set: { isRead: true } }
  );
  return res.modifiedCount ?? 0;
}
