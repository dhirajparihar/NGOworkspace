import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { connectDB } from '@/lib/db';
import { RecurringComplianceRule } from '@/models';
import { requireApiAuth, handleApiError, ApiError } from '@/lib/auth/api-guard';

const patchRuleSchema = z.object({
  isActive: z.boolean(),
});

export async function PATCH(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    await requireApiAuth({ role: 'ADMIN' });
    const { id } = await params;
    const body = await req.json();
    const parsed = patchRuleSchema.safeParse(body);
    if (!parsed.success) {
      throw new ApiError(400, 'VALIDATION_ERROR', 'Invalid rule update.');
    }

    await connectDB();
    const updated = await RecurringComplianceRule.findByIdAndUpdate(
      id,
      { $set: { isActive: parsed.data.isActive } },
      { new: true }
    ).lean();
    if (!updated) throw new ApiError(404, 'NOT_FOUND', 'Recurring rule not found.');

    return NextResponse.json({ ok: true, isActive: updated.isActive });
  } catch (err) {
    return handleApiError(err);
  }
}

export async function DELETE(
  _req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    await requireApiAuth({ role: 'ADMIN' });
    const { id } = await params;
    await connectDB();
    await RecurringComplianceRule.findByIdAndDelete(id);
    return NextResponse.json({ ok: true });
  } catch (err) {
    return handleApiError(err);
  }
}
