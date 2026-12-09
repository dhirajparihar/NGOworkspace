import { NextRequest, NextResponse } from 'next/server';
import { connectDB } from '@/lib/db';
import { requireApiAuth, handleApiError, ApiError } from '@/lib/auth/api-guard';
import { createQuotationSchema } from '@/lib/validation/quotation';
import { createQuotationRecord, listAllQuotations } from '@/lib/services/quotation-service';
import { parsePaginationInput } from '@/lib/utils';

export async function GET(req: NextRequest) {
  try {
    await requireApiAuth();
    await connectDB();

    const sp = req.nextUrl.searchParams;
    const scope = sp.get('scope') || 'all';
    const clientId = sp.get('client') || 'all';
    const q = sp.get('q') || '';
    const sort = sp.get('sort') || 'created_desc';
    const { page, limit } = parsePaginationInput(sp.get('page'), sp.get('limit'), 25, 100);

    const data = await listAllQuotations({ scope, clientId, q, sort, page, limit });
    return NextResponse.json(data);
  } catch (err) {
    return handleApiError(err);
  }
}

export async function POST(req: NextRequest) {
  try {
    const { user } = await requireApiAuth();
    await connectDB();

    const body = await req.json();
    const parsed = createQuotationSchema.safeParse(body);
    if (!parsed.success) {
      throw new ApiError(400, 'VALIDATION_ERROR', parsed.error.issues[0].message);
    }

    const quotation = await createQuotationRecord(user, parsed.data);
    return NextResponse.json({ quotation }, { status: 201 });
  } catch (err) {
    return handleApiError(err);
  }
}
