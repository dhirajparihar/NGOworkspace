import { NextRequest, NextResponse } from 'next/server';
import { connectDB } from '@/lib/db';
import { requireApiAuth, handleApiError } from '@/lib/auth/api-guard';
import { deleteInstallmentRecord } from '@/lib/services/payment-service';

export async function DELETE(
  _req: NextRequest,
  { params }: { params: Promise<{ id: string; txId: string }> }
) {
  try {
    const { user } = await requireApiAuth({ role: 'ADMIN' });
    await connectDB();

    const { id, txId } = await params;
    const payment = await deleteInstallmentRecord(user, id, txId);
    return NextResponse.json({ payment });
  } catch (err) {
    return handleApiError(err);
  }
}
