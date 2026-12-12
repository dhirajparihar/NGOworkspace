import { notFound } from 'next/navigation';
import { Types } from 'mongoose';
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
  User,
  UserSession,
} from '@/models';
import { AppShell } from '@/components/layout/AppShell';
import { EmployeeDetailsView } from '@/components/employees/EmployeeDetailsView';

export default async function AdminEmployeeDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { user, sessionId } = await requirePageAuth({ role: 'ADMIN' });
  const { id } = await params;
  if (!Types.ObjectId.isValid(id)) notFound();
  await connectDB();

  const employee = await User.findById(id)
    .select('name email phone title role status mustChangePassword lastActivityAt')
    .lean();
  if (!employee) notFound();

  const [counts, tasks, activities, sessions, teammates] = await Promise.all([
    getShellCounts(user),
    Task.aggregate<{
      _id: Types.ObjectId;
      code: string;
      status: TaskStatus;
      priority: TaskPriority;
      dueDate: Date;
      completedAt?: Date | null;
      lastUpdatedAt: Date;
      latestHandoverNote?: { note?: string } | null;
      clientName?: string;
      serviceName?: string;
      currentOwnerId?: Types.ObjectId | null;
      ownerName?: string | null;
    }>([
      {
        $match: {
          $or: [{ currentOwnerId: employee._id }, { contributorIds: employee._id }],
          status: { $ne: 'ARCHIVED' },
        },
      },
      { $sort: { dueDate: 1 } },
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
          priority: 1,
          dueDate: 1,
          completedAt: 1,
          lastUpdatedAt: 1,
          latestHandoverNote: 1,
          currentOwnerId: 1,
          clientName: { $arrayElemAt: ['$clientDoc.name', 0] },
          serviceName: { $arrayElemAt: ['$serviceDoc.name', 0] },
          ownerName: { $arrayElemAt: ['$ownerDoc.name', 0] },
        },
      },
    ]),
    TaskActivity.aggregate<{
      _id: Types.ObjectId;
      taskId: Types.ObjectId;
      taskCode?: string;
      actionType: string;
      note: string;
      createdAt: Date;
    }>([
      { $match: { actorId: employee._id } },
      { $sort: { createdAt: -1 } },
      { $limit: 40 },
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
          actionType: 1,
          note: 1,
          createdAt: 1,
          taskCode: { $arrayElemAt: ['$taskDoc.code', 0] },
        },
      },
    ]),
    UserSession.find({
      userId: employee._id,
      revokedAt: null,
      expiresAt: { $gt: new Date() },
    })
      .select('deviceLabel ipAddress lastSeenAt rememberMe')
      .sort({ lastSeenAt: -1 })
      .lean(),
    User.find({ _id: { $ne: employee._id }, status: 'ACTIVE' })
      .select('_id name')
      .sort({ name: 1 })
      .lean(),
  ]);

  return (
    <AppShell user={user} {...counts}>
      <EmployeeDetailsView
        currentUserId={user.id}
        initialEmployee={{
          id: String(employee._id),
          name: employee.name,
          email: employee.email,
          phone: employee.phone || '',
          title: employee.title,
          role: employee.role,
          status: employee.status,
          mustChangePassword: Boolean(employee.mustChangePassword),
          lastActivityAt: employee.lastActivityAt ? employee.lastActivityAt.toISOString() : null,
        }}
        tasks={tasks.map((t) => ({
          id: String(t._id),
          code: t.code,
          clientName: t.clientName || 'NGO Client',
          serviceName: t.serviceName || 'General',
          ownerId: t.currentOwnerId ? String(t.currentOwnerId) : null,
          ownerName: t.ownerName || null,
          status: t.status,
          priority: t.priority,
          dueDate: t.dueDate.toISOString(),
          completedAt: t.completedAt ? t.completedAt.toISOString() : null,
          lastUpdatedAt: t.lastUpdatedAt.toISOString(),
          latestHandoverNote: t.latestHandoverNote?.note,
        }))}
        activities={activities.map((a) => ({
          id: String(a._id),
          taskId: String(a.taskId),
          taskCode: a.taskCode || '',
          actionType: a.actionType,
          note: a.note,
          createdAt: a.createdAt.toISOString(),
        }))}
        initialSessions={sessions.map((s) => ({
          id: String(s._id),
          deviceLabel: s.deviceLabel,
          ipAddress: s.ipAddress,
          lastSeenAt: s.lastSeenAt.toISOString(),
          rememberMe: Boolean(s.rememberMe),
          isCurrent: String(s._id) === sessionId,
        }))}
        teammates={teammates.map((tm) => ({ id: String(tm._id), name: tm.name }))}
      />
    </AppShell>
  );
}
