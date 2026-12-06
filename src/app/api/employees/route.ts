import { NextRequest, NextResponse } from 'next/server';
import { connectDB } from '@/lib/db';
import { Task, User } from '@/models';
import { requireApiAuth, handleApiError, ApiError } from '@/lib/auth/api-guard';
import { createEmployeeSchema } from '@/lib/validation/employee';
import { createEmployeeAccount } from '@/lib/services/employee-service';

export async function GET() {
  try {
    await requireApiAuth({ role: 'ADMIN' });
    await connectDB();

    const [users, activeAgg, workedAgg, completedAgg] = await Promise.all([
      User.find().select('-passwordHash').sort({ role: 1, name: 1 }).lean(),
      Task.aggregate([
        { $match: { currentOwnerId: { $ne: null }, status: { $nin: ['COMPLETED', 'ARCHIVED'] } } },
        { $group: { _id: '$currentOwnerId', count: { $sum: 1 } } },
      ]),
      Task.aggregate([
        { $match: { status: { $ne: 'ARCHIVED' } } },
        { $unwind: '$contributorIds' },
        { $group: { _id: '$contributorIds', count: { $sum: 1 } } },
      ]),
      Task.aggregate([
        { $match: { status: 'COMPLETED', currentOwnerId: { $ne: null } } },
        { $group: { _id: '$currentOwnerId', count: { $sum: 1 } } },
      ]),
    ]);

    const activeMap = new Map(activeAgg.map((a) => [String(a._id), a.count as number]));
    const workedMap = new Map(workedAgg.map((a) => [String(a._id), a.count as number]));
    const completedMap = new Map(completedAgg.map((a) => [String(a._id), a.count as number]));

    return NextResponse.json({
      items: users.map((u) => ({
        id: String(u._id),
        name: u.name,
        email: u.email,
        phone: u.phone || '',
        title: u.title,
        role: u.role,
        status: u.status,
        lastActivityAt: u.lastActivityAt,
        activeTasks: activeMap.get(String(u._id)) ?? 0,
        tasksWorkedOn: workedMap.get(String(u._id)) ?? 0,
        completedTasks: completedMap.get(String(u._id)) ?? 0,
      })),
    });
  } catch (err) {
    return handleApiError(err);
  }
}

export async function POST(req: NextRequest) {
  try {
    await requireApiAuth({ role: 'ADMIN' });
    const body = await req.json();
    const parsed = createEmployeeSchema.safeParse(body);
    if (!parsed.success) {
      throw new ApiError(
        400,
        'VALIDATION_ERROR',
        parsed.error.issues[0]?.message || 'Invalid employee payload.'
      );
    }

    await connectDB();
    const { user, temporaryPassword } = await createEmployeeAccount(parsed.data);

    return NextResponse.json(
      {
        employee: {
          id: String(user._id),
          name: user.name,
          email: user.email,
          phone: user.phone || '',
          title: user.title,
          role: user.role,
          status: user.status,
          lastActivityAt: user.lastActivityAt,
          activeTasks: 0,
          tasksWorkedOn: 0,
          completedTasks: 0,
        },
        temporaryPassword,
      },
      { status: 201 }
    );
  } catch (err) {
    return handleApiError(err);
  }
}
