import { NextResponse } from 'next/server';
import mongoose from 'mongoose';
import { connectDB } from '@/lib/db';

export async function GET() {
  try {
    await connectDB();
    const state = mongoose.connection.readyState;
    return NextResponse.json({
      ok: state === 1,
      dbState: state === 1 ? 'connected' : 'disconnected',
      timestamp: new Date().toISOString(),
    });
  } catch (err) {
    console.error('[GET /api/health]', err);
    return NextResponse.json(
      {
        ok: false,
        dbState: 'error',
        message: 'Database unavailable',
      },
      { status: 503 }
    );
  }
}
