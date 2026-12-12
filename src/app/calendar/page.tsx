import { requirePageAuth } from '@/lib/auth/session';
import { getShellCounts } from '@/lib/services/shell-counts';
import { connectDB } from '@/lib/db';
import { Client, RecurringComplianceRule, ServiceCategory, Task, User } from '@/models';
import { AppShell } from '@/components/layout/AppShell';
import { ComplianceCalendarView } from '@/components/calendar/ComplianceCalendarView';

export default async function CalendarPage() {
  const { user } = await requirePageAuth();
  await connectDB();

  // Single parallel batch with zero .populate() follow-up round-trips
  const [counts, tasks, ruleDocs, allClients, allServices, allUsers] = await Promise.all([
    getShellCounts(user),
    Task.find({ status: { $ne: 'ARCHIVED' } })
      .select('code clientId serviceCategoryId currentOwnerId status priority dueDate')
      .sort({ dueDate: 1 })
      .lean(),
    RecurringComplianceRule.find().sort({ nextSpawnAt: 1 }).lean(),
    Client.find().sort({ name: 1 }).select('_id name status clientType').lean(),
    ServiceCategory.find()
      .sort({ sortOrder: 1 })
      .select('_id name isActive defaultChecklistSteps')
      .lean(),
    User.find().sort({ name: 1 }).select('_id name status').lean(),
  ]);

  const clientNameMap = new Map(allClients.map((c) => [String(c._id), c.name]));
  const serviceNameMap = new Map(allServices.map((s) => [String(s._id), s.name]));
  const userNameMap = new Map(allUsers.map((u) => [String(u._id), u.name]));

  const activeClients = allClients.filter(
    (c) => c.status === 'ACTIVE' && c.clientType !== 'LEAD'
  );
  const activeServices = allServices.filter((s) => s.isActive);
  const activeUsers = allUsers.filter((u) => u.status === 'ACTIVE');

  return (
    <AppShell user={user} {...counts}>
      <ComplianceCalendarView
        tasks={tasks.map((t) => {
          const clientId = t.clientId ? String(t.clientId) : null;
          const serviceCategoryId = t.serviceCategoryId ? String(t.serviceCategoryId) : null;
          const ownerId = t.currentOwnerId ? String(t.currentOwnerId) : null;

          return {
            id: String(t._id),
            code: t.code,
            clientId,
            clientName: (clientId && clientNameMap.get(clientId)) || 'NGO Client',
            serviceCategoryId,
            serviceName:
              (serviceCategoryId && serviceNameMap.get(serviceCategoryId)) || 'Service',
            ownerId,
            ownerName: (ownerId && userNameMap.get(ownerId)) || 'Open Pool',
            status: t.status,
            priority: t.priority,
            dueDate: t.dueDate.toISOString(),
          };
        })}
        initialRules={ruleDocs.map((r) => {
          const clientId = r.clientId ? String(r.clientId) : null;
          const serviceCategoryId = String(r.serviceCategoryId);
          const ownerId = r.defaultOwnerId ? String(r.defaultOwnerId) : null;
          return {
            id: String(r._id),
            name: r.name,
            clientId,
            clientName:
              (clientId && clientNameMap.get(clientId)) || 'All Active Clients',
            serviceCategoryId,
            serviceName: serviceNameMap.get(serviceCategoryId) || 'General',
            cadence: r.cadence,
            leadTimeDays: r.leadTimeDays,
            defaultOwnerId: ownerId,
            defaultOwnerName: (ownerId && userNameMap.get(ownerId)) || 'Open Pool',
            priority: r.priority,
            checklistTemplate: Array.isArray(r.checklistTemplate) ? r.checklistTemplate : [],
            nextSpawnAt: r.nextSpawnAt.toISOString(),
            isActive: r.isActive,
          };
        })}
        clients={activeClients.map((c) => ({ id: String(c._id), name: c.name }))}
        services={activeServices.map((s) => ({
          id: String(s._id),
          name: s.name,
          defaultChecklistSteps: Array.isArray(s.defaultChecklistSteps)
            ? s.defaultChecklistSteps
            : [],
        }))}
        teammates={activeUsers.map((u) => ({ id: String(u._id), name: u.name }))}
        currentUserId={user.id}
        isAdmin={user.role === 'ADMIN'}
      />
    </AppShell>
  );
}
