import { Types } from 'mongoose';
import { requirePageAuth } from '@/lib/auth/session';
import { getShellCounts } from '@/lib/services/shell-counts';
import { connectDB } from '@/lib/db';
import { ServiceCategory, Task, TaskActivity, User } from '@/models';
import { AppShell } from '@/components/layout/AppShell';
import { AdminReportsView } from '@/components/reports/AdminReportsView';

export default async function AdminReportsPage({
  searchParams,
}: {
  searchParams: Promise<{ period?: string; service?: string }>;
}) {
  const { user } = await requirePageAuth({ role: 'ADMIN' });
  const sp = await searchParams;
  const period =
    sp.period === '30d' || sp.period === 'qtd' || sp.period === 'ytd' ? sp.period : '90d';
  const serviceFilter =
    sp.service && Types.ObjectId.isValid(sp.service) ? sp.service : 'all';

  const now = new Date();
  const quarterStartMonth = Math.floor(now.getMonth() / 3) * 3;
  const since =
    period === '30d'
      ? new Date(now.getTime() - 30 * 86400_000)
      : period === 'qtd'
        ? new Date(now.getFullYear(), quarterStartMonth, 1)
        : period === 'ytd'
          ? new Date(now.getFullYear(), 0, 1)
          : new Date(now.getTime() - 90 * 86400_000);

  await connectDB();

  const taskQuery: Record<string, unknown> = { status: { $ne: 'ARCHIVED' } };
  if (serviceFilter !== 'all') {
    taskQuery.serviceCategoryId = serviceFilter;
  }

  const [counts, services, allTasks, users, handoverAgg] = await Promise.all([
    getShellCounts(user),
    ServiceCategory.find({ isActive: true }).sort({ sortOrder: 1 }).select('_id name').lean(),
    Task.find(taskQuery).populate('serviceCategoryId', 'name').lean(),
    User.find({ status: 'ACTIVE' }).sort({ name: 1 }).lean(),
    TaskActivity.aggregate([
      { $match: { actionType: 'RELEASED', createdAt: { $gte: since } } },
      { $group: { _id: '$actorId', count: { $sum: 1 } } },
    ]),
  ]);

  const completedInPeriod = allTasks.filter(
    (t) => t.status === 'COMPLETED' && t.completedAt && t.completedAt >= since
  );
  const onTimeCount = completedInPeriod.filter(
    (t) => t.completedAt && t.completedAt.getTime() <= new Date(t.dueDate).getTime()
  ).length;
  const onTimeRate =
    completedInPeriod.length > 0
      ? Math.round((onTimeCount / completedInPeriod.length) * 1000) / 10
      : 100;

  const avgTurnaroundDays =
    completedInPeriod.length > 0
      ? Math.round(
          (completedInPeriod.reduce((sum, t) => {
            const ms = (t.completedAt!.getTime() - t.createdAt.getTime()) / 86400_000;
            return sum + Math.max(0.1, ms);
          }, 0) /
            completedInPeriod.length) *
            10
        ) / 10
      : 0;

  const pendingTasks = allTasks.filter((t) => t.status !== 'COMPLETED');
  const overdueTasks = pendingTasks.filter((t) => new Date(t.dueDate).getTime() < now.getTime());

  // 8-week trend buckets
  const weeklyTrend = Array.from({ length: 8 }, (_, idx) => {
    const weekOffset = 7 - idx;
    const end = new Date(now.getTime() - weekOffset * 7 * 86400_000);
    const start = new Date(end.getTime() - 7 * 86400_000);
    return {
      label: `W${idx + 1}`,
      created: allTasks.filter((t) => t.createdAt >= start && t.createdAt < end).length,
      completed: allTasks.filter(
        (t) => t.completedAt && t.completedAt >= start && t.completedAt < end
      ).length,
    };
  });

  // Service-wise workload
  const serviceTotals = new Map<string, { name: string; total: number; turnarounds: number[] }>();
  for (const t of allTasks) {
    if (t.createdAt < since && t.status === 'COMPLETED') continue;
    const svcName = (t.serviceCategoryId as unknown as { name?: string })?.name || 'General';
    const entry = serviceTotals.get(svcName) || { name: svcName, total: 0, turnarounds: [] };
    entry.total += 1;
    if (t.completedAt) {
      entry.turnarounds.push(Math.max(0.1, (t.completedAt.getTime() - t.createdAt.getTime()) / 86400_000));
    }
    serviceTotals.set(svcName, entry);
  }
  const totalWorkloadTasks = Math.max(
    1,
    Array.from(serviceTotals.values()).reduce((s, e) => s + e.total, 0)
  );
  const serviceWorkload = Array.from(serviceTotals.values())
    .sort((a, b) => b.total - a.total)
    .map((e) => ({
      name: e.name,
      total: e.total,
      sharePct: Math.round((e.total / totalWorkloadTasks) * 100),
      avgTurnaroundDays:
        e.turnarounds.length > 0
          ? Math.round(
              (e.turnarounds.reduce((s, d) => s + d, 0) / e.turnarounds.length) * 10
            ) / 10
          : 0,
    }));

  const handoverMap = new Map(handoverAgg.map((h) => [String(h._id), h.count as number]));
  const employeeContributions = users.map((u) => {
    const uid = String(u._id);
    const worked = allTasks.filter((t) =>
      t.contributorIds.some((c) => String(c) === uid)
    ).length;
    const completed = completedInPeriod.filter(
      (t) => String(t.currentOwnerId || '') === uid
    ).length;
    const empOnTime = completedInPeriod.filter(
      (t) =>
        String(t.currentOwnerId || '') === uid &&
        t.completedAt &&
        t.completedAt.getTime() <= new Date(t.dueDate).getTime()
    ).length;
    const active = pendingTasks.filter((t) => String(t.currentOwnerId || '') === uid).length;
    return {
      id: uid,
      name: u.name,
      role: u.role,
      workedOn: worked,
      completed,
      handovers: handoverMap.get(uid) ?? 0,
      active,
      onTimeRate: completed > 0 ? Math.round((empOnTime / completed) * 100) : 100,
    };
  });

  return (
    <AppShell user={user} {...counts}>
      <AdminReportsView
        data={{
          period,
          serviceId: serviceFilter,
          services: services.map((s) => ({ id: String(s._id), name: s.name })),
          kpis: {
            completedCount: completedInPeriod.length,
            onTimeRate,
            onTimeCount,
            avgTurnaroundDays,
            pendingCount: pendingTasks.length,
            overdueCount: overdueTasks.length,
          },
          weeklyTrend,
          pendingBreakdown: [
            {
              label: 'In Progress',
              count: pendingTasks.filter((t) => t.status === 'IN_PROGRESS').length,
              tone: 'text-info',
              dotTone: 'bg-info',
              href: '/admin/tasks?scope=in-progress',
            },
            {
              label: 'Awaiting Client',
              count: pendingTasks.filter((t) => t.status === 'AWAITING_CLIENT').length,
              tone: 'text-warning',
              dotTone: 'bg-warning',
              href: '/admin/tasks?scope=awaiting-client',
            },
            {
              label: 'Unassigned / Released',
              count: pendingTasks.filter(
                (t) => t.status === 'AVAILABLE' || t.status === 'RELEASED'
              ).length,
              tone: 'text-on-surface',
              dotTone: 'bg-outline',
              href: '/admin/tasks?scope=available',
            },
            {
              label: 'Overdue',
              count: overdueTasks.length,
              tone: overdueTasks.length > 0 ? 'text-error' : 'text-on-surface-variant',
              dotTone: 'bg-error',
              href: '/admin/tasks?scope=overdue',
            },
          ],
          serviceWorkload,
          employeeContributions,
        }}
      />
    </AppShell>
  );
}
