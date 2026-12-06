import { NextRequest, NextResponse } from 'next/server';
import { connectDB } from '@/lib/db';
import { User } from '@/models';
import { requireApiAuth, handleApiError, ApiError } from '@/lib/auth/api-guard';
import { updateEmployeeSchema } from '@/lib/validation/employee';

export async function PATCH(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { user } = await requireApiAuth({ role: 'ADMIN' });
    const { id } = await params;
    const body = await req.json();
    const parsed = updateEmployeeSchema.safeParse(body);
    if (!parsed.success) {
      throw new ApiError(
        400,
        'VALIDATION_ERROR',
        parsed.error.issues[0]?.message || 'Invalid update payload.'
      );
    }

    if (id === user.id && (parsed.data.role !== undefined || parsed.data.status !== undefined)) {
      throw new ApiError(
        400,
        'SELF_MODIFICATION_FORBIDDEN',
        'You cannot modify your own role or account status.'
      );
    }

    await connectDB();
    const updated = await User.findByIdAndUpdate(
      id,
      { $set: parsed.data },
      { new: true }
    )
      .select('-passwordHash')
      .lean();
    if (!updated) throw new ApiError(404, 'USER_NOT_FOUND', 'Employee not found.');

    return NextResponse.json({
      employee: {
        id: String(updated._id),
        name: updated.name,
        email: updated.email,
        phone: updated.phone || '',
        title: updated.title,
        role: updated.role,
        status: updated.status,
      },
    });
  } catch (err) {
    return handleApiError(err);
  }
}
