import { NextRequest, NextResponse } from 'next/server';
import { ApiError, handleApiError, requireApiAuth } from '@/lib/auth/api-guard';
import { createLeadTodoSchema } from '@/lib/validation/client';
import { createLeadTodo } from '@/lib/services/lead-followup-service';

export async function POST(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { user } = await requireApiAuth();
    const { id } = await params;
    const body = await req.json();
    const parsed = createLeadTodoSchema.safeParse(body);
    if (!parsed.success) {
      throw new ApiError(
        400,
        'VALIDATION_ERROR',
        parsed.error.issues[0]?.message || 'Invalid to-do payload.'
      );
    }

    const todo = await createLeadTodo(user, id, parsed.data);
    return NextResponse.json({ todo }, { status: 201 });
  } catch (err) {
    return handleApiError(err);
  }
}
