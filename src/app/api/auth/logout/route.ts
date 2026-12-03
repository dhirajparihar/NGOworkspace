import { NextResponse } from 'next/server';
import { revokeCurrentSession } from '@/lib/auth/session';

export async function POST() {
  try {
    await revokeCurrentSession();
    return NextResponse.json({ ok: true });
  } catch (err) {
    console.error('[POST /api/auth/logout]', err);
    return NextResponse.json({ ok: true });
  }
}
