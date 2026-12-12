import { NextRequest, NextResponse } from 'next/server';
import { connectDB } from '@/lib/db';
import { Notification, Task, User, WorkspaceSettings } from '@/models';
import { handleApiError, requireApiAuth } from '@/lib/auth/api-guard';
import { safeTokenEquals } from '@/lib/auth/tokens';

function getIstStartOfToday(now: Date): Date {
  const istKey = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Kolkata',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(now);
  return new Date(`${istKey}T00:00:00.000+05:30`);
}

async function runDeadlineSweep() {
  await connectDB();
  const settings = await WorkspaceSettings.findOne({ key: 'default' }).lean();
  const hours = settings?.deadlineReminderHours ?? 24;
  const now = new Date();
  const windowEnd = new Date(now.getTime() + hours * 3600_000);
  const startOfToday = getIstStartOfToday(now);
  const todayIstKey = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Kolkata',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(now);

  const tasks = await Task.find({
    status: { $nin: ['COMPLETED', 'ARCHIVED'] },
    dueDate: { $lte: windowEnd },
  })
    .populate('clientId', 'name')
    .populate('serviceCategoryId', 'name')
    .select('_id code currentOwnerId clientId serviceCategoryId dueDate')
    .lean();

  if (tasks.length === 0) {
    return { checkedTasks: 0, notificationsCreated: 0 };
  }

  const taskIds = tasks.map((t) => t._id);
  const ownerIds = Array.from(
    new Set(tasks.map((t) => (t.currentOwnerId ? String(t.currentOwnerId) : '')).filter(Boolean))
  );

  const [admins, owners, existingToday] = await Promise.all([
    User.find({ role: 'ADMIN', status: 'ACTIVE' })
      .select('_id notificationPrefs.onDeadline')
      .lean(),
    ownerIds.length > 0
      ? User.find({ _id: { $in: ownerIds }, status: 'ACTIVE' })
          .select('_id notificationPrefs.onDeadline')
          .lean()
      : Promise.resolve([]),
    Notification.find({
      category: 'DEADLINE',
      createdAt: { $gte: startOfToday },
      taskId: { $in: taskIds },
    })
      .select('userId taskId')
      .lean(),
  ]);

  const ownerOptIn = new Map(
    owners.map((o) => [String(o._id), o.notificationPrefs?.onDeadline !== false])
  );
  const existingKeys = new Set(existingToday.map((n) => `${String(n.userId)}:${String(n.taskId)}`));

  const istFmt = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Kolkata',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  });

  const toInsert: Array<{
    userId: string;
    category: 'DEADLINE';
    title: string;
    body: string;
    taskId: unknown;
    taskCode: string;
  }> = [];

  for (const t of tasks) {
    const dueIstKey = istFmt.format(new Date(t.dueDate));
    const isOverdue = dueIstKey < todayIstKey;
    const title = isOverdue
      ? `Overdue Deliverable · ${t.code}`
      : `Upcoming Due Date · ${t.code}`;

    const recipientIds = new Set<string>();
    if (t.currentOwnerId) {
      const oid = String(t.currentOwnerId);
      if (ownerOptIn.get(oid) !== false) {
        recipientIds.add(oid);
      }
    }
    if (isOverdue || !t.currentOwnerId) {
      admins.forEach((a) => {
        if (a.notificationPrefs?.onDeadline !== false) {
          recipientIds.add(String(a._id));
        }
      });
    }

    const clientName = (t.clientId as unknown as { name?: string })?.name || 'NGO Client';
    const serviceName =
      (t.serviceCategoryId as unknown as { name?: string })?.name || t.code;
    for (const uid of recipientIds) {
      const dedupKey = `${uid}:${String(t._id)}`;
      if (!existingKeys.has(dedupKey)) {
        existingKeys.add(dedupKey);
        toInsert.push({
          userId: uid,
          category: 'DEADLINE',
          title,
          body: `${serviceName} (${clientName}) is ${
            isOverdue ? 'past its due date' : `due within ${hours}h`
          }.`,
          taskId: t._id,
          taskCode: t.code,
        });
      }
    }
  }

  if (toInsert.length > 0) {
    await Notification.insertMany(toInsert, { ordered: false });
  }

  return { checkedTasks: tasks.length, notificationsCreated: toInsert.length };
}

async function executeDeadlineCron(req: NextRequest) {
  try {
    const authHeader = req.headers.get('authorization');
    const cronSecret = process.env.CRON_SECRET;

    if (cronSecret && authHeader && safeTokenEquals(authHeader, `Bearer ${cronSecret}`)) {
      const result = await runDeadlineSweep();
      return NextResponse.json({ ok: true, ...result });
    }

    await requireApiAuth({ role: 'ADMIN' });
    const result = await runDeadlineSweep();
    return NextResponse.json({ ok: true, ...result });
  } catch (err) {
    return handleApiError(err);
  }
}

export async function GET(req: NextRequest) {
  return executeDeadlineCron(req);
}

export async function POST(req: NextRequest) {
  return executeDeadlineCron(req);
}
