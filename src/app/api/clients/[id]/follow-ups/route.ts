import { NextRequest, NextResponse } from 'next/server';
import { ApiError, handleApiError, requireApiAuth } from '@/lib/auth/api-guard';
import { createLeadFollowUpLogSchema } from '@/lib/validation/client';
import { createLeadFollowUpLog } from '@/lib/services/lead-followup-service';

export async function POST(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { user } = await requireApiAuth();
    const { id } = await params;
    const body = await req.json();
    const parsed = createLeadFollowUpLogSchema.safeParse(body);
    if (!parsed.success) {
      throw new ApiError(
        400,
        'VALIDATION_ERROR',
        parsed.error.issues[0]?.message || 'Invalid follow-up log payload.'
      );
    }

    const result = await createLeadFollowUpLog(user, id, parsed.data);
    return NextResponse.json(result, { status: 201 });
  } catch (err) {
    return handleApiError(err);
  }
}
