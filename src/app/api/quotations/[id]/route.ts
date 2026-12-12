import { NextRequest, NextResponse } from 'next/server';
import { connectDB } from '@/lib/db';
import { requireApiAuth, handleApiError, ApiError } from '@/lib/auth/api-guard';
import { updateQuotationSchema } from '@/lib/validation/quotation';
import {
  deleteQuotationRecord,
  getQuotationById,
  updateQuotationRecord,
} from '@/lib/services/quotation-service';

export async function GET(
  _req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    await requireApiAuth();
    await connectDB();
    const { id } = await params;
    const quotation = await getQuotationById(id);
    return NextResponse.json({ quotation });
  } catch (err) {
    return handleApiError(err);
  }
}

export async function PATCH(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { user } = await requireApiAuth();
    await connectDB();
    const { id } = await params;

    const body = await req.json();
    const parsed = updateQuotationSchema.safeParse(body);
    if (!parsed.success) {
      throw new ApiError(400, 'VALIDATION_ERROR', parsed.error.issues[0].message);
    }

    const quotation = await updateQuotationRecord(user, id, parsed.data);
    return NextResponse.json({ quotation });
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
    await deleteQuotationRecord(user, id);
    return NextResponse.json({ ok: true });
  } catch (err) {
    return handleApiError(err);
  }
}
