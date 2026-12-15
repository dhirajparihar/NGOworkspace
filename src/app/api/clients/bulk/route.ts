import { NextRequest, NextResponse } from 'next/server';
import { Types } from 'mongoose';
import { connectDB } from '@/lib/db';
import { Client, User } from '@/models';
import { ApiError, handleApiError, requireApiAuth } from '@/lib/auth/api-guard';
import { bulkUpdateLeadsSchema, parseOptionalUtcDate } from '@/lib/validation/client';

export async function PATCH(req: NextRequest) {
  try {
    await requireApiAuth();
    const body = await req.json();
    const parsed = bulkUpdateLeadsSchema.safeParse(body);
    if (!parsed.success) {
      throw new ApiError(
        400,
        'VALIDATION_ERROR',
        parsed.error.issues[0]?.message || 'Invalid bulk update payload.'
      );
    }

    const validIds = parsed.data.ids
      .filter((id) => Types.ObjectId.isValid(id))
      .map((id) => new Types.ObjectId(id));
    if (validIds.length === 0) {
      throw new ApiError(400, 'INVALID_IDS', 'No valid record IDs provided.');
    }

    await connectDB();

    const updateSet: Record<string, unknown> = { lastActivityAt: new Date() };
    let resolvedOwnerName: string | null | undefined = undefined;

    if (parsed.data.leadOwnerId !== undefined) {
      if (!parsed.data.leadOwnerId) {
        updateSet.leadOwnerId = null;
        resolvedOwnerName = null;
      } else {
        if (!Types.ObjectId.isValid(parsed.data.leadOwnerId)) {
          throw new ApiError(400, 'INVALID_OWNER', 'Invalid caller selected.');
        }
        const owner = await User.findOne({
          _id: parsed.data.leadOwnerId,
          status: 'ACTIVE',
        })
          .select('_id name')
          .lean();
        if (!owner) {
          throw new ApiError(400, 'INVALID_OWNER', 'Selected caller is inactive or not found.');
        }
        updateSet.leadOwnerId = owner._id;
        resolvedOwnerName = owner.name;
      }
    }

    if (parsed.data.leadStage !== undefined) {
      updateSet.leadStage = parsed.data.leadStage;
    }

    let resolvedFollowUpIso: string | null | undefined = undefined;
    if (parsed.data.leadFollowUpDate !== undefined) {
      const dt = parseOptionalUtcDate(parsed.data.leadFollowUpDate);
      updateSet.leadFollowUpDate = dt;
      resolvedFollowUpIso = dt ? dt.toISOString() : null;
    }

    const res = await Client.updateMany({ _id: { $in: validIds } }, { $set: updateSet });

    return NextResponse.json({
      updatedCount: res.modifiedCount,
      matchedCount: res.matchedCount,
      leadOwnerId:
        parsed.data.leadOwnerId !== undefined
          ? parsed.data.leadOwnerId || null
          : undefined,
      leadOwnerName: resolvedOwnerName,
      leadStage: parsed.data.leadStage,
      leadFollowUpDate: resolvedFollowUpIso,
    });
  } catch (err) {
    return handleApiError(err);
  }
}
