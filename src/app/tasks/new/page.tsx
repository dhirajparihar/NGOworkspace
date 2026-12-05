import { requirePageAuth } from '@/lib/auth/session';
import { getShellCounts } from '@/lib/services/shell-counts';
import { connectDB } from '@/lib/db';
import { Client, ServiceCategory, User, WorkspaceSettings } from '@/models';
import { AppShell } from '@/components/layout/AppShell';
import { TaskForm } from '@/components/tasks/TaskForm';

export default async function NewTaskPage({
  searchParams,
}: {
  searchParams: Promise<{ clientId?: string; ownerId?: string; serviceId?: string }>;
}) {
  const { user } = await requirePageAuth();
  const sp = await searchParams;
  await connectDB();

  const [counts, clients, services, users, settings] = await Promise.all([
    getShellCounts(user),
    Client.find({ status: 'ACTIVE', clientType: { $ne: 'LEAD' } }).sort({ name: 1 }).lean(),
    ServiceCategory.find({ isActive: true }).sort({ sortOrder: 1, name: 1 }).lean(),
    User.find({ status: 'ACTIVE' }).sort({ name: 1 }).lean(),
    WorkspaceSettings.findOne({ key: 'default' }).lean(),
  ]);

  const preselectedService =
    (sp.serviceId && services.find((s) => String(s._id) === sp.serviceId)) || services[0];
  const firstServiceDays = preselectedService?.durationDays;
  const defaultDue = new Date(
    Date.now() + (firstServiceDays && firstServiceDays > 0 ? firstServiceDays : 7) * 86400_000
  )
    .toISOString()
    .slice(0, 10);
  const preselectedClientId =
    sp.clientId && clients.some((c) => String(c._id) === sp.clientId)
      ? sp.clientId
      : clients[0]
        ? String(clients[0]._id)
        : '';

  return (
    <AppShell user={user} {...counts}>
      <TaskForm
        mode="create"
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
          label: `${u.name}${u._id.toString() === user.id ? ' (Myself)' : ''}${u.role === 'ADMIN' ? ' · Admin' : ''}`,
        }))}
        initialData={{
          title: '',
          description: '',
          clientId: preselectedClientId,
          serviceCategoryId: preselectedService ? String(preselectedService._id) : '',
          initialOwnerId: sp.ownerId || '',
          priority: settings?.defaultPriority ?? 'MEDIUM',
          dueDate: defaultDue,
          checklistSteps: [],
        }}
        backHref={user.role === 'ADMIN' ? '/admin/tasks' : '/workspace/tasks'}
      />
    </AppShell>
  );
}
