import { requirePageAuth } from '@/lib/auth/session';
import { getShellCounts } from '@/lib/services/shell-counts';
import { connectDB } from '@/lib/db';
import { Notification } from '@/models';
import { AppShell } from '@/components/layout/AppShell';
import { NotificationsView } from '@/components/notifications/NotificationsView';

export default async function NotificationsPage() {
  const { user } = await requirePageAuth();
  await connectDB();

  const [counts, items] = await Promise.all([
    getShellCounts(user),
    Notification.find({ userId: user.id }).sort({ createdAt: -1 }).limit(100).lean(),
  ]);

  return (
    <AppShell user={user} {...counts}>
      <NotificationsView
        isAdmin={user.role === 'ADMIN'}
        initialItems={items.map((n) => ({
          id: String(n._id),
          category: n.category,
          title: n.title,
          body: n.body,
          taskId: n.taskId ? String(n.taskId) : null,
          taskCode: n.taskCode || '',
          clientId: n.clientId ? String(n.clientId) : null,
          isRead: n.isRead,
          createdAt: n.createdAt.toISOString(),
        }))}
      />
    </AppShell>
  );
}
