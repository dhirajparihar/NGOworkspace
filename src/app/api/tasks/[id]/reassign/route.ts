import { NextRequest, NextResponse } from 'next/server';
import { requireApiAuth, handleApiError, ApiError } from '@/lib/auth/api-guard';
import { reassignTaskSchema } from '@/lib/validation/task';
import { reassignTask } from '@/lib/services/task-service';

export async function POST(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { user } = await requireApiAuth();
    const { id } = await params;
    const body = await req.json();
    const parsed = reassignTaskSchema.safeParse(body);
    if (!parsed.success) {
      throw new ApiError(400, 'VALIDATION_ERROR', 'Invalid reassign payload.');
    }

    const task = await reassignTask(user, id, parsed.data.ownerId, parsed.data.note);
    return NextResponse.json({
      task: {
        id: String(task._id),
        code: task.code,
        status: task.status,
        ownerId: task.currentOwnerId ? String(task.currentOwnerId) : null,
      },
    });
  } catch (err) {
    return handleApiError(err);
  }
}
