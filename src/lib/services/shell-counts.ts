import { connectDB } from '@/lib/db';
import { Notification, Task } from '@/models';
import { AuthUserDTO } from '@/lib/auth/session';

export async function getShellCounts(user: AuthUserDTO): Promise<{
  taskBadgeCount: number;
  unreadNotificationCount: number;
}> {
  await connectDB();

  const [taskBadgeCount, unreadNotificationCount] = await Promise.all([
    Task.countDocuments({ status: { $nin: ['COMPLETED', 'ARCHIVED'] } }),
    Notification.countDocuments({ userId: user.id, isRead: false }),
  ]);

  return { taskBadgeCount, unreadNotificationCount };
}
