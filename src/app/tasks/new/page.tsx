import { requirePageAuth } from '@/lib/auth/session';
import { getShellCounts } from '@/lib/services/shell-counts';
import { connectDB } from '@/lib/db';
import { Client, ServiceCategory, Task, User, WorkspaceSettings } from '@/models';
import { AppShell } from '@/components/layout/AppShell';
import { TaskForm } from '@/components/tasks/TaskForm';
import { getEffectiveServiceFees } from '@/lib/services/service-fees';
import { calculateDueDateFromDuration } from '@/lib/utils';
import { extractClientContacts } from '@/lib/clients/contact-helpers';

export default async function NewTaskPage({
  searchParams,
}: {
  searchParams: Promise<{ clientId?: string; ownerId?: string; serviceId?: string }>;
}) {
  const { user } = await requirePageAuth();
  const sp = await searchParams;
  await connectDB();

  const [counts, clients, services, users, settings, activeTasks] = await Promise.all([
    getShellCounts(user),
    Client.find({ status: 'ACTIVE' }).sort({ name: 1 }).lean(),
    ServiceCategory.find({ isActive: true }).sort({ sortOrder: 1, name: 1 }).lean(),
    User.find({ status: 'ACTIVE' }).sort({ name: 1 }).lean(),
    WorkspaceSettings.findOne({ key: 'default' }).lean(),
    Task.find({ status: { $nin: ['COMPLETED', 'ARCHIVED'] } })
      .select('clientId serviceCategoryId code')
      .lean(),
  ]);

  const activeTasksByClient: Record<string, Record<string, string[]>> = {};
  for (const t of activeTasks) {
    const cid = String(t.clientId);
    const sid = String(t.serviceCategoryId);
    if (!activeTasksByClient[cid]) activeTasksByClient[cid] = {};
    if (!activeTasksByClient[cid][sid]) activeTasksByClient[cid][sid] = [];
    activeTasksByClient[cid][sid].push(t.code);
  }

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
        activeTasksByClient={activeTasksByClient}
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
          contacts: extractClientContacts(c),
          email: c.email || '',
          city: c.city || '',
          notes: c.notes || '',
        }))}
        services={services.map((s) => ({
          id: String(s._id),
          name: s.name,
          price: s.price ?? null,
          feeStructure: getEffectiveServiceFees(s),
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
