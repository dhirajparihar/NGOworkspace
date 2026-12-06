import { NextRequest, NextResponse } from 'next/server';
import { Types } from 'mongoose';
import { z } from 'zod';
import { connectDB } from '@/lib/db';
import { RecurringComplianceRule } from '@/models';
import { RECURRENCE_CADENCES, TASK_PRIORITIES } from '@/models/constants';
import { requireApiAuth, handleApiError, ApiError } from '@/lib/auth/api-guard';

const createRuleSchema = z.object({
  name: z.string().trim().min(2, 'Rule name is required.').max(160),
  clientId: z
    .string()
    .nullable()
    .optional()
    .refine((v) => !v || Types.ObjectId.isValid(v), 'Invalid client ID.'),
  serviceCategoryId: z
    .string()
    .min(1, 'Service category is required.')
    .refine((v) => Types.ObjectId.isValid(v), 'Invalid service category ID.'),
  cadence: z.enum(RECURRENCE_CADENCES),
  leadTimeDays: z.number().int().min(1).max(90).default(14),
  defaultOwnerId: z
    .string()
    .nullable()
    .optional()
    .refine((v) => !v || Types.ObjectId.isValid(v), 'Invalid owner ID.'),
  priority: z.enum(TASK_PRIORITIES).default('HIGH'),
  nextSpawnAt: z
    .string()
    .min(1, 'Next spawn date is required.')
    .refine((v) => !Number.isNaN(Date.parse(v)), 'Invalid next spawn date.'),
});

export async function GET() {
  try {
    await requireApiAuth();
    await connectDB();

    const rules = await RecurringComplianceRule.find()
      .populate('clientId', 'name')
      .populate('serviceCategoryId', 'name')
      .populate('defaultOwnerId', 'name')
      .sort({ nextSpawnAt: 1 })
      .lean();

    return NextResponse.json({
      items: rules.map((r) => ({
        id: String(r._id),
        name: r.name,
        clientName: (r.clientId as unknown as { name?: string } | null)?.name || 'All / Template',
        serviceName: (r.serviceCategoryId as unknown as { name?: string })?.name || 'General',
        cadence: r.cadence,
        leadTimeDays: r.leadTimeDays,
        defaultOwnerName:
          (r.defaultOwnerId as unknown as { name?: string } | null)?.name || 'Open Pool',
        priority: r.priority,
        nextSpawnAt: r.nextSpawnAt,
        isActive: r.isActive,
      })),
    });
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
      nextSpawnAt: new Date(parsed.data.nextSpawnAt),
      isActive: true,
    });

    return NextResponse.json({ id: String(rule._id) }, { status: 201 });
  } catch (err) {
    return handleApiError(err);
  }
}
