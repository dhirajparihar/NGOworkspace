import { requirePageAuth } from '@/lib/auth/session';
import { getShellCounts } from '@/lib/services/shell-counts';
import { connectDB } from '@/lib/db';
import {
  ServiceCategory,
  Task,
  TaskActivity,
  UserSession,
  WorkspaceSettings,
} from '@/models';
import { AppShell } from '@/components/layout/AppShell';
import { AdminHistoryRowDTO, AdminSettingsView } from '@/components/settings/AdminSettingsView';

export default async function AdminSettingsPage() {
  const { user, sessionId } = await requirePageAuth({ role: 'ADMIN' });
  await connectDB();

  const [counts, settingsDoc, services, taskStats, sessions, completedTasks, releasedLogs] =
    await Promise.all([
      getShellCounts(user),
      WorkspaceSettings.findOne({ key: 'default' }).lean(),
      ServiceCategory.find().sort({ sortOrder: 1, name: 1 }).lean(),
      Task.aggregate([
        { $match: { status: { $ne: 'ARCHIVED' } } },
        {
          $group: {
            _id: '$serviceCategoryId',
            activeTasks: { $sum: { $cond: [{ $ne: ['$status', 'COMPLETED'] }, 1, 0] } },
            totalTasks: { $sum: 1 },
          },
        },
      ]),
      UserSession.find({ userId: user.id, revokedAt: null, expiresAt: { $gt: new Date() } })
        .sort({ lastSeenAt: -1 })
        .lean(),
      Task.find({ currentOwnerId: user.id, status: 'COMPLETED' })
        .populate('clientId', 'name')
        .sort({ completedAt: -1 })
        .limit(20)
        .lean(),
      TaskActivity.find({ actorId: user.id, actionType: 'RELEASED' })
        .populate({ path: 'taskId', populate: { path: 'clientId', select: 'name' } })
        .sort({ createdAt: -1 })
        .limit(20)
        .lean(),
    ]);

  const statMap = new Map(
    taskStats.map((s) => [
      String(s._id),
      { activeTasks: s.activeTasks as number, totalTasks: s.totalTasks as number },
    ])
  );

  const workHistory: AdminHistoryRowDTO[] = [
    ...completedTasks.map((t) => ({
      id: String(t._id),
      code: t.code,
      title: t.title,
      clientName: (t.clientId as unknown as { name?: string })?.name || 'NGO Client',
      outcome: 'Completed' as const,
      date: (t.completedAt || t.lastUpdatedAt).toISOString(),
    })),
    ...releasedLogs
      .filter((a) => Boolean(a.taskId))
      .map((a) => {
        const t = a.taskId as unknown as {
          _id: unknown;
          code: string;
          title: string;
          clientId?: { name?: string };
        };
        return {
          id: String(t._id),
          code: t.code,
          title: t.title,
          clientName: t.clientId?.name || 'NGO Client',
          outcome: 'Released with Handover' as const,
          date: a.createdAt.toISOString(),
        };
      }),
  ].sort((a, b) => new Date(b.date).getTime() - new Date(a.date).getTime());

  return (
    <AppShell user={user} {...counts}>
      <AdminSettingsView
        initialSettings={{
          consultancyName: settingsDoc?.consultancyName || 'NGO Workspace Advisory',
          contactEmail: settingsDoc?.contactEmail || 'operations@ngoworkspace.org',
          phone: settingsDoc?.phone || '',
          address: settingsDoc?.address || '',
          timezone: settingsDoc?.timezone || 'Asia/Kolkata',
          defaultPriority: settingsDoc?.defaultPriority || 'MEDIUM',
          allowEmployeePickup: settingsDoc?.allowEmployeePickup ?? true,
          requireHandoverNote: settingsDoc?.requireHandoverNote ?? true,
          allowEmployeeTransfer: settingsDoc?.allowEmployeeTransfer ?? true,
          requireAdminApprovalForCompletion:
            settingsDoc?.requireAdminApprovalForCompletion ?? false,
          deadlineReminderHours: settingsDoc?.deadlineReminderHours ?? 24,
          sessionTimeoutMinutes: settingsDoc?.sessionTimeoutMinutes ?? 60,
        }}
        initialServices={services.map((s) => {
          const st = statMap.get(String(s._id)) ?? { activeTasks: 0, totalTasks: 0 };
          return {
            id: String(s._id),
            name: s.name,
            sortOrder: s.sortOrder,
            isActive: s.isActive,
            defaultChecklistSteps: s.defaultChecklistSteps || [],
            activeTasks: st.activeTasks,
            totalTasks: st.totalTasks,
          };
        })}
        initialSessions={sessions.map((s) => ({
          id: String(s._id),
          deviceLabel: s.deviceLabel,
          ipAddress: s.ipAddress,
          lastSeenAt: s.lastSeenAt.toISOString(),
          isCurrent: String(s._id) === sessionId,
        }))}
        workHistory={workHistory}
        adminName={user.name}
      />
    </AppShell>
  );
}
