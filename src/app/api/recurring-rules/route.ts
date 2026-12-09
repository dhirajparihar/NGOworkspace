import { NextRequest, NextResponse } from 'next/server';
import { connectDB } from '@/lib/db';
import { RecurringComplianceRule } from '@/models';
import { requireApiAuth, handleApiError, ApiError } from '@/lib/auth/api-guard';
import { listRecurringRules } from '@/lib/services/recurring-service';
import { createRuleSchema } from '@/lib/validation/recurring';

export async function GET() {
  try {
    await requireApiAuth();
    const items = await listRecurringRules();
    return NextResponse.json({ items });
  } catch (err) {
    return handleApiError(err);
  }
}

export async function POST(req: NextRequest) {
  try {
    await requireApiAuth({ role: 'ADMIN' });
    const body = await req.json();
    const parsed = createRuleSchema.safeParse(body);
    if (!parsed.success) {
      throw new ApiError(
        400,
        'VALIDATION_ERROR',
        parsed.error.issues[0]?.message || 'Invalid recurring rule.'
      );
    }

    await connectDB();
    const rule = await RecurringComplianceRule.create({
      name: parsed.data.name,
      clientId: parsed.data.clientId || null,
      serviceCategoryId: parsed.data.serviceCategoryId,
      cadence: parsed.data.cadence,
      leadTimeDays: parsed.data.leadTimeDays,
      defaultOwnerId: parsed.data.defaultOwnerId || null,
      priority: parsed.data.priority,
      checklistTemplate: parsed.data.checklistTemplate,
      nextSpawnAt: new Date(parsed.data.nextSpawnAt),
      isActive: true,
    });

    return NextResponse.json({ id: String(rule._id) }, { status: 201 });
  } catch (err) {
    return handleApiError(err);
  }
}
