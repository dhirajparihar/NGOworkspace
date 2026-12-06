import { NextRequest, NextResponse } from 'next/server';
import { requireApiAuth, handleApiError, ApiError } from '@/lib/auth/api-guard';
import { bulkTaskActionSchema } from '@/lib/validation/task';
import {
  changeTaskStatus,
  reassignTask,
  releaseTaskWithHandover,
} from '@/lib/services/task-service';

export async function POST(req: NextRequest) {
  try {
    const { user } = await requireApiAuth();
    const body = await req.json();
    const parsed = bulkTaskActionSchema.safeParse(body);
    if (!parsed.success) {
      throw new ApiError(400, 'VALIDATION_ERROR', 'Invalid bulk task action payload.');
    }

    const { taskIds, action, ownerId, status, handoverNote } = parsed.data;
    const results: Array<{ id: string; ok: boolean; error?: string }> = [];

    for (const taskId of taskIds) {
      try {
        if (action === 'REASSIGN') {
          await reassignTask(user, taskId, ownerId || null);
        } else if (action === 'UPDATE_STATUS' && status) {
          await changeTaskStatus(user, taskId, status);
        } else if (action === 'RELEASE_TO_POOL') {
          await releaseTaskWithHandover(
            user,
            taskId,
            handoverNote ||
              (user.role === 'ADMIN'
                ? 'Released to Open Pool via bulk admin action.'
                : 'Released to Open Pool via bulk action.')
          );
        }
        results.push({ id: taskId, ok: true });
      } catch (err) {
        results.push({
          id: taskId,
          ok: false,
          error: err instanceof Error ? err.message : 'Failed',
        });
      }
    }

    const succeeded = results.filter((r) => r.ok).length;
    const failed = results.filter((r) => !r.ok);

    return NextResponse.json({ succeeded, failed });
  } catch (err) {
    return handleApiError(err);
  }
}
