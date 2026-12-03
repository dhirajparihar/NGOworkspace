import { requirePageAuth } from '@/lib/auth/session';
import { getShellCounts } from '@/lib/services/shell-counts';
import { connectDB } from '@/lib/db';
import { Task, TaskActivity } from '@/models';
import { AppShell } from '@/components/layout/AppShell';
import { WorkHistoryItemDTO, WorkHistoryView } from '@/components/tasks/WorkHistoryView';

export default async function EmployeeWorkHistoryPage() {
  const { user } = await requirePageAuth();
  await connectDB();

  const [counts, totalWorkedCount, completedTasks, releaseActivities] = await Promise.all([
    getShellCounts(user),
    Task.countDocuments({ contributorIds: user.id, status: { $ne: 'ARCHIVED' } }),
    Task.find({ currentOwnerId: user.id, status: 'COMPLETED' })
      .populate('clientId', 'name')
      .populate('serviceCategoryId', 'name')
      .sort({ completedAt: -1 })
      .lean(),
    TaskActivity.find({ actorId: user.id, actionType: 'RELEASED' })
      .populate({
        path: 'taskId',
        populate: [
          { path: 'clientId', select: 'name' },
          { path: 'serviceCategoryId', select: 'name' },
        ],
      })
      .sort({ createdAt: -1 })
      .lean(),
  ]);

  const items: WorkHistoryItemDTO[] = [
    ...completedTasks.map((t) => ({
      id: String(t._id),
      code: t.code,
      title: t.title,
      clientName: (t.clientId as unknown as { name?: string })?.name || 'NGO Client',
      serviceName: (t.serviceCategoryId as unknown as { name?: string })?.name || 'General',
      contribution: t.latestProgressNote || 'Completed deliverable and verified all steps.',
      outcome: 'COMPLETED' as const,
      date: (t.completedAt || t.lastUpdatedAt).toISOString(),
    })),
    ...releaseActivities
      .filter((a) => Boolean(a.taskId))
      .map((a) => {
        const t = a.taskId as unknown as {
          _id: unknown;
          code: string;
          title: string;
          clientId?: { name?: string };
          serviceCategoryId?: { name?: string };
        };
        return {
          id: String(t._id),
          code: t.code,
          title: t.title,
          clientName: t.clientId?.name || 'NGO Client',
          serviceName: t.serviceCategoryId?.name || 'General',
          contribution: a.note,
          outcome: 'RELEASED' as const,
          date: a.createdAt.toISOString(),
        };
      }),
  ].sort((a, b) => new Date(b.date).getTime() - new Date(a.date).getTime());

  return (
    <AppShell user={user} {...counts}>
      <WorkHistoryView items={items} totalWorkedCount={totalWorkedCount} />
    </AppShell>
  );
}
