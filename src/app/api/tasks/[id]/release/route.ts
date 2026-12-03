import { NextRequest, NextResponse } from 'next/server';
import { requireApiAuth, handleApiError, ApiError } from '@/lib/auth/api-guard';
import { releaseTaskSchema } from '@/lib/validation/task';
import { releaseTaskWithHandover } from '@/lib/services/task-service';

export async function POST(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { user } = await requireApiAuth();
    const { id } = await params;
    const body = await req.json();
    const parsed = releaseTaskSchema.safeParse(body);
    if (!parsed.success) {
      throw new ApiError(400, 'VALIDATION_ERROR', 'Invalid handover payload.');
    }

    const task = await releaseTaskWithHandover(user, id, parsed.data.handoverNote);
    return NextResponse.json({
      task: {
        id: String(task._id),
        code: task.code,
        status: task.status,
        latestHandoverNote: task.latestHandoverNote,
      },
    });
  } catch (err) {
    return handleApiError(err);
  }
}
