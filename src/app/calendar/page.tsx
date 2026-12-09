import { requirePageAuth } from '@/lib/auth/session';
import { getShellCounts } from '@/lib/services/shell-counts';
import { connectDB } from '@/lib/db';
import { Client, ServiceCategory, Task, User } from '@/models';
import { AppShell } from '@/components/layout/AppShell';
import { ComplianceCalendarView } from '@/components/calendar/ComplianceCalendarView';
import { listRecurringRules } from '@/lib/services/recurring-service';

export default async function CalendarPage() {
  const { user } = await requirePageAuth();
  await connectDB();

  const [counts, tasks, rules, clients, services, users] = await Promise.all([
    getShellCounts(user),
    Task.find({ status: { $ne: 'ARCHIVED' } })
      .select('code title clientId serviceCategoryId currentOwnerId status priority dueDate')
      .populate('clientId', 'name')
      .populate('serviceCategoryId', 'name')
      .populate('currentOwnerId', 'name')
      .sort({ dueDate: 1 })
      .lean(),
    listRecurringRules(),
    Client.find({ status: 'ACTIVE', clientType: { $ne: 'LEAD' } })
      .sort({ name: 1 })
      .select('_id name')
      .lean(),
    ServiceCategory.find({ isActive: true })
      .sort({ sortOrder: 1 })
      .select('_id name defaultChecklistSteps')
      .lean(),
    User.find({ status: 'ACTIVE' }).sort({ name: 1 }).select('_id name').lean(),
  ]);

  return (
    <AppShell user={user} {...counts}>
      <ComplianceCalendarView
        tasks={tasks.map((t) => {
          const clientPop = t.clientId as unknown as { _id?: unknown; name?: string } | null;
          const svcPop = t.serviceCategoryId as unknown as { _id?: unknown; name?: string } | null;
          const ownerPop = t.currentOwnerId as unknown as { _id?: unknown; name?: string } | null;

          return {
            id: String(t._id),
            code: t.code,
            title: t.title,
            clientId: clientPop?._id ? String(clientPop._id) : null,
            clientName: clientPop?.name || 'NGO Client',
            serviceCategoryId: svcPop?._id ? String(svcPop._id) : null,
            serviceName: svcPop?.name || 'Service',
            ownerId: ownerPop?._id ? String(ownerPop._id) : null,
            ownerName: ownerPop?.name || 'Open Pool',
            status: t.status,
            priority: t.priority,
            dueDate: t.dueDate.toISOString(),
          };
        })}
        initialRules={rules}
        clients={clients.map((c) => ({ id: String(c._id), name: c.name }))}
        services={services.map((s) => ({
          id: String(s._id),
          name: s.name,
          defaultChecklistSteps: Array.isArray(s.defaultChecklistSteps)
            ? s.defaultChecklistSteps
            : [],
        }))}
        teammates={users.map((u) => ({ id: String(u._id), name: u.name }))}
        currentUserId={user.id}
        isAdmin={user.role === 'ADMIN'}
      />
    </AppShell>
  );
}
