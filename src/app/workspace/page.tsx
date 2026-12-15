import { Types } from 'mongoose';
import { AppLink as Link } from '@/components/ui/AppLink';
import { ArrowRight, ListChecks, Plus } from 'lucide-react';
import { requirePageAuth } from '@/lib/auth/session';
import { getShellCounts } from '@/lib/services/shell-counts';
import { connectDB } from '@/lib/db';
import {
  Client,
  ServiceCategory,
  Task,
  TaskActivity,
  TaskPriority,
  TaskStatus,
} from '@/models';
import { AppShell } from '@/components/layout/AppShell';
import { PageHeader } from '@/components/ui/PageHeader';
import { PriorityIndicator, StatusBadge } from '@/components/ui/Badge';
import { EmployeePoolCards } from '@/components/tasks/EmployeePoolCards';
import { LeadFollowUpsCard } from '@/components/clients/LeadFollowUpsCard';
import { getDashboardOpenLeadTodos } from '@/lib/services/lead-followup-service';
import { DUE_URGENCY_BADGE_CLASSES, getDueUrgency } from '@/lib/tasks/task-workspace-helpers';
import { extractClientContacts } from '@/lib/clients/contact-helpers';
import { cn, formatDate, formatRelativeTime } from '@/lib/utils';

export default async function EmployeeWorkspacePage() {
  const { user } = await requirePageAuth();
  await connectDB();

  const userObjectId = new Types.ObjectId(user.id);
  const now = new Date();
  const todayIstKey = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Kolkata',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(now);
  const istStartOfDay = new Date(`${todayIstKey}T00:00:00.000+05:30`);
  const istEndOfDay = new Date(istStartOfDay.getTime() + 86400_000);

  const [
    counts,
    myActiveCount,
    dueTodayCount,
    myTasks,
    poolTasks,
    totalPoolCount,
    completedByMe,
    recentActivities,
    leadFollowUps,
    openLeadTodos,
  ] = await Promise.all([
    getShellCounts(user),
    Task.countDocuments({
      currentOwnerId: user.id,
      status: { $nin: ['COMPLETED', 'ARCHIVED'] },
    }),
    Task.countDocuments({
      currentOwnerId: user.id,
      status: { $nin: ['COMPLETED', 'ARCHIVED'] },
      dueDate: { $gte: istStartOfDay, $lt: istEndOfDay },
    }),
    Task.aggregate<{
      _id: unknown;
      code: string;
      status: TaskStatus;
      priority: TaskPriority;
      dueDate: Date;
      clientName?: string;
      serviceName?: string;
    }>([
      {
        $match: {
          currentOwnerId: userObjectId,
          status: { $nin: ['COMPLETED', 'ARCHIVED'] },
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
        $project: {
          _id: 1,
          code: 1,
          status: 1,
          priority: 1,
          dueDate: 1,
          clientName: { $arrayElemAt: ['$clientDoc.name', 0] },
          serviceName: { $arrayElemAt: ['$serviceDoc.name', 0] },
        },
      },
    ]),
    Task.aggregate<{
      _id: unknown;
      code: string;
      priority: TaskPriority;
      progressPercent: number;
      dueDate: Date;
      latestHandoverNote?: { authorName: string; note: string } | null;
      clientName?: string;
      serviceName?: string;
    }>([
      {
        $match: {
          currentOwnerId: null,
          status: { $in: ['AVAILABLE', 'RELEASED'] },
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
        $project: {
          _id: 1,
          code: 1,
          priority: 1,
          progressPercent: 1,
          dueDate: 1,
          latestHandoverNote: 1,
          clientName: { $arrayElemAt: ['$clientDoc.name', 0] },
          serviceName: { $arrayElemAt: ['$serviceDoc.name', 0] },
        },
      },
    ]),
    Task.countDocuments({
      currentOwnerId: null,
      status: { $in: ['AVAILABLE', 'RELEASED'] },
    }),
    Task.countDocuments({ currentOwnerId: user.id, status: 'COMPLETED' }),
    TaskActivity.aggregate<{
      _id: unknown;
      taskId: unknown;
      taskCode?: string;
      note: string;
      createdAt: Date;
    }>([
      { $match: { actorId: userObjectId } },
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
          taskId: 1,
          note: 1,
          createdAt: 1,
          taskCode: { $arrayElemAt: ['$taskDoc.code', 0] },
        },
      },
    ]),
    Client.find({
      clientType: 'LEAD',
      status: 'ACTIVE',
      leadStage: { $ne: 'COLD' },
      leadFollowUpDate: { $ne: null },
    })
      .populate('leadOwnerId', 'name')
      .sort({ leadFollowUpDate: 1 })
      .limit(10)
      .select('name contactPerson phone contacts city leadFollowUpDate leadStage leadOwnerId')
      .lean(),
    getDashboardOpenLeadTodos(12),
  ]);

  return (
    <AppShell user={user} {...counts}>
      <PageHeader
        title="My Workspace"
        subtitle="Manage your tasks and daily work."
        actions={
          <>
            <Link
              href="/workspace/tasks?scope=pool"
              className="inline-flex items-center gap-gutter-xs px-gutter-md py-1.5 rounded bg-surface text-on-surface border border-outline-variant hover:bg-surface-container-low font-label text-label-lg"
            >
              <ListChecks className="w-4 h-4 text-on-surface-variant" />
              <span>Browse Available Tasks</span>
            </Link>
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
        {/* 4 Clickable KPI Cards */}
        <section className="grid grid-cols-2 lg:grid-cols-4 gap-gutter-md">
          <Link
            href="/workspace/tasks?scope=mine"
            className="group rounded-lg border border-outline-variant bg-surface p-gutter-md hover:border-primary"
          >
            <div className="flex items-center justify-between">
              <span className="font-label text-label-md text-on-surface-variant">
                My Active Tasks
              </span>
              <ArrowRight className="w-3.5 h-3.5 text-outline group-hover:text-primary" />
            </div>
            <p className="mt-gutter-sm font-headline text-headline-lg text-on-surface tabular-nums">
              {myActiveCount}
            </p>
          </Link>

          <Link
            href="/workspace/tasks?scope=pool"
            className="group rounded-lg border border-outline-variant bg-surface p-gutter-md hover:border-primary"
          >
            <div className="flex items-center justify-between">
              <span className="font-label text-label-md text-on-surface-variant">
                Available Tasks
              </span>
              <ArrowRight className="w-3.5 h-3.5 text-outline group-hover:text-primary" />
            </div>
            <p className="mt-gutter-sm font-headline text-headline-lg text-warning tabular-nums">
              {totalPoolCount}
            </p>
          </Link>

          <Link
            href="/workspace/tasks?scope=due-today"
            className="group rounded-lg border border-outline-variant bg-surface p-gutter-md hover:border-primary"
          >
            <div className="flex items-center justify-between">
              <span className="font-label text-label-md text-on-surface-variant">Due Today</span>
              <ArrowRight className="w-3.5 h-3.5 text-outline group-hover:text-primary" />
            </div>
            <p className="mt-gutter-sm font-headline text-headline-lg text-error tabular-nums">
              {dueTodayCount}
            </p>
          </Link>

          <Link
            href="/workspace/history"
            className="group rounded-lg border border-outline-variant bg-surface p-gutter-md hover:border-primary"
          >
            <div className="flex items-center justify-between">
              <span className="font-label text-label-md text-on-surface-variant">
                Completed by Me
              </span>
              <ArrowRight className="w-3.5 h-3.5 text-outline group-hover:text-primary" />
            </div>
            <p className="mt-gutter-sm font-headline text-headline-lg text-success tabular-nums">
              {completedByMe}
            </p>
          </Link>
        </section>

        <div className="grid grid-cols-1 xl:grid-cols-3 gap-gutter-xl items-start">
          <div className="xl:col-span-2 space-y-gutter-xl">
            {/* My Tasks Table */}
            <section className="space-y-gutter-sm">
              <div className="flex items-center justify-between">
                <div>
                  <h2 className="font-headline text-headline-sm text-on-surface">My Tasks</h2>
                  <p className="font-body text-body-sm text-on-surface-variant">
                    Active deliverables currently assigned to you.
                  </p>
                </div>
                <Link
                  href="/workspace/tasks?scope=mine"
                  className="font-label text-label-md text-primary hover:underline"
                >
                  View all
                </Link>
              </div>

              <div className="border border-outline-variant rounded-md overflow-x-auto bg-surface">
                {myTasks.length === 0 ? (
                  <div className="p-gutter-lg font-body text-body-md text-on-surface-variant">
                    No active tasks assigned to you. Pick one from the Open Pool below!
                  </div>
                ) : (
                  <table className="w-full border-collapse text-left">
                    <thead className="bg-surface-container-low border-b border-outline-variant">
                      <tr>
                        <th className="px-gutter-md py-gutter-sm font-label text-label-md text-on-surface-variant">
                          Service &amp; Client
                        </th>
                        <th className="px-gutter-md py-gutter-sm font-label text-label-md text-on-surface-variant">
                          Status
                        </th>
                        <th className="px-gutter-md py-gutter-sm font-label text-label-md text-on-surface-variant hidden md:table-cell">
                          Priority
                        </th>
                        <th className="px-gutter-md py-gutter-sm font-label text-label-md text-on-surface-variant">
                          Due Date
                        </th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-outline-variant">
                      {myTasks.slice(0, 6).map((t) => {
                        const urgency = getDueUrgency(
                          t.dueDate.toISOString(),
                          t.status,
                          now.getTime()
                        );
                        return (
                          <tr key={String(t._id)} className="hover:bg-surface-container-low">
                            <td className="px-gutter-md py-gutter-sm">
                              <Link href={`/tasks/${t._id}`} className="block space-y-0.5">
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
                            <td className="px-gutter-md py-gutter-sm">
                              <StatusBadge status={t.status} />
                            </td>
                            <td className="px-gutter-md py-gutter-sm hidden md:table-cell">
                              <PriorityIndicator priority={t.priority} />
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
                )}
              </div>
            </section>

            {/* Available Tasks Pool */}
            <section className="space-y-gutter-sm">
              <div className="flex items-center justify-between">
                <div>
                  <h2 className="font-headline text-headline-sm text-on-surface">
                    Available Tasks
                  </h2>
                  <p className="font-body text-body-sm text-on-surface-variant">
                    Unassigned and handed-over tasks ready for pickup.
                  </p>
                </div>
                <Link
                  href="/workspace/tasks?scope=pool"
                  className="font-label text-label-md text-primary hover:underline"
                >
                  Open pool
                </Link>
              </div>

              <EmployeePoolCards
                items={poolTasks.map((t) => ({
                  id: String(t._id),
                  code: t.code,
                  clientName: t.clientName || 'NGO Client',
                  serviceName: t.serviceName || 'General',
                  progressPercent: t.progressPercent,
                  dueDate: t.dueDate.toISOString(),
                  handoverNote: t.latestHandoverNote
                    ? {
                        authorName: t.latestHandoverNote.authorName,
                        note: t.latestHandoverNote.note,
                      }
                    : null,
                }))}
              />
            </section>
          </div>

          {/* Right Column: Lead Follow-Ups & Recent Activity */}
          <div className="space-y-gutter-lg">
            <LeadFollowUpsCard
              basePath="/workspace/clients"
              currentUserId={user.id}
              initialTodos={openLeadTodos}
              initialLeads={leadFollowUps.map((l) => {
                const ownerObj = l.leadOwnerId as unknown as {
                  _id?: Types.ObjectId;
                  name?: string;
                } | null;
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
                  leadOwnerId: ownerObj?._id ? String(ownerObj._id) : null,
                  leadOwnerName: ownerObj?.name || null,
                };
              })}
            />

            <section className="rounded-lg border border-outline-variant bg-surface p-gutter-lg space-y-gutter-md">
              <div className="flex items-center justify-between">
                <h2 className="font-headline text-headline-sm text-on-surface">Recent Activity</h2>
                <Link
                  href="/workspace/history"
                  className="font-label text-label-md text-primary hover:underline"
                >
                  Full history
                </Link>
              </div>
              {recentActivities.length === 0 ? (
                <p className="font-body text-body-sm text-on-surface-variant">
                  Your recent updates will appear here.
                </p>
              ) : (
                <ol className="space-y-gutter-md border-l border-outline-variant ml-2 pl-gutter-md">
                  {recentActivities.map((a) => (
                      <li key={String(a._id)} className="text-body-sm">
                        <div className="flex items-center justify-between gap-2">
                          {a.taskCode ? (
                            <Link
                              href={`/tasks/${a.taskId}`}
                              className="font-mono text-mono-sm text-primary hover:underline"
                            >
                              {a.taskCode}
                            </Link>
                          ) : (
                            <span className="font-label text-label-sm text-on-surface">Update</span>
                          )}
                          <span className="text-outline tabular-nums">
                            {formatRelativeTime(a.createdAt)}
                          </span>
                        </div>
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
