import { NextRequest, NextResponse } from 'next/server';
import { connectDB } from '@/lib/db';
import { requireApiAuth, handleApiError, ApiError } from '@/lib/auth/api-guard';
import { createPaymentSchema } from '@/lib/validation/payment';
import { createPaymentRecord, listAllPayments } from '@/lib/services/payment-service';
import { formatPaymentsCsv } from '@/lib/utils/payment-csv';

export async function GET(req: NextRequest) {
  try {
    await requireApiAuth({ role: 'ADMIN' });
    await connectDB();

    const sp = req.nextUrl.searchParams;
    const format = sp.get('format') || 'json';
    const scope = sp.get('scope') || 'all';
    const clientId = sp.get('client') || 'all';
    const linked = sp.get('linked') || 'all';
    const q = sp.get('q') || '';
    const sort = sp.get('sort') || 'created_desc';

    const { payments, kpis } = await listAllPayments({
      scope,
      clientId,
      linked,
      q,
      sort,
    });

    if (format === 'csv') {
      const csv = formatPaymentsCsv(payments);
      const dateStr = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Kolkata' }).format(
        new Date()
      );
      return new NextResponse(csv, {
        status: 200,
        headers: {
          'Content-Type': 'text/csv; charset=utf-8',
          'Content-Disposition': `attachment; filename="ngo-payments-${dateStr}.csv"`,
        },
      });
    }

    return NextResponse.json({ payments, kpis });
  } catch (err) {
    return handleApiError(err);
  }
}

export async function POST(req: NextRequest) {
  try {
    const { user } = await requireApiAuth();
    await connectDB();

    const body = await req.json();
    const parsed = createPaymentSchema.safeParse(body);
    if (!parsed.success) {
      throw new ApiError(400, 'VALIDATION_ERROR', parsed.error.issues[0].message);
    }

    const payment = await createPaymentRecord(user, parsed.data);
    return NextResponse.json({ payment }, { status: 201 });
  } catch (err) {
    return handleApiError(err);
  }
}
