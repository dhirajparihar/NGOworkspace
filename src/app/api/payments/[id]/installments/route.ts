import { NextRequest, NextResponse } from 'next/server';
import { connectDB } from '@/lib/db';
import { requireApiAuth, handleApiError, ApiError } from '@/lib/auth/api-guard';
import { addInstallmentSchema } from '@/lib/validation/payment';
import { addInstallmentRecord } from '@/lib/services/payment-service';

export async function POST(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { user } = await requireApiAuth();
    await connectDB();

    const { id } = await params;
    const body = await req.json();
    const parsed = addInstallmentSchema.safeParse(body);
    if (!parsed.success) {
      throw new ApiError(400, 'VALIDATION_ERROR', parsed.error.issues[0].message);
    }

    const payment = await addInstallmentRecord(user, id, parsed.data);
    return NextResponse.json({ payment }, { status: 201 });
  } catch (err) {
    return handleApiError(err);
  }
}
