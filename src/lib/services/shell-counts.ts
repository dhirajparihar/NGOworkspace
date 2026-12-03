import { connectDB } from '@/lib/db';
import { Notification, Task } from '@/models';
import { AuthUserDTO } from '@/lib/auth/session';

export async function getShellCounts(user: AuthUserDTO): Promise<{
  taskBadgeCount: number;
  unreadNotificationCount: number;
}> {
  await connectDB();

  const taskQuery =
    user.role === 'ADMIN'
      ? { status: { $nin: ['COMPLETED', 'ARCHIVED'] } }
      : {
          $or: [
            { currentOwnerId: user.id, status: { $nin: ['COMPLETED', 'ARCHIVED'] } },
            { currentOwnerId: null, status: { $in: ['AVAILABLE', 'RELEASED'] } },
          ],
        };

  const [taskBadgeCount, unreadNotificationCount] = await Promise.all([
    Task.countDocuments(taskQuery),
    Notification.countDocuments({ userId: user.id, isRead: false }),
  ]);

  return { taskBadgeCount, unreadNotificationCount };
}
