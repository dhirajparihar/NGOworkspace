import { NextRequest, NextResponse } from 'next/server';
import { handleApiError, requireApiAuth } from '@/lib/auth/api-guard';
import { safeTokenEquals } from '@/lib/auth/tokens';
import { spawnDueRecurringTasks } from '@/lib/services/recurring-service';

async function executeRecurringCron(req: NextRequest) {
  try {
    const authHeader = req.headers.get('authorization');
    const cronSecret = process.env.CRON_SECRET;

    if (cronSecret && authHeader && safeTokenEquals(authHeader, `Bearer ${cronSecret}`)) {
      const result = await spawnDueRecurringTasks(new Date());
      return NextResponse.json({ ok: true, ...result });
    }

    await requireApiAuth({ role: 'ADMIN' });
    const result = await spawnDueRecurringTasks(new Date());
    return NextResponse.json({ ok: true, ...result });
  } catch (err) {
    return handleApiError(err);
  }
}

export async function GET(req: NextRequest) {
  return executeRecurringCron(req);
}

export async function POST(req: NextRequest) {
  return executeRecurringCron(req);
}
