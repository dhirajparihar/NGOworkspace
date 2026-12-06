import { NextRequest, NextResponse } from 'next/server';
import { connectDB } from '@/lib/db';
import { Notification, Task, User, WorkspaceSettings } from '@/models';
import { handleApiError, requireApiAuth } from '@/lib/auth/api-guard';
import { safeTokenEquals } from '@/lib/auth/tokens';

async function runDeadlineSweep() {
  await connectDB();
  const settings = await WorkspaceSettings.findOne({ key: 'default' }).lean();
  const hours = settings?.deadlineReminderHours ?? 24;
  const now = new Date();
  const windowEnd = new Date(now.getTime() + hours * 3600_000);
  const startOfToday = new Date(now.getFullYear(), now.getMonth(), now.getDate());

  const tasks = await Task.find({
    status: { $nin: ['COMPLETED', 'ARCHIVED'] },
    dueDate: { $lte: windowEnd },
  })
    .populate('clientId', 'name')
    .lean();

  const admins = await User.find({ role: 'ADMIN', status: 'ACTIVE' }).select('_id').lean();
  let createdCount = 0;

  for (const t of tasks) {
    const isOverdue = new Date(t.dueDate).getTime() < now.getTime();
    const title = isOverdue
      ? `Overdue Deliverable · ${t.code}`
      : `Upcoming Due Date · ${t.code}`;

    const recipientIds = new Set<string>();
    if (t.currentOwnerId) recipientIds.add(String(t.currentOwnerId));
    if (isOverdue || !t.currentOwnerId) {
      admins.forEach((a) => recipientIds.add(String(a._id)));
    }

    for (const uid of recipientIds) {
      const existsToday = await Notification.findOne({
        userId: uid,
        taskId: t._id,
        category: 'DEADLINE',
        createdAt: { $gte: startOfToday },
      }).lean();

      if (!existsToday) {
        await Notification.create({
          userId: uid,
          category: 'DEADLINE',
          title,
          body: `${t.title} (${(t.clientId as unknown as { name?: string })?.name || 'NGO Client'}) is ${
            isOverdue ? 'past its due date' : `due within ${hours}h`
          }.`,
          taskId: t._id,
          taskCode: t.code,
        });
        createdCount += 1;
      }
    }
  }

  return { checkedTasks: tasks.length, notificationsCreated: createdCount };
}

export async function POST(req: NextRequest) {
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
