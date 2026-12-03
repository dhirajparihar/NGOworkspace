import { NextRequest, NextResponse } from 'next/server';
import { requireApiAuth, handleApiError } from '@/lib/auth/api-guard';
import { pickUpTask } from '@/lib/services/task-service';

export async function POST(
  _req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { user } = await requireApiAuth();
    const { id } = await params;
    const task = await pickUpTask(user, id);
    return NextResponse.json({
      task: {
        id: String(task._id),
        code: task.code,
        status: task.status,
        ownerId: String(task.currentOwnerId),
        ownerName: user.name,
      },
    });
  } catch (err) {
    return handleApiError(err);
  }
}
