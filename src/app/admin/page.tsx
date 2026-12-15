import { AppLink as Link } from '@/components/ui/AppLink';
import { Plus } from 'lucide-react';
import { Types } from 'mongoose';
import { requirePageAuth } from '@/lib/auth/session';
import { getShellCounts } from '@/lib/services/shell-counts';
import { connectDB } from '@/lib/db';
import {
  Client,
  CLIENT_TYPE_LABELS,
  MONTH_OPTIONS,
  ServiceCategory,
  Task,
  TaskActivity,
  TaskStatus,
  User,
} from '@/models';
import { AppShell } from '@/components/layout/AppShell';
import { PageHeader } from '@/components/ui/PageHeader';
import { StatusBadge } from '@/components/ui/Badge';
import { LeadFollowUpsCard } from '@/components/clients/LeadFollowUpsCard';
import { getDashboardOpenLeadTodos } from '@/lib/services/lead-followup-service';
import { DUE_URGENCY_BADGE_CLASSES, getDueUrgency } from '@/lib/tasks/task-workspace-helpers';
import { extractClientContacts } from '@/lib/clients/contact-helpers';
import { cn, formatDate, formatRelativeTime, formatUtcDate } from '@/lib/utils';

function getIstStartOfToday(nowMs: number): Date {
  const istKey = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Kolkata',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(new Date(nowMs));
  return new Date(`${istKey}T00:00:00.000+05:30`);
}

export default async function AdminDashboardPage({
  searchParams,
}: {
  searchParams: Promise<{ range?: string }>;
}) {
  const { user } = await requirePageAuth({ role: 'ADMIN' });
  const sp = await searchParams;
  const range = sp.range === '7d' || sp.range === 'quarter' ? sp.range : '30d';
  const days = range === '7d' ? 7 : range === 'quarter' ? 90 : 30;
  const now = Date.now();
  const since = new Date(now - days * 86400_000);
  const istTodayStart = getIstStartOfToday(now);

  await connectDB();

  const currentIstMonth = Number(
    new Intl.DateTimeFormat('en-US', { timeZone: 'Asia/Kolkata', month: 'numeric' }).format(
      new Date(now)
    )
  );
  const currentMonthLabel =
    MONTH_OPTIONS.find((m) => Number(m.value) === currentIstMonth)?.label || 'This Month';

  const [
    counts,
    taskFacetArr,
    myActiveCount,
    myActiveTasks,
    attentionTasks,
    employees,
    recentActivities,
    monthAnniversaries,
    leadFollowUps,
    openLeadTodos,
  ] = await Promise.all([
    getShellCounts(user),
    Task.aggregate([
      { $match: { status: { $ne: 'ARCHIVED' } } },
      {
        $facet: {
          activeSummary: [
            { $match: { status: { $ne: 'COMPLETED' } } },
            {
              $group: {
                _id: null,
                activeCount: { $sum: 1 },
                unassignedCount: {
                  $sum: {
                    $cond: [
                      {
                        $or: [
                          { $eq: ['$currentOwnerId', null] },
                          { $in: ['$status', ['AVAILABLE', 'RELEASED']] },
                        ],
                      },
                      1,
                      0,
                    ],
                  },
                },
                inProgressCount: {
                  $sum: { $cond: [{ $eq: ['$status', 'IN_PROGRESS'] }, 1, 0] },
                },
                awaitingCount: {
                  $sum: { $cond: [{ $eq: ['$status', 'AWAITING_CLIENT'] }, 1, 0] },
                },
                overdueCount: {
                  $sum: { $cond: [{ $lt: ['$dueDate', istTodayStart] }, 1, 0] },
                },
              },
            },
          ],
          completedInRange: [
            { $match: { status: 'COMPLETED', completedAt: { $gte: since } } },
            { $count: 'count' },
          ],
          ownerActive: [
            { $match: { status: { $ne: 'COMPLETED' }, currentOwnerId: { $ne: null } } },
            {
              $group: {
                _id: '$currentOwnerId',
                active: { $sum: 1 },
                overdue: {
                  $sum: { $cond: [{ $lt: ['$dueDate', istTodayStart] }, 1, 0] },
                },
              },
            },
          ],
          workedCounts: [
            { $unwind: '$contributorIds' },
            { $group: { _id: '$contributorIds', worked: { $sum: 1 } } },
          ],
          completedCounts: [
            { $match: { status: 'COMPLETED', currentOwnerId: { $ne: null } } },
            { $group: { _id: '$currentOwnerId', completed: { $sum: 1 } } },
          ],
        },
      },
    ]),
    Task.countDocuments({
      currentOwnerId: new Types.ObjectId(user.id),
      status: { $nin: ['COMPLETED', 'ARCHIVED'] },
    }),
    Task.aggregate<{
      _id: Types.ObjectId;
      code: string;
      status: TaskStatus;
      dueDate: Date;
      clientName?: string;
      serviceName?: string;
    }>([
      {
        $match: {
          currentOwnerId: new Types.ObjectId(user.id),
          status: { $nin: ['COMPLETED', 'ARCHIVED'] },
        },
      },
      { $sort: { dueDate: 1 } },
      { $limit: 4 },
      {
        $lookup: {
          from: Client.collection.collectionName,
          localField: 'clientId',
          foreignField: '_id',
          pipeline: [{ $project: { name: 1 } }],
          as: 'clientDoc',
        },
      },
      {
        $lookup: {
          from: ServiceCategory.collection.collectionName,
          localField: 'serviceCategoryId',
          foreignField: '_id',
          pipeline: [{ $project: { name: 1 } }],
          as: 'serviceDoc',
        },
      },
      {
        $project: {
          _id: 1,
          code: 1,
          status: 1,
          dueDate: 1,
          clientName: { $arrayElemAt: ['$clientDoc.name', 0] },
          serviceName: { $arrayElemAt: ['$serviceDoc.name', 0] },
        },
      },
    ]),
    Task.aggregate<{
      _id: Types.ObjectId;
      code: string;
      status: TaskStatus;
      dueDate: Date;
      clientName?: string;
      serviceName?: string;
      ownerName?: string;
    }>([
      {
        $match: {
          status: { $nin: ['COMPLETED', 'ARCHIVED'] },
          $or: [
            { dueDate: { $lt: istTodayStart } },
            { status: { $in: ['RELEASED', 'AVAILABLE', 'AWAITING_CLIENT'] } },
          ],
        },
      },
      { $sort: { dueDate: 1 } },
      { $limit: 6 },
      {
        $lookup: {
          from: Client.collection.collectionName,
          localField: 'clientId',
          foreignField: '_id',
          pipeline: [{ $project: { name: 1 } }],
          as: 'clientDoc',
        },
      },
      {
        $lookup: {
          from: ServiceCategory.collection.collectionName,
          localField: 'serviceCategoryId',
          foreignField: '_id',
          pipeline: [{ $project: { name: 1 } }],
          as: 'serviceDoc',
        },
      },
      {
        $lookup: {
          from: User.collection.collectionName,
          localField: 'currentOwnerId',
          foreignField: '_id',
          pipeline: [{ $project: { name: 1 } }],
          as: 'ownerDoc',
        },
      },
      {
        $project: {
          _id: 1,
          code: 1,
          status: 1,
          dueDate: 1,
          clientName: { $arrayElemAt: ['$clientDoc.name', 0] },
          serviceName: { $arrayElemAt: ['$serviceDoc.name', 0] },
          ownerName: { $arrayElemAt: ['$ownerDoc.name', 0] },
        },
      },
    ]),
    User.find({ status: 'ACTIVE' })
      .select('_id name role lastActivityAt')
      .sort({ name: 1 })
      .lean(),
    TaskActivity.aggregate<{
      _id: Types.ObjectId;
      actorName: string;
      createdAt: Date;
      note: string;
      taskId: Types.ObjectId;
      taskCode?: string;
    }>([
      { $sort: { createdAt: -1 } },
      { $limit: 8 },
      {
        $lookup: {
          from: Task.collection.collectionName,
          localField: 'taskId',
          foreignField: '_id',
          pipeline: [{ $project: { code: 1 } }],
          as: 'taskDoc',
        },
      },
      {
        $project: {
          _id: 1,
          actorName: 1,
          createdAt: 1,
          note: 1,
          taskId: 1,
          taskCode: { $arrayElemAt: ['$taskDoc.code', 0] },
        },
      },
    ]),
    Client.find({
      organizationRegDate: { $ne: null },
      $expr: {
        $eq: [{ $month: { date: '$organizationRegDate', timezone: 'UTC' } }, currentIstMonth],
      },
    })
      .sort({ name: 1 })
      .limit(6)
      .select('name clientType city organizationRegDate')
      .lean(),
    Client.find({
      clientType: 'LEAD',
      status: 'ACTIVE',
      leadStage: { $ne: 'COLD' },
      leadFollowUpDate: { $ne: null },
    })
      .sort({ leadFollowUpDate: 1 })
      .limit(10)
      .select('name contactPerson phone contacts city leadFollowUpDate leadStage leadOwnerId')
      .lean(),
    getDashboardOpenLeadTodos(12),
  ]);

  const facet = taskFacetArr[0] || {};
  const summary = facet.activeSummary?.[0] || {
    activeCount: 0,
    unassignedCount: 0,
    inProgressCount: 0,
    awaitingCount: 0,
    overdueCount: 0,
  };
  const activeCount: number = summary.activeCount ?? 0;
  const unassignedCount: number = summary.unassignedCount ?? 0;
  const inProgressCount: number = summary.inProgressCount ?? 0;
  const awaitingCount: number = summary.awaitingCount ?? 0;
  const overdueCount: number = summary.overdueCount ?? 0;
  const completedInRange: number = facet.completedInRange?.[0]?.count ?? 0;

  const ownerActiveMap = new Map<string, { active: number; overdue: number }>(
    (facet.ownerActive || []).map((r: { _id: unknown; active: number; overdue: number }) => [
      String(r._id),
      { active: r.active, overdue: r.overdue },
    ])
  );
  const workedMap = new Map<string, number>(
    (facet.workedCounts || []).map((r: { _id: unknown; worked: number }) => [
      String(r._id),
      r.worked,
    ])
  );
  const completedMap = new Map<string, number>(
    (facet.completedCounts || []).map((r: { _id: unknown; completed: number }) => [
      String(r._id),
      r.completed,
    ])
  );

  const employeeStats = employees.map((emp) => {
    const idStr = String(emp._id);
    const ownerStats = ownerActiveMap.get(idStr) || { active: 0, overdue: 0 };
    return {
      id: idStr,
      name: emp.name,
      role: emp.role,
      active: ownerStats.active,
      worked: workedMap.get(idStr) ?? 0,
      completed: completedMap.get(idStr) ?? 0,
      overdue: ownerStats.overdue,
      lastActivityAt: emp.lastActivityAt,
    };
  });

  const totalOverview = Math.max(1, activeCount + completedInRange);
  const overviewBars = [
    { label: 'Completed', count: completedInRange, color: 'bg-success' },
    { label: 'In Progress', count: inProgressCount, color: 'bg-info' },
    { label: 'Awaiting Client', count: awaitingCount, color: 'bg-warning' },
    { label: 'Unassigned / Released', count: unassignedCount, color: 'bg-outline' },
  ];

  const kpis = [
    { label: 'Active Tasks', value: activeCount, href: '/admin/tasks', tone: 'text-on-surface' },
    {
      label: 'Unassigned Tasks',
      value: unassignedCount,
      href: '/admin/tasks?scope=available',
      tone: 'text-warning',
    },
    {
      label: 'In Progress',
      value: inProgressCount,
      href: '/admin/tasks?scope=in-progress',
      tone: 'text-info',
    },
    {
      label: 'Awaiting Client',
      value: awaitingCount,
      href: '/admin/tasks?scope=awaiting-client',
      tone: 'text-on-surface',
    },
    { label: 'Completed Tasks', value: completedInRange, href: '/admin/reports', tone: 'text-success' },
    {
      label: 'Overdue Tasks',
      value: overdueCount,
      href: '/admin/tasks?scope=overdue',
      tone: overdueCount > 0 ? 'text-error' : 'text-on-surface-variant',
    },
  ];

  return (
    <AppShell user={user} {...counts}>
      <PageHeader
        title="Dashboard"
        subtitle="Overview of tasks and team workload."
        actions={
          <>
            <div className="flex items-center rounded border border-outline-variant bg-surface p-0.5 font-label text-label-md">
              {[
                { k: '7d', label: '7d' },
                { k: '30d', label: '30d' },
                { k: 'quarter', label: 'Quarter' },
              ].map((opt) => (
                <Link
                  key={opt.k}
                  href={`/admin?range=${opt.k}`}
                  className={cn(
                    'px-gutter-sm py-1 rounded',
                    range === opt.k
                      ? 'bg-primary-container text-on-primary-container'
                      : 'text-on-surface-variant hover:text-on-surface'
                  )}
                >
                  {opt.label}
                </Link>
              ))}
            </div>

            <Link
              href="/tasks/new"
              className="inline-flex items-center gap-gutter-xs px-gutter-md py-1.5 rounded bg-primary text-on-primary font-label text-label-lg hover:opacity-90"
            >
              <Plus className="w-4 h-4" />
              <span>Create Task</span>
            </Link>
          </>
        }
      />

      <main className="flex-1 p-gutter-lg lg:p-gutter-xl space-y-gutter-xl overflow-y-auto">
        {/* 6 Clickable KPI Cards */}
        <section className="grid grid-cols-2 md:grid-cols-3 xl:grid-cols-6 gap-gutter-md">
          {kpis.map((k) => (
            <Link
              key={k.label}
              href={k.href}
              className="rounded-lg border border-outline-variant bg-surface p-gutter-md hover:border-primary transition-colors"
            >
              <span className="font-label text-label-md text-on-surface-variant">{k.label}</span>
              <p className={cn('mt-gutter-sm font-headline text-headline-lg tabular-nums', k.tone)}>
                {k.value}
              </p>
            </Link>
          ))}
        </section>

        <div className="grid grid-cols-1 xl:grid-cols-3 gap-gutter-xl items-start">
          {/* Left 2 Columns */}
          <div className="xl:col-span-2 space-y-gutter-xl">
            {/* My Active Tasks */}
            <section className="rounded-lg border border-outline-variant bg-surface overflow-hidden">
              <div className="px-gutter-lg py-gutter-md border-b border-outline-variant flex items-center justify-between">
                <h2 className="font-headline text-headline-sm text-on-surface">
                  My Active Tasks ({myActiveCount})
                </h2>
                <Link
                  href="/admin/tasks?scope=mine"
                  className="font-label text-label-md text-primary hover:underline"
                >
                  Open My Tasks
                </Link>
              </div>
              {myActiveTasks.length === 0 ? (
                <div className="p-gutter-lg font-body text-body-md text-on-surface-variant">
                  You have no tasks currently assigned to you.
                </div>
              ) : (
                <div className="divide-y divide-outline-variant">
                  {myActiveTasks.slice(0, 4).map((t) => {
                    const urgency = getDueUrgency(t.dueDate.toISOString(), t.status, now);
                    return (
                      <Link
                        key={String(t._id)}
                        href={`/tasks/${t._id}`}
                        prefetch={false}
                        className="px-gutter-lg py-gutter-md flex items-center justify-between gap-gutter-md hover:bg-surface-container-low"
                      >
                        <div className="min-w-0">
                          <div className="flex items-center gap-gutter-sm">
                            <span className="font-mono text-mono-sm text-outline shrink-0">
                              {t.code}
                            </span>
                            <span className="font-label text-label-lg text-on-surface truncate">
                              {t.serviceName || 'Deliverable'}
                            </span>
                          </div>
                          <p className="font-body text-body-sm text-on-surface-variant truncate">
                            {t.clientName}
                          </p>
                        </div>
                        <div className="flex items-center gap-gutter-sm shrink-0">
                          <StatusBadge status={t.status} />
                          <div className="flex flex-col items-end gap-0.5 tabular-nums">
                            <span className="font-body text-body-sm text-on-surface">
                              {formatDate(t.dueDate)}
                            </span>
                            <span
                              className={cn(
                                'px-1.5 py-0.5 rounded font-label text-label-sm leading-none',
                                DUE_URGENCY_BADGE_CLASSES[urgency.tone]
                              )}
                            >
                              {urgency.label}
                            </span>
                          </div>
                        </div>
                      </Link>
                    );
                  })}
                </div>
              )}
            </section>

            {/* Tasks Requiring Attention */}
            <section className="rounded-lg border border-outline-variant bg-surface overflow-hidden">
              <div className="px-gutter-lg py-gutter-md border-b border-outline-variant flex items-center justify-between">
                <h2 className="font-headline text-headline-sm text-on-surface">
                  Tasks Requiring Attention
                </h2>
                <Link
                  href="/admin/tasks"
                  className="font-label text-label-md text-primary hover:underline"
                >
                  View all tasks
                </Link>
              </div>
              {attentionTasks.length === 0 ? (
                <div className="p-gutter-lg font-body text-body-md text-on-surface-variant">
                  All active deliverables are on track.
                </div>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full border-collapse text-left">
                    <thead className="bg-surface-container-low border-b border-outline-variant">
                      <tr>
                        <th className="px-gutter-md py-gutter-sm font-label text-label-md text-on-surface-variant">
                          Service &amp; Client
                        </th>
                        <th className="px-gutter-md py-gutter-sm font-label text-label-md text-on-surface-variant">
                          Owner
                        </th>
                        <th className="px-gutter-md py-gutter-sm font-label text-label-md text-on-surface-variant">
                          Status
                        </th>
                        <th className="px-gutter-md py-gutter-sm font-label text-label-md text-on-surface-variant">
                          Due Date
                        </th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-outline-variant">
                      {attentionTasks.map((t) => {
                        const urgency = getDueUrgency(t.dueDate.toISOString(), t.status, now);
                        return (
                          <tr key={String(t._id)} className="hover:bg-surface-container-low">
                            <td className="px-gutter-md py-gutter-sm">
                              <Link href={`/tasks/${t._id}`} prefetch={false} className="block space-y-0.5">
                                <div className="flex items-center gap-1.5 min-w-0">
                                  <span className="font-mono text-mono-sm text-outline shrink-0">
                                    {t.code}
                                  </span>
                                  <span className="font-label text-label-lg text-on-surface truncate">
                                    {t.serviceName || 'Deliverable'}
                                  </span>
                                </div>
                                <span className="font-body text-body-sm text-on-surface-variant block truncate">
                                  {t.clientName}
                                </span>
                              </Link>
                            </td>
                            <td className="px-gutter-md py-gutter-sm font-body text-body-md text-on-surface">
                              {t.ownerName || (
                                <span
                                  className={cn(
                                    'font-label text-label-sm',
                                    t.status === 'AVAILABLE' ? 'text-success' : 'text-warning'
                                  )}
                                >
                                  Open Pool
                                </span>
                              )}
                            </td>
                            <td className="px-gutter-md py-gutter-sm">
                              <StatusBadge status={t.status} />
                            </td>
                            <td className="px-gutter-md py-gutter-sm tabular-nums">
                              <div className="flex flex-col items-start gap-0.5">
                                <span className="font-body text-body-sm text-on-surface">
                                  {formatDate(t.dueDate)}
                                </span>
                                <span
                                  className={cn(
                                    'px-1.5 py-0.5 rounded font-label text-label-sm leading-none',
                                    DUE_URGENCY_BADGE_CLASSES[urgency.tone]
                                  )}
                                >
                                  {urgency.label}
                                </span>
                              </div>
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              )}
            </section>

            {/* Employee Workload */}
            <section className="rounded-lg border border-outline-variant bg-surface overflow-hidden">
              <div className="px-gutter-lg py-gutter-md border-b border-outline-variant flex items-center justify-between">
                <h2 className="font-headline text-headline-sm text-on-surface">
                  Employee Workload
                </h2>
                <Link
                  href="/admin/employees"
                  className="font-label text-label-md text-primary hover:underline"
                >
                  All employees
                </Link>
              </div>
              <div className="overflow-x-auto">
                <table className="w-full border-collapse text-left">
                  <thead className="bg-surface-container-low border-b border-outline-variant">
                    <tr>
                      <th className="px-gutter-md py-gutter-sm font-label text-label-md text-on-surface-variant">
                        Employee
                      </th>
                      <th className="px-gutter-md py-gutter-sm font-label text-label-md text-on-surface-variant text-right">
                        Active
                      </th>
                      <th className="px-gutter-md py-gutter-sm font-label text-label-md text-on-surface-variant text-right">
                        Worked On
                      </th>
                      <th className="px-gutter-md py-gutter-sm font-label text-label-md text-on-surface-variant text-right">
                        Completed
                      </th>
                      <th className="px-gutter-md py-gutter-sm font-label text-label-md text-on-surface-variant text-right">
                        Overdue
                      </th>
                      <th className="px-gutter-md py-gutter-sm font-label text-label-md text-on-surface-variant text-right">
                        Last Activity
                      </th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-outline-variant">
                    {employeeStats.map((emp) => (
                      <tr key={emp.id} className="hover:bg-surface-container-low">
                        <td className="px-gutter-md py-gutter-sm">
                          <Link
                            href={`/admin/employees/${emp.id}`}
                            className="font-label text-label-lg text-on-surface hover:text-primary"
                          >
                            {emp.name}
                          </Link>
                        </td>
                        <td className="px-gutter-md py-gutter-sm text-right tabular-nums font-label text-label-md text-info">
                          {emp.active}
                        </td>
                        <td className="px-gutter-md py-gutter-sm text-right tabular-nums font-body text-body-md">
                          {emp.worked}
                        </td>
                        <td className="px-gutter-md py-gutter-sm text-right tabular-nums font-body text-body-md text-success">
                          {emp.completed}
                        </td>
                        <td className="px-gutter-md py-gutter-sm text-right tabular-nums font-label text-label-md text-error">
                          {emp.overdue}
                        </td>
                        <td className="px-gutter-md py-gutter-sm text-right tabular-nums font-body text-body-sm text-outline">
                          {formatRelativeTime(emp.lastActivityAt)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </section>
          </div>

          {/* Right Column: Overview & Recent Activity */}
          <div className="space-y-gutter-xl">
            <section className="rounded-lg border border-outline-variant bg-surface p-gutter-lg space-y-gutter-md">
              <div className="flex items-center justify-between">
                <h2 className="font-headline text-headline-sm text-on-surface">Task Overview</h2>
                <span className="font-label text-label-sm text-outline tabular-nums">
                  {activeCount + completedInRange} total
                </span>
              </div>
              <div className="space-y-gutter-sm">
                {overviewBars.map((b) => {
                  const pct = Math.round((b.count / totalOverview) * 100);
                  return (
                    <div key={b.label} className="space-y-1">
                      <div className="flex items-center justify-between font-body text-body-sm">
                        <span className="text-on-surface-variant">{b.label}</span>
                        <span className="font-label text-on-surface tabular-nums">
                          {b.count} ({pct}%)
                        </span>
                      </div>
                      <div className="h-2 rounded-full bg-surface-container overflow-hidden">
                        <div className={cn('h-full rounded-full', b.color)} style={{ width: `${pct}%` }} />
                      </div>
                    </div>
                  );
                })}
              </div>
              {overdueCount > 0 && (
                <div className="pt-gutter-sm border-t border-outline-variant flex items-center justify-between font-body text-body-sm">
                  <Link href="/admin/tasks?scope=overdue" className="text-error hover:underline font-label">
                    Overdue across active statuses
                  </Link>
                  <span className="font-label text-error tabular-nums">{overdueCount}</span>
                </div>
              )}
            </section>

            <LeadFollowUpsCard
              basePath="/admin/clients"
              currentUserId={user.id}
              initialTodos={openLeadTodos}
              initialLeads={leadFollowUps.map((l) => {
                const ownerId = l.leadOwnerId ? String(l.leadOwnerId) : null;
                const ownerDoc = ownerId
                  ? employees.find((e) => String(e._id) === ownerId)
                  : null;
                return {
                  id: String(l._id),
                  name: l.name || '',
                  contactPerson: l.contactPerson || '',
                  phone: l.phone || '',
                  contacts: extractClientContacts(l),
                  city: l.city || '',
                  leadFollowUpDate: l.leadFollowUpDate
                    ? new Date(l.leadFollowUpDate).toISOString()
                    : null,
                  leadStage: l.leadStage || 'NEW',
                  leadOwnerId: ownerId,
                  leadOwnerName: ownerDoc?.name || null,
                };
              })}
            />

            <section className="rounded-lg border border-outline-variant bg-surface p-gutter-lg space-y-gutter-md">
              <div className="flex items-center justify-between gap-2">
                <h2 className="font-headline text-headline-sm text-on-surface">
                  Registered in {currentMonthLabel}
                </h2>
                <Link
                  href={`/admin/clients?regMonth=${currentIstMonth}`}
                  className="font-label text-label-md text-primary hover:underline"
                >
                  View all
                </Link>
              </div>
              {monthAnniversaries.length === 0 ? (
                <p className="font-body text-body-sm text-on-surface-variant">
                  No NGOs with a {currentMonthLabel} registration date yet.
                </p>
              ) : (
                <ul className="divide-y divide-outline-variant">
                  {monthAnniversaries.map((c) => (
                    <li key={String(c._id)} className="py-2 first:pt-0 last:pb-0">
                      <Link
                        href={`/admin/clients/${c._id}`}
                        prefetch={false}
                        className="flex items-center justify-between gap-2 group"
                      >
                        <div className="min-w-0">
                          <div className="flex items-center gap-1.5">
                            <span className="font-label text-label-md text-on-surface group-hover:text-primary truncate">
                              {c.name || 'Unnamed Lead'}
                            </span>
                            <span
                              className={cn(
                                'px-1.5 py-0.5 rounded font-label text-label-sm border shrink-0',
                                c.clientType === 'LEAD'
                                  ? 'bg-warning-container text-on-warning-container border-warning/30'
                                  : 'bg-primary-container text-on-primary-container border-primary/20'
                              )}
                            >
                              {CLIENT_TYPE_LABELS[c.clientType || 'CLIENT']}
                            </span>
                          </div>
                          {c.city && (
                            <p className="font-body text-body-sm text-outline truncate">{c.city}</p>
                          )}
                        </div>
                        <span className="font-body text-body-sm text-on-surface-variant tabular-nums shrink-0">
                          {formatUtcDate(c.organizationRegDate)}
                        </span>
                      </Link>
                    </li>
                  ))}
                </ul>
              )}
            </section>

            <section className="rounded-lg border border-outline-variant bg-surface p-gutter-lg space-y-gutter-md">
              <h2 className="font-headline text-headline-sm text-on-surface">Recent Activity</h2>
              {recentActivities.length === 0 ? (
                <p className="font-body text-body-sm text-on-surface-variant">
                  No activity recorded yet.
                </p>
              ) : (
                <ol className="space-y-gutter-md border-l border-outline-variant ml-2 pl-gutter-md">
                  {recentActivities.map((a) => (
                      <li key={String(a._id)} className="text-body-sm">
                        <div className="flex items-center justify-between gap-2">
                          <span className="font-label text-label-md text-on-surface">
                            {a.actorName}
                          </span>
                          <span className="text-outline tabular-nums">
                            {formatRelativeTime(a.createdAt)}
                          </span>
                        </div>
                        {a.taskCode && (
                          <Link
                            href={`/tasks/${a.taskId}`}
                            prefetch={false}
                            className="font-mono text-mono-sm text-primary hover:underline"
                          >
                            {a.taskCode}
                          </Link>
                        )}
                        <p className="text-on-surface-variant mt-0.5">{a.note}</p>
                      </li>
                  ))}
                </ol>
              )}
            </section>
          </div>
        </div>
      </main>
    </AppShell>
  );
}
