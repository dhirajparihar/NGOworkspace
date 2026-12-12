import { NextResponse } from 'next/server';
import { handleApiError, requireApiAuth } from '@/lib/auth/api-guard';
import { ensureAllModelIndexes } from '@/lib/db-indexes';

export async function POST() {
  try {
    await requireApiAuth({ role: 'ADMIN' });
    const summary = await ensureAllModelIndexes();
    return NextResponse.json({ ok: true, ...summary });
  } catch (err) {
    return handleApiError(err);
  }
}
