import { NextRequest, NextResponse } from 'next/server';
import { handleApiError, requireApiAuth } from '@/lib/auth/api-guard';
import { deleteLeadFollowUpLog } from '@/lib/services/lead-followup-service';

export async function DELETE(
  _req: NextRequest,
  { params }: { params: Promise<{ id: string; logId: string }> }
) {
  try {
    await requireApiAuth();
    const { id, logId } = await params;
    await deleteLeadFollowUpLog(id, logId);
    return NextResponse.json({ ok: true });
  } catch (err) {
    return handleApiError(err);
  }
}
