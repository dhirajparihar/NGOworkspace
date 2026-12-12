import { NextRequest, NextResponse } from 'next/server';
import { connectDB } from '@/lib/db';
import { User } from '@/models';
import { requireApiAuth, handleApiError, ApiError } from '@/lib/auth/api-guard';
import { createEmployeeSchema } from '@/lib/validation/employee';
import { createEmployeeAccount, getEmployeeWorkloadMap } from '@/lib/services/employee-service';

export async function GET() {
  try {
    await requireApiAuth({ role: 'ADMIN' });
    await connectDB();

    const [users, workloadMap] = await Promise.all([
      User.find()
        .select('name email phone title role status mustChangePassword lastActivityAt')
        .sort({ role: 1, name: 1 })
        .lean(),
      getEmployeeWorkloadMap(),
    ]);

    return NextResponse.json({
      items: users.map((u) => {
        const w = workloadMap.get(String(u._id)) ?? {
          activeTasks: 0,
          overdueTasks: 0,
          tasksWorkedOn: 0,
          completedTasks: 0,
        };
        return {
          id: String(u._id),
          name: u.name,
          email: u.email,
          phone: u.phone || '',
          title: u.title,
          role: u.role,
          status: u.status,
          mustChangePassword: Boolean(u.mustChangePassword),
          lastActivityAt: u.lastActivityAt,
          ...w,
        };
      }),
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
    const { user, password, temporaryPassword } = await createEmployeeAccount(parsed.data);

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
          mustChangePassword: Boolean(user.mustChangePassword),
          lastActivityAt: user.lastActivityAt,
          activeTasks: 0,
          overdueTasks: 0,
          tasksWorkedOn: 0,
          completedTasks: 0,
        },
        password,
        temporaryPassword,
      },
      { status: 201 }
    );
  } catch (err) {
    return handleApiError(err);
  }
}
