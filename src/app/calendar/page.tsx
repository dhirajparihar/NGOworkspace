import { requirePageAuth } from '@/lib/auth/session';
import { getShellCounts } from '@/lib/services/shell-counts';
import { connectDB } from '@/lib/db';
import {
  Client,
  RecurringComplianceRule,
  ServiceCategory,
  Task,
  User,
} from '@/models';
import { AppShell } from '@/components/layout/AppShell';
import { ComplianceCalendarView } from '@/components/calendar/ComplianceCalendarView';

export default async function CalendarPage() {
  const { user } = await requirePageAuth();
  await connectDB();

  const [counts, tasks, rules, clients, services, users] = await Promise.all([
    getShellCounts(user),
    Task.find({ status: { $ne: 'ARCHIVED' } })
      .select('code title currentOwnerId status dueDate')
      .sort({ dueDate: 1 })
      .lean(),
    RecurringComplianceRule.find()
      .populate('clientId', 'name')
      .populate('serviceCategoryId', 'name')
      .populate('defaultOwnerId', 'name')
      .sort({ nextSpawnAt: 1 })
      .lean(),
    Client.find({ status: 'ACTIVE', clientType: { $ne: 'LEAD' } })
      .sort({ name: 1 })
      .select('_id name')
      .lean(),
    ServiceCategory.find({ isActive: true }).sort({ sortOrder: 1 }).select('_id name').lean(),
    User.find({ status: 'ACTIVE' }).sort({ name: 1 }).select('_id name').lean(),
  ]);

  return (
    <AppShell user={user} {...counts}>
      <ComplianceCalendarView
        tasks={tasks.map((t) => ({
          id: String(t._id),
          code: t.code,
          title: t.title,
          ownerId: t.currentOwnerId ? String(t.currentOwnerId) : null,
          status: t.status,
          dueDate: t.dueDate.toISOString(),
        }))}
        initialRules={rules.map((r) => ({
          id: String(r._id),
          name: r.name,
          clientName:
            (r.clientId as unknown as { name?: string } | null)?.name || 'All / Template',
          serviceName: (r.serviceCategoryId as unknown as { name?: string })?.name || 'General',
          cadence: r.cadence,
          leadTimeDays: r.leadTimeDays,
          defaultOwnerName:
            (r.defaultOwnerId as unknown as { name?: string } | null)?.name || 'Open Pool',
          priority: r.priority,
          nextSpawnAt: r.nextSpawnAt.toISOString(),
          isActive: r.isActive,
        }))}
        clients={clients.map((c) => ({ id: String(c._id), name: c.name }))}
        services={services.map((s) => ({ id: String(s._id), name: s.name }))}
        teammates={users.map((u) => ({ id: String(u._id), name: u.name }))}
        currentUserId={user.id}
        isAdmin={user.role === 'ADMIN'}
      />
    </AppShell>
  );
}
