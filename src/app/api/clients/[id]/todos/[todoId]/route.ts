import { NextRequest, NextResponse } from 'next/server';
import { ApiError, handleApiError, requireApiAuth } from '@/lib/auth/api-guard';
import { updateLeadTodoSchema } from '@/lib/validation/client';
import { deleteLeadTodo, updateLeadTodo } from '@/lib/services/lead-followup-service';

export async function PATCH(
  req: NextRequest,
  { params }: { params: Promise<{ id: string; todoId: string }> }
) {
  try {
    const { user } = await requireApiAuth();
    const { id, todoId } = await params;
    const body = await req.json();
    const parsed = updateLeadTodoSchema.safeParse(body);
    if (!parsed.success) {
      throw new ApiError(
        400,
        'VALIDATION_ERROR',
        parsed.error.issues[0]?.message || 'Invalid to-do update payload.'
      );
    }

    const todo = await updateLeadTodo(user, id, todoId, parsed.data);
    return NextResponse.json({ todo });
  } catch (err) {
    return handleApiError(err);
  }
}

export async function DELETE(
  _req: NextRequest,
  { params }: { params: Promise<{ id: string; todoId: string }> }
) {
  try {
    await requireApiAuth();
    const { id, todoId } = await params;
    await deleteLeadTodo(id, todoId);
    return NextResponse.json({ ok: true });
  } catch (err) {
    return handleApiError(err);
  }
}
