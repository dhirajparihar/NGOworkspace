import { requirePageAuth } from '@/lib/auth/session';
import { getShellCounts } from '@/lib/services/shell-counts';
import { connectDB } from '@/lib/db';
import { Client, ServiceCategory, User, WorkspaceSettings } from '@/models';
import { AppShell } from '@/components/layout/AppShell';
import { TaskForm } from '@/components/tasks/TaskForm';
import { calculateDueDateFromDuration } from '@/lib/utils';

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
    Client.find({ status: 'ACTIVE' }).sort({ name: 1 }).lean(),
    ServiceCategory.find({ isActive: true }).sort({ sortOrder: 1, name: 1 }).lean(),
    User.find({ status: 'ACTIVE' }).sort({ name: 1 }).lean(),
    WorkspaceSettings.findOne({ key: 'default' }).lean(),
  ]);

  const preselectedService = sp.serviceId
    ? services.find((s) => String(s._id) === sp.serviceId)
    : undefined;
  const defaultDue = calculateDueDateFromDuration(preselectedService?.durationDays);
  const preselectedClientId =
    sp.clientId && clients.some((c) => String(c._id) === sp.clientId) ? sp.clientId : '';

  return (
    <AppShell user={user} {...counts}>
      <TaskForm
        mode="create"
        isAdmin={user.role === 'ADMIN'}
        clients={clients.map((c) => ({
          id: String(c._id),
          label: c.name,
          clientType: c.clientType || 'CLIENT',
          orgType: c.orgType ?? null,
          registrationNumber: c.registrationNumber || '',
          organizationRegDate: c.organizationRegDate
            ? c.organizationRegDate.toISOString()
            : null,
          contactPerson: c.contactPerson || '',
          phone: c.phone || '',
          email: c.email || '',
          city: c.city || '',
          notes: c.notes || '',
        }))}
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
          description: '',
          clientId: preselectedClientId,
          serviceCategoryId: preselectedService ? String(preselectedService._id) : '',
          initialOwnerId: sp.ownerId || '',
          priority: settings?.defaultPriority ?? 'MEDIUM',
          dueDate: defaultDue,
          checklistSteps: preselectedService?.defaultChecklistSteps
            ? preselectedService.defaultChecklistSteps.map((label) => ({
                label,
                isVerified: false,
              }))
            : [],
        }}
        backHref={user.role === 'ADMIN' ? '/admin/tasks' : '/workspace/tasks'}
      />
    </AppShell>
  );
}
