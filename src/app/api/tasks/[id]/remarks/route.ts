import { NextRequest, NextResponse } from 'next/server';
import { requireApiAuth, handleApiError, ApiError } from '@/lib/auth/api-guard';
import { remarkSchema } from '@/lib/validation/task';
import { addTaskRemark } from '@/lib/services/task-service';

export async function POST(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { user } = await requireApiAuth();
    const { id } = await params;
    const body = await req.json();
    const parsed = remarkSchema.safeParse(body);
    if (!parsed.success) {
      throw new ApiError(
        400,
        'VALIDATION_ERROR',
        parsed.error.issues[0]?.message || 'Remark text is required.'
      );
    }

    const activity = await addTaskRemark(user, id, parsed.data.note);
    return NextResponse.json(
      {
        activity: {
          id: String(activity._id),
          actorName: activity.actorName,
          actorRoleSnapshot: activity.actorRoleSnapshot,
          actionType: activity.actionType,
          note: activity.note,
          createdAt: activity.createdAt,
        },
      },
      { status: 201 }
    );
  } catch (err) {
    return handleApiError(err);
  }
}
