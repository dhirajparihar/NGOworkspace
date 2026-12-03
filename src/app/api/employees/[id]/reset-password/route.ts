import { NextRequest, NextResponse } from 'next/server';
import { connectDB } from '@/lib/db';
import { requireApiAuth, handleApiError } from '@/lib/auth/api-guard';
import { resetEmployeePassword } from '@/lib/services/employee-service';

export async function POST(
  _req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    await requireApiAuth({ role: 'ADMIN' });
    const { id } = await params;
    await connectDB();

    const { user, temporaryPassword } = await resetEmployeePassword(id);
    return NextResponse.json({
      email: user.email,
      name: user.name,
      temporaryPassword,
    });
  } catch (err) {
    return handleApiError(err);
  }
}
