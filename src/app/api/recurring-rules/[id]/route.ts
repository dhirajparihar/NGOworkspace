import { NextRequest, NextResponse } from 'next/server';
import { Types } from 'mongoose';
import { connectDB } from '@/lib/db';
import { RecurringComplianceRule } from '@/models';
import { requireApiAuth, handleApiError, ApiError } from '@/lib/auth/api-guard';
import { patchRuleSchema } from '@/lib/validation/recurring';

export async function PATCH(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    await requireApiAuth({ role: 'ADMIN' });
    const { id } = await params;
    if (!Types.ObjectId.isValid(id)) {
      throw new ApiError(404, 'NOT_FOUND', 'Recurring rule not found.');
    }

    const body = await req.json();
    const parsed = patchRuleSchema.safeParse(body);
    if (!parsed.success) {
      throw new ApiError(
        400,
        'VALIDATION_ERROR',
        parsed.error.issues[0]?.message || 'Invalid rule update.'
      );
    }

    const updates: Record<string, unknown> = {};
    const data = parsed.data;
    if (data.name !== undefined) updates.name = data.name;
    if (data.clientId !== undefined) updates.clientId = data.clientId || null;
    if (data.serviceCategoryId !== undefined) updates.serviceCategoryId = data.serviceCategoryId;
    if (data.cadence !== undefined) updates.cadence = data.cadence;
    if (data.leadTimeDays !== undefined) updates.leadTimeDays = data.leadTimeDays;
    if (data.defaultOwnerId !== undefined) updates.defaultOwnerId = data.defaultOwnerId || null;
    if (data.priority !== undefined) updates.priority = data.priority;
    if (data.checklistTemplate !== undefined) updates.checklistTemplate = data.checklistTemplate;
    if (data.nextSpawnAt !== undefined) updates.nextSpawnAt = new Date(data.nextSpawnAt);
    if (data.isActive !== undefined) updates.isActive = data.isActive;

    await connectDB();
    const updated = await RecurringComplianceRule.findByIdAndUpdate(
      id,
      { $set: updates },
      { new: true }
    ).lean();
    if (!updated) throw new ApiError(404, 'NOT_FOUND', 'Recurring rule not found.');

    return NextResponse.json({ ok: true, id: String(updated._id), isActive: updated.isActive });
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
    if (!Types.ObjectId.isValid(id)) {
      throw new ApiError(404, 'NOT_FOUND', 'Recurring rule not found.');
    }

    await connectDB();
    const deleted = await RecurringComplianceRule.findByIdAndDelete(id);
    if (!deleted) throw new ApiError(404, 'NOT_FOUND', 'Recurring rule not found.');
    return NextResponse.json({ ok: true });
  } catch (err) {
    return handleApiError(err);
  }
}
