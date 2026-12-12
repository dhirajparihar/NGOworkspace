import { NextRequest, NextResponse } from 'next/server';
import { connectDB } from '@/lib/db';
import { requireApiAuth, handleApiError, ApiError } from '@/lib/auth/api-guard';
import { resetEmployeePassword } from '@/lib/services/employee-service';
import { resetEmployeePasswordSchema } from '@/lib/validation/employee';

export async function POST(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    await requireApiAuth({ role: 'ADMIN' });
    const { id } = await params;

    const rawBody = await req.json().catch(() => ({}));
    const parsed = resetEmployeePasswordSchema.safeParse(rawBody || {});
    if (!parsed.success) {
      throw new ApiError(
        400,
        'VALIDATION_ERROR',
        parsed.error.issues[0]?.message || 'Invalid password payload.'
      );
    }

    await connectDB();

    const { user, password, temporaryPassword } = await resetEmployeePassword(id, parsed.data);
    return NextResponse.json({
      email: user.email,
      name: user.name,
      phone: user.phone || '',
      mustChangePassword: Boolean(user.mustChangePassword),
      password,
      temporaryPassword,
    });
  } catch (err) {
    return handleApiError(err);
  }
}
