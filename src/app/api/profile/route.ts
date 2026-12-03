import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { connectDB } from '@/lib/db';
import { User } from '@/models';
import { requireApiAuth, handleApiError, ApiError } from '@/lib/auth/api-guard';

const updateProfileSchema = z.object({
  name: z.string().trim().min(2).optional(),
  phone: z.string().trim().optional(),
  notificationPrefs: z
    .object({
      onAssigned: z.boolean(),
      onDeadline: z.boolean(),
      onPoolRelease: z.boolean(),
    })
    .optional(),
});

export async function PATCH(req: NextRequest) {
  try {
    const { user } = await requireApiAuth();
    const body = await req.json();
    const parsed = updateProfileSchema.safeParse(body);
    if (!parsed.success) {
      throw new ApiError(400, 'VALIDATION_ERROR', 'Invalid profile update.');
    }

    await connectDB();
    const updated = await User.findByIdAndUpdate(
      user.id,
      { $set: parsed.data },
      { new: true }
    ).lean();

    if (!updated) throw new ApiError(404, 'USER_NOT_FOUND', 'User not found.');

    return NextResponse.json({
      user: {
        name: updated.name,
        phone: updated.phone || '',
        notificationPrefs: updated.notificationPrefs,
      },
    });
  } catch (err) {
    return handleApiError(err);
  }
}
