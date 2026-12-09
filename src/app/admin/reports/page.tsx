import { Types } from 'mongoose';
import { requirePageAuth } from '@/lib/auth/session';
import { getShellCounts } from '@/lib/services/shell-counts';
import { connectDB } from '@/lib/db';
import { ServiceCategory, Task, TaskActivity, User } from '@/models';
import { AppShell } from '@/components/layout/AppShell';
import { AdminReportsView } from '@/components/reports/AdminReportsView';
import { getBillingAnalytics } from '@/lib/services/reports-billing-service';

function getIstParts(date: Date): { year: number; month: number; istDateKey: string } {
  const istDateKey = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Kolkata',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(date);
  const [y, m] = istDateKey.split('-').map(Number);
  return { year: y, month: m, istDateKey };
}

export default async function AdminReportsPage({
  searchParams,
}: {
  searchParams: Promise<{ period?: string; service?: string }>;
}) {
  const { user } = await requirePageAuth({ role: 'ADMIN' });
  const sp = await searchParams;
  const period = sp.period || '90d';
  const serviceFilter = sp.service || 'all';

  const now = new Date();
  const { year: istYear, month: istMonth, istDateKey: todayIstKey } = getIstParts(now);
  const quarterStartMonth = Math.floor((istMonth - 1) / 3) * 3 + 1;
  const istTodayStart = new Date(`${todayIstKey}T00:00:00.000+05:30`);

  const since =
    period === '30d'
      ? new Date(now.getTime() - 30 * 86400_000)
      : period === 'qtd'
        ? new Date(`${istYear}-${String(quarterStartMonth).padStart(2, '0')}-01T00:00:00.000+05:30`)
        : period === 'ytd'
          ? new Date(`${istYear}-01-01T00:00:00.000+05:30`)
          : new Date(now.getTime() - 90 * 86400_000);

  await connectDB();

  const serviceObjectId =
    serviceFilter !== 'all' && Types.ObjectId.isValid(serviceFilter)
      ? new Types.ObjectId(serviceFilter)
      : null;

  const taskMatch: Record<string, unknown> = { status: { $ne: 'ARCHIVED' } };
  if (serviceObjectId) {
    taskMatch.serviceCategoryId = serviceObjectId;
  }

  const weekWindows = Array.from({ length: 8 }, (_, idx) => {
    const weekOffset = 7 - idx;
    const end = new Date(now.getTime() - weekOffset * 7 * 86400_000);
    const start = new Date(end.getTime() - 7 * 86400_000);
    return { idx, label: `W${idx + 1}`, start, end };
  });

  const [counts, allServices, users, taskAggArr, handoverAgg] = await Promise.all([
    getShellCounts(user),
    ServiceCategory.find({}).sort({ sortOrder: 1 }).select('_id name isActive').lean(),
    User.find({ status: 'ACTIVE' }).select('_id name role').sort({ name: 1 }).lean(),
    Task.aggregate([
      { $match: taskMatch },
      {
        $facet: {
          completedSummary: [
            { $match: { status: 'COMPLETED', completedAt: { $gte: since } } },
            {
              $project: {
                currentOwnerId: 1,
                turnaroundDays: {
                  $max: [
                    0.1,
                    { $divide: [{ $subtract: ['$completedAt', '$createdAt'] }, 86400_000] },
                  ],
                },
                completedIstKey: {
                  $dateToString: {
                    date: '$completedAt',
                    format: '%Y-%m-%d',
                    timezone: 'Asia/Kolkata',
                  },
                },
                dueIstKey: {
                  $dateToString: {
                    date: '$dueDate',
                    format: '%Y-%m-%d',
                    timezone: 'Asia/Kolkata',
                  },
                },
              },
            },
            {
              $group: {
                _id: null,
                completedCount: { $sum: 1 },
                onTimeCount: {
                  $sum: { $cond: [{ $lte: ['$completedIstKey', '$dueIstKey'] }, 1, 0] },
                },
                totalTurnaroundDays: { $sum: '$turnaroundDays' },
              },
            },
          ],
          employeeCompleted: [
            {
              $match: {
                status: 'COMPLETED',
                completedAt: { $gte: since },
                currentOwnerId: { $ne: null },
              },
            },
            {
              $project: {
                currentOwnerId: 1,
                completedIstKey: {
                  $dateToString: {
                    date: '$completedAt',
                    format: '%Y-%m-%d',
                    timezone: 'Asia/Kolkata',
                  },
                },
                dueIstKey: {
                  $dateToString: {
                    date: '$dueDate',
                    format: '%Y-%m-%d',
                    timezone: 'Asia/Kolkata',
                  },
                },
              },
            },
            {
              $group: {
                _id: '$currentOwnerId',
                completed: { $sum: 1 },
                onTime: {
                  $sum: { $cond: [{ $lte: ['$completedIstKey', '$dueIstKey'] }, 1, 0] },
                },
              },
            },
          ],
          pendingSummary: [
            { $match: { status: { $ne: 'COMPLETED' } } },
            {
              $group: {
                _id: null,
                pendingCount: { $sum: 1 },
                overdueCount: {
                  $sum: { $cond: [{ $lt: ['$dueDate', istTodayStart] }, 1, 0] },
                },
                inProgressCount: {
                  $sum: { $cond: [{ $eq: ['$status', 'IN_PROGRESS'] }, 1, 0] },
                },
                awaitingClientCount: {
                  $sum: { $cond: [{ $eq: ['$status', 'AWAITING_CLIENT'] }, 1, 0] },
                },
                unassignedCount: {
                  $sum: { $cond: [{ $in: ['$status', ['AVAILABLE', 'RELEASED']] }, 1, 0] },
                },
              },
            },
          ],
          employeeActive: [
            { $match: { status: { $ne: 'COMPLETED' }, currentOwnerId: { $ne: null } } },
            { $group: { _id: '$currentOwnerId', active: { $sum: 1 } } },
          ],
          employeeWorked: [
            {
              $match: {
                $or: [
                  { status: { $ne: 'COMPLETED' } },
                  { createdAt: { $gte: since } },
                  { completedAt: { $gte: since } },
                ],
              },
            },
            { $unwind: '$contributorIds' },
            { $group: { _id: '$contributorIds', worked: { $sum: 1 } } },
          ],
          serviceWorkload: [
            {
              $match: {
                $or: [
                  { status: { $ne: 'COMPLETED' } },
                  { completedAt: { $gte: since } },
                  { createdAt: { $gte: since } },
                ],
              },
            },
            {
              $group: {
                _id: '$serviceCategoryId',
                total: { $sum: 1 },
                turnaroundSum: {
                  $sum: {
                    $cond: [
                      { $ne: ['$completedAt', null] },
                      {
                        $max: [
                          0.1,
                          { $divide: [{ $subtract: ['$completedAt', '$createdAt'] }, 86400_000] },
                        ],
                      },
                      0,
                    ],
                  },
                },
                completedWithTime: {
                  $sum: { $cond: [{ $ne: ['$completedAt', null] }, 1, 0] },
                },
              },
            },
          ],
          weeklyCreated: [
            { $match: { createdAt: { $gte: weekWindows[0].start, $lt: weekWindows[7].end } } },
            { $project: { createdAt: 1 } },
          ],
          weeklyCompleted: [
            { $match: { completedAt: { $gte: weekWindows[0].start, $lt: weekWindows[7].end } } },
            { $project: { completedAt: 1 } },
          ],
        },
      },
    ]),
    TaskActivity.aggregate([
      { $match: { actionType: 'RELEASED', createdAt: { $gte: since }, actorId: { $ne: null } } },
      {
        $lookup: {
          from: 'tasks',
          localField: 'taskId',
          foreignField: '_id',
          as: 'task',
        },
      },
      { $unwind: '$task' },
      {
        $match: {
          'task.status': { $ne: 'ARCHIVED' },
          ...(serviceObjectId ? { 'task.serviceCategoryId': serviceObjectId } : {}),
        },
      },
      { $group: { _id: '$actorId', count: { $sum: 1 } } },
    ]),
  ]);

  const services = allServices.filter((s) => s.isActive !== false);
  const billingAnalytics = await getBillingAnalytics({
    since,
    now,
    serviceId: serviceFilter,
    preloadedServices: allServices,
  });

  const facet = taskAggArr[0] || {};
  const completedStats = facet.completedSummary?.[0] || {
    completedCount: 0,
    onTimeCount: 0,
    totalTurnaroundDays: 0,
  };
  const pendingStats = facet.pendingSummary?.[0] || {
    pendingCount: 0,
    overdueCount: 0,
    inProgressCount: 0,
    awaitingClientCount: 0,
    unassignedCount: 0,
  };

  const completedCount: number = completedStats.completedCount ?? 0;
  const onTimeCount: number = completedStats.onTimeCount ?? 0;
  const onTimeRate =
    completedCount > 0 ? Math.round((onTimeCount / completedCount) * 1000) / 10 : 0;
  const avgTurnaroundDays =
    completedCount > 0
      ? Math.round((completedStats.totalTurnaroundDays / completedCount) * 10) / 10
      : 0;

  const weeklyCreatedRows: Array<{ createdAt: Date }> = facet.weeklyCreated || [];
  const weeklyCompletedRows: Array<{ completedAt: Date }> = facet.weeklyCompleted || [];
  const weeklyTrend = weekWindows.map((w) => ({
    label: w.label,
    created: weeklyCreatedRows.filter((t) => t.createdAt >= w.start && t.createdAt < w.end).length,
    completed: weeklyCompletedRows.filter(
      (t) => t.completedAt >= w.start && t.completedAt < w.end
    ).length,
  }));

  const serviceNameMap = new Map(services.map((s) => [String(s._id), s.name]));
  const serviceRows: Array<{
    _id: unknown;
    total: number;
    turnaroundSum: number;
    completedWithTime: number;
  }> = facet.serviceWorkload || [];
  const totalWorkloadTasks = Math.max(
    1,
    serviceRows.reduce((s, r) => s + r.total, 0)
  );
  const serviceWorkload = serviceRows
    .map((r) => ({
      name: serviceNameMap.get(String(r._id)) || 'General',
      total: r.total,
      sharePct: Math.round((r.total / totalWorkloadTasks) * 100),
      avgTurnaroundDays:
        r.completedWithTime > 0
          ? Math.round((r.turnaroundSum / r.completedWithTime) * 10) / 10
          : 0,
    }))
    .sort((a, b) => b.total - a.total);

  const handoverMap = new Map(handoverAgg.map((h) => [String(h._id), h.count as number]));
  const workedMap = new Map<string, number>(
    (facet.employeeWorked || []).map((r: { _id: unknown; worked: number }) => [
      String(r._id),
      r.worked,
    ])
  );
  const empCompletedMap = new Map<string, { completed: number; onTime: number }>(
    (facet.employeeCompleted || []).map(
      (r: { _id: unknown; completed: number; onTime: number }) => [
        String(r._id),
        { completed: r.completed, onTime: r.onTime },
      ]
    )
  );
  const empActiveMap = new Map<string, number>(
    (facet.employeeActive || []).map((r: { _id: unknown; active: number }) => [
      String(r._id),
      r.active,
    ])
  );

  const employeeContributions = users.map((u) => {
    const uid = String(u._id);
    const comp = empCompletedMap.get(uid) || { completed: 0, onTime: 0 };
    return {
      id: uid,
      name: u.name,
      role: u.role,
      workedOn: workedMap.get(uid) ?? 0,
      completed: comp.completed,
      handovers: handoverMap.get(uid) ?? 0,
      active: empActiveMap.get(uid) ?? 0,
      onTimeRate: comp.completed > 0 ? Math.round((comp.onTime / comp.completed) * 100) : 0,
    };
  });

  const pendingCount: number = pendingStats.pendingCount ?? 0;
  const overdueCount: number = pendingStats.overdueCount ?? 0;

  return (
    <AppShell user={user} {...counts}>
      <AdminReportsView
        data={{
          period,
          serviceId: serviceFilter,
          services: services.map((s) => ({ id: String(s._id), name: s.name })),
          kpis: {
            completedCount,
            onTimeRate,
            onTimeCount,
            avgTurnaroundDays,
            pendingCount,
            overdueCount,
          },
          weeklyTrend,
          pendingBreakdown: [
            {
              label: 'In Progress',
              count: pendingStats.inProgressCount ?? 0,
              tone: 'text-info',
              dotTone: 'bg-info',
              href: '/admin/tasks?scope=in-progress',
            },
            {
              label: 'Awaiting Client',
              count: pendingStats.awaitingClientCount ?? 0,
              tone: 'text-warning',
              dotTone: 'bg-warning',
              href: '/admin/tasks?scope=awaiting-client',
            },
            {
              label: 'Unassigned / Released',
              count: pendingStats.unassignedCount ?? 0,
              tone: 'text-on-surface',
              dotTone: 'bg-outline',
              href: '/admin/tasks?scope=available',
            },
            {
              label: 'Overdue',
              count: overdueCount,
              tone: overdueCount > 0 ? 'text-error' : 'text-on-surface-variant',
              dotTone: 'bg-error',
              href: '/admin/tasks?scope=overdue',
            },
          ],
          serviceWorkload,
          employeeContributions,
          billing: billingAnalytics,
        }}
      />
    </AppShell>
  );
}
