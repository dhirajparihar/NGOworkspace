import { requirePageAuth } from '@/lib/auth/session';
import { getShellCounts } from '@/lib/services/shell-counts';
import { connectDB } from '@/lib/db';
import { Client, ServiceCategory, Task, User, WorkspaceSettings } from '@/models';
import { AppShell } from '@/components/layout/AppShell';
import { TaskRowDTO, TaskWorkspaceView } from '@/components/tasks/TaskWorkspaceView';

export default async function EmployeeTasksPage({
  searchParams,
}: {
  searchParams: Promise<{ scope?: string }>;
}) {
  const { user } = await requirePageAuth();
  const sp = await searchParams;
  await connectDB();

  const [counts, tasks, clients, services, users, settings] = await Promise.all([
    getShellCounts(user),
    Task.find({
      $or: [
        { currentOwnerId: user.id, status: { $ne: 'ARCHIVED' } },
        { currentOwnerId: null, status: { $in: ['AVAILABLE', 'RELEASED'] } },
      ],
    })
      .populate('clientId', 'name')
      .populate('serviceCategoryId', 'name')
      .populate('currentOwnerId', 'name')
      .sort({ dueDate: 1 })
      .lean(),
    Client.find({ status: 'ACTIVE', clientType: { $ne: 'LEAD' } })
      .sort({ name: 1 })
      .select('_id name')
      .lean(),
    ServiceCategory.find({ isActive: true }).sort({ sortOrder: 1 }).select('_id name').lean(),
    User.find({ status: 'ACTIVE' }).sort({ name: 1 }).select('_id name').lean(),
    WorkspaceSettings.findOne({ key: 'default' }).lean(),
  ]);

  const initialTasks: TaskRowDTO[] = tasks.map((t) => ({
    id: String(t._id),
    code: t.code,
    title: t.title,
    clientId: String((t.clientId as unknown as { _id?: unknown })?._id || t.clientId),
    clientName: (t.clientId as unknown as { name?: string })?.name || 'NGO Client',
    serviceName: (t.serviceCategoryId as unknown as { name?: string })?.name || 'General',
    ownerId: t.currentOwnerId
      ? String((t.currentOwnerId as unknown as { _id?: unknown })?._id || t.currentOwnerId)
      : null,
    ownerName: (t.currentOwnerId as unknown as { name?: string } | null)?.name || null,
    status: t.status,
    priority: t.priority,
    progressPercent: t.progressPercent,
    dueDate: t.dueDate.toISOString(),
    lastUpdatedAt: t.lastUpdatedAt.toISOString(),
    latestHandoverNote: t.latestHandoverNote
      ? {
          authorName: t.latestHandoverNote.authorName,
          note: t.latestHandoverNote.note,
          releasedAt: t.latestHandoverNote.releasedAt.toISOString(),
        }
      : null,
  }));

  return (
    <AppShell user={user} {...counts}>
      <TaskWorkspaceView
        mode="employee"
        initialTasks={initialTasks}
        clients={clients.map((c) => ({ id: String(c._id), name: c.name }))}
        services={services.map((s) => ({ id: String(s._id), name: s.name }))}
        teammates={users.map((u) => ({ id: String(u._id), name: u.name }))}
        currentUser={{ id: user.id, name: user.name }}
        requireHandoverNote={settings?.requireHandoverNote ?? true}
        initialScope={sp.scope}
      />
    </AppShell>
  );
}
