import { NextResponse } from 'next/server';
import { requireApiAuth, handleApiError } from '@/lib/auth/api-guard';

export async function GET() {
  try {
    const ctx = await requireApiAuth({ allowMustChangePassword: true });
    return NextResponse.json({ user: ctx.user, sessionId: ctx.sessionId });
  } catch (err) {
    return handleApiError(err);
  }
}
