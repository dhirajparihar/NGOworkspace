import { NextRequest, NextResponse } from 'next/server';
import { requireApiAuth, handleApiError, ApiError } from '@/lib/auth/api-guard';
import { progressUpdateSchema } from '@/lib/validation/task';
import { addTaskProgressUpdate } from '@/lib/services/task-service';

export async function POST(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { user } = await requireApiAuth();
    const { id } = await params;
    const body = await req.json();
    const parsed = progressUpdateSchema.safeParse(body);
    if (!parsed.success) {
      throw new ApiError(
        400,
        'VALIDATION_ERROR',
        parsed.error.issues[0]?.message || 'Invalid progress update.'
      );
    }

    const task = await addTaskProgressUpdate(
      user,
      id,
      parsed.data.progressPercent,
      parsed.data.note
    );

    return NextResponse.json({
      task: {
        id: String(task._id),
        progressPercent: task.progressPercent,
        latestProgressNote: task.latestProgressNote,
      },
    });
  } catch (err) {
    return handleApiError(err);
  }
}
