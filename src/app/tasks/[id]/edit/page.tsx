import { notFound } from 'next/navigation';
import { Types } from 'mongoose';
import { requirePageAuth } from '@/lib/auth/session';
import { getShellCounts } from '@/lib/services/shell-counts';
import { connectDB } from '@/lib/db';
import { Client, ServiceCategory, Task, User } from '@/models';
import { AppShell } from '@/components/layout/AppShell';
import { TaskForm } from '@/components/tasks/TaskForm';
import { toIstDateKey } from '@/lib/tasks/task-workspace-helpers';

export default async function EditTaskPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { user } = await requirePageAuth();
  const { id } = await params;
  if (!Types.ObjectId.isValid(id)) notFound();
  await connectDB();

  const task = await Task.findById(id).lean();
  if (!task) notFound();

  const [counts, clients, services, users] = await Promise.all([
    getShellCounts(user),
    Client.find({
      status: 'ACTIVE',
      $or: [{ clientType: { $ne: 'LEAD' } }, { _id: task.clientId }],
    })
      .sort({ name: 1 })
      .lean(),
    ServiceCategory.find({ isActive: true }).sort({ sortOrder: 1, name: 1 }).lean(),
    User.find({ status: 'ACTIVE' }).sort({ name: 1 }).lean(),
  ]);

  return (
    <AppShell user={user} {...counts}>
      <TaskForm
        mode="edit"
        isAdmin={user.role === 'ADMIN'}
        clients={clients.map((c) => ({ id: String(c._id), label: c.name }))}
        services={services.map((s) => ({
          id: String(s._id),
          name: s.name,
          price: s.price ?? null,
          durationDays: s.durationDays ?? null,
          requiredDocuments: s.requiredDocuments || [],
          defaultChecklistSteps: s.defaultChecklistSteps || [],
        }))}
        owners={users.map((u) => ({
          id: String(u._id),
          label: u.name,
        }))}
        initialData={{
          id: String(task._id),
          code: task.code,
          title: task.title,
          description: task.description,
          clientId: String(task.clientId),
          serviceCategoryId: String(task.serviceCategoryId),
          initialOwnerId: task.currentOwnerId ? String(task.currentOwnerId) : '',
          priority: task.priority,
          dueDate: toIstDateKey(task.dueDate),
          checklistSteps: task.checklist.map((c) => ({
            id: String(c._id),
            label: c.label,
            isVerified: c.isVerified,
          })),
        }}
        backHref={`/tasks/${task._id}`}
      />
    </AppShell>
  );
}
