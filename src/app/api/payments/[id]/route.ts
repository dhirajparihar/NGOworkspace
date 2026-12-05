import { NextRequest, NextResponse } from 'next/server';
import { connectDB } from '@/lib/db';
import { requireApiAuth, handleApiError, ApiError } from '@/lib/auth/api-guard';
import { updatePaymentSchema } from '@/lib/validation/payment';
import {
  deletePaymentRecord,
  getPaymentById,
  updatePaymentRecord,
} from '@/lib/services/payment-service';

export async function GET(
  _req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    await requireApiAuth({ role: 'ADMIN' });
    await connectDB();

    const { id } = await params;
    const payment = await getPaymentById(id);
    return NextResponse.json({ payment });
  } catch (err) {
    return handleApiError(err);
  }
}

export async function PATCH(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { user } = await requireApiAuth({ role: 'ADMIN' });
    await connectDB();

    const { id } = await params;
    const body = await req.json();
    const parsed = updatePaymentSchema.safeParse(body);
    if (!parsed.success) {
      throw new ApiError(400, 'VALIDATION_ERROR', parsed.error.issues[0].message);
    }

    const payment = await updatePaymentRecord(user, id, parsed.data);
    return NextResponse.json({ payment });
  } catch (err) {
    return handleApiError(err);
  }
}

export async function DELETE(
  _req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { user } = await requireApiAuth({ role: 'ADMIN' });
    await connectDB();

    const { id } = await params;
    await deletePaymentRecord(user, id);
    return NextResponse.json({ ok: true });
  } catch (err) {
    return handleApiError(err);
  }
}
