import { NextRequest, NextResponse } from 'next/server';
import { connectDB } from '@/lib/db';
import { Client, LeadTodo, Notification, Task, User, WorkspaceSettings } from '@/models';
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

  const endOfTodayUtc = new Date(`${todayIstKey}T23:59:59.999Z`);

  const [tasks, dueFollowUps, dueTodos] = await Promise.all([
    Task.find({
      status: { $nin: ['COMPLETED', 'ARCHIVED'] },
      dueDate: { $lte: windowEnd },
    })
      .populate('clientId', 'name')
      .populate('serviceCategoryId', 'name')
      .select('_id code currentOwnerId clientId serviceCategoryId dueDate')
      .lean(),
    Client.find({
      clientType: 'LEAD',
      status: 'ACTIVE',
      leadStage: { $ne: 'COLD' },
      leadFollowUpDate: { $ne: null, $lte: endOfTodayUtc },
    })
      .select('_id name contactPerson leadOwnerId leadFollowUpDate')
      .lean(),
    LeadTodo.find({
      isDone: false,
      dueDate: { $ne: null, $lte: endOfTodayUtc },
    })
      .populate('clientId', 'name contactPerson status')
      .select('_id code title clientId assignedToId dueDate')
      .lean(),
  ]);

  if (tasks.length === 0 && dueFollowUps.length === 0 && dueTodos.length === 0) {
    return { checkedTasks: 0, checkedFollowUps: 0, checkedTodos: 0, notificationsCreated: 0 };
  }

  const taskIds = tasks.map((t) => t._id);
  const ownerIds = Array.from(
    new Set([
      ...tasks.map((t) => (t.currentOwnerId ? String(t.currentOwnerId) : '')),
      ...dueFollowUps.map((f) => (f.leadOwnerId ? String(f.leadOwnerId) : '')),
      ...dueTodos.map((td) => (td.assignedToId ? String(td.assignedToId) : '')),
    ].filter(Boolean))
  );

  const clientIds = Array.from(
    new Set([
      ...dueFollowUps.map((f) => String(f._id)),
      ...dueTodos.map((td) => String((td.clientId as unknown as { _id?: unknown })?._id || td.clientId)),
    ].filter(Boolean))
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
      $or: [
        ...(taskIds.length > 0 ? [{ taskId: { $in: taskIds } }] : []),
        ...(clientIds.length > 0 ? [{ clientId: { $in: clientIds } }] : []),
      ],
    })
      .select('userId taskId clientId taskCode')
      .lean(),
  ]);

  const ownerOptIn = new Map(
    owners.map((o) => [String(o._id), o.notificationPrefs?.onDeadline !== false])
  );
  const existingKeys = new Set(
    existingToday.map((n) =>
      n.taskId
        ? `${String(n.userId)}:T:${String(n.taskId)}`
        : `${String(n.userId)}:C:${String(n.clientId)}:${n.taskCode || 'FOLLOWUP'}`
    )
  );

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
    taskId?: unknown;
    taskCode?: string;
    clientId?: unknown;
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
      const dedupKey = `${uid}:T:${String(t._id)}`;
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

  for (const lead of dueFollowUps) {
    if (!lead.leadFollowUpDate) continue;
    const dueDay = new Date(lead.leadFollowUpDate).toISOString().slice(0, 10);
    const isOverdue = dueDay < todayIstKey;
    const displayName = lead.contactPerson || lead.name || 'Lead';
    const title = isOverdue
      ? `Overdue Lead Follow-Up · ${displayName}`
      : `Lead Follow-Up Today · ${displayName}`;
    const recipientIds = new Set<string>();
    if (lead.leadOwnerId && ownerOptIn.get(String(lead.leadOwnerId)) !== false) {
      recipientIds.add(String(lead.leadOwnerId));
    } else {
      admins.forEach((a) => {
        if (a.notificationPrefs?.onDeadline !== false) {
          recipientIds.add(String(a._id));
        }
      });
    }
    for (const uid of recipientIds) {
      const dedupKey = `${uid}:C:${String(lead._id)}:FOLLOWUP`;
      if (!existingKeys.has(dedupKey)) {
        existingKeys.add(dedupKey);
        toInsert.push({
          userId: uid,
          category: 'DEADLINE',
          title,
          body: `Scheduled follow-up for ${displayName} (${dueDay}).`,
          clientId: lead._id,
          taskCode: 'FOLLOWUP',
        });
      }
    }
  }

  for (const td of dueTodos) {
    if (!td.dueDate) continue;
    const clientObj = td.clientId as unknown as {
      _id?: unknown;
      name?: string;
      contactPerson?: string;
      status?: string;
    } | null;
    if (!clientObj?._id || clientObj.status === 'INACTIVE') continue;
    const dueDay = new Date(td.dueDate).toISOString().slice(0, 10);
    const isOverdue = dueDay < todayIstKey;
    const clientName = clientObj.name || clientObj.contactPerson || 'Lead';
    const title = isOverdue
      ? `Overdue Lead To-Do · ${td.code}`
      : `Lead To-Do Due Today · ${td.code}`;
    const recipientIds = new Set<string>();
    if (td.assignedToId && ownerOptIn.get(String(td.assignedToId)) !== false) {
      recipientIds.add(String(td.assignedToId));
    } else {
      admins.forEach((a) => {
        if (a.notificationPrefs?.onDeadline !== false) {
          recipientIds.add(String(a._id));
        }
      });
    }
    for (const uid of recipientIds) {
      const dedupKey = `${uid}:C:${String(clientObj._id)}:${td.code}`;
      if (!existingKeys.has(dedupKey)) {
        existingKeys.add(dedupKey);
        toInsert.push({
          userId: uid,
          category: 'DEADLINE',
          title,
          body: `${td.title} · ${clientName}`,
          clientId: clientObj._id,
          taskCode: td.code,
        });
      }
    }
  }

  if (toInsert.length > 0) {
    await Notification.insertMany(toInsert, { ordered: false });
  }

  return {
    checkedTasks: tasks.length,
    checkedFollowUps: dueFollowUps.length,
    checkedTodos: dueTodos.length,
    notificationsCreated: toInsert.length,
  };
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
