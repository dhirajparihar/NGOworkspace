import { NextRequest, NextResponse } from 'next/server';
import { requireApiAuth, handleApiError, ApiError } from '@/lib/auth/api-guard';
import { toggleChecklistSchema } from '@/lib/validation/task';
import { toggleChecklistStep } from '@/lib/services/task-service';

export async function PATCH(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { user } = await requireApiAuth();
    const { id } = await params;
    const body = await req.json();
    const parsed = toggleChecklistSchema.safeParse(body);
    if (!parsed.success) {
      throw new ApiError(400, 'VALIDATION_ERROR', 'Invalid checklist item update.');
    }

    const task = await toggleChecklistStep(user, id, parsed.data.itemId, parsed.data.isVerified);
    return NextResponse.json({
      progressPercent: task.progressPercent,
      checklist: task.checklist.map((c) => ({
        id: String(c._id),
        label: c.label,
        sortOrder: c.sortOrder,
        isVerified: c.isVerified,
        verifiedByName: c.verifiedByName || null,
        verifiedAt: c.verifiedAt || null,
      })),
    });
  } catch (err) {
    return handleApiError(err);
  }
}
