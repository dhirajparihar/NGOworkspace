import { NextRequest, NextResponse } from 'next/server';
import { connectDB } from '@/lib/db';
import { requireApiAuth, handleApiError, ApiError } from '@/lib/auth/api-guard';
import { reorderServicesSchema } from '@/lib/validation/service';
import { reorderServiceCatalog } from '@/lib/services/service-catalog-service';

export async function POST(req: NextRequest) {
  try {
    await requireApiAuth({ role: 'ADMIN' });
    await connectDB();

    const body = await req.json();
    const parsed = reorderServicesSchema.safeParse(body);
    if (!parsed.success) {
      throw new ApiError(
        400,
        'VALIDATION_ERROR',
        parsed.error.issues[0]?.message || 'Invalid service order payload.'
      );
    }

    const result = await reorderServiceCatalog(parsed.data.orderedIds);
    return NextResponse.json({ ok: true, ...result });
  } catch (err) {
    return handleApiError(err);
  }
}
