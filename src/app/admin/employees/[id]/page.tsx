import { notFound } from 'next/navigation';
import { Types } from 'mongoose';
import { requirePageAuth } from '@/lib/auth/session';
import { getShellCounts } from '@/lib/services/shell-counts';
import { connectDB } from '@/lib/db';
import { Task, TaskActivity, User } from '@/models';
import { AppShell } from '@/components/layout/AppShell';
import { EmployeeDetailsView } from '@/components/employees/EmployeeDetailsView';

export default async function AdminEmployeeDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { user } = await requirePageAuth({ role: 'ADMIN' });
  const { id } = await params;
  if (!Types.ObjectId.isValid(id)) notFound();
  await connectDB();

  const employee = await User.findById(id).lean();
  if (!employee) notFound();

  const [counts, tasks, activities] = await Promise.all([
    getShellCounts(user),
    Task.find({
      $or: [{ currentOwnerId: employee._id }, { contributorIds: employee._id }],
      status: { $ne: 'ARCHIVED' },
    })
      .populate('clientId', 'name')
      .populate('serviceCategoryId', 'name')
      .populate('currentOwnerId', 'name')
      .sort({ dueDate: 1 })
      .lean(),
    TaskActivity.find({ actorId: employee._id })
      .populate('taskId', 'code')
      .sort({ createdAt: -1 })
      .limit(40)
      .lean(),
  ]);

  return (
    <AppShell user={user} {...counts}>
      <EmployeeDetailsView
        initialEmployee={{
          id: String(employee._id),
          name: employee.name,
          email: employee.email,
          phone: employee.phone || '',
          title: employee.title,
          role: employee.role,
          status: employee.status,
          lastActivityAt: employee.lastActivityAt ? employee.lastActivityAt.toISOString() : null,
        }}
        tasks={tasks.map((t) => ({
          id: String(t._id),
          code: t.code,
          title: t.title,
          clientName: (t.clientId as unknown as { name?: string })?.name || 'NGO Client',
          serviceName:
            (t.serviceCategoryId as unknown as { name?: string })?.name || 'General',
          ownerId: t.currentOwnerId
            ? String((t.currentOwnerId as unknown as { _id: unknown })._id)
            : null,
          ownerName: (t.currentOwnerId as unknown as { name?: string } | null)?.name || null,
          status: t.status,
          priority: t.priority,
          dueDate: t.dueDate.toISOString(),
          completedAt: t.completedAt ? t.completedAt.toISOString() : null,
          lastUpdatedAt: t.lastUpdatedAt.toISOString(),
          latestHandoverNote: t.latestHandoverNote?.note,
        }))}
        activities={activities.map((a) => ({
          id: String(a._id),
          taskId: String((a.taskId as unknown as { _id?: unknown })?._id || a.taskId),
          taskCode: (a.taskId as unknown as { code?: string })?.code || '',
          actionType: a.actionType,
          note: a.note,
          createdAt: a.createdAt.toISOString(),
        }))}
      />
    </AppShell>
  );
}
