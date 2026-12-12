import { NextRequest, NextResponse } from 'next/server';
import { connectDB } from '@/lib/db';
import { ServiceCategory, Task } from '@/models';
import { requireApiAuth, handleApiError, ApiError } from '@/lib/auth/api-guard';
import { getEffectiveServiceFees, resolveServiceFeePayload } from '@/lib/services/service-fees';
import { createServiceSchema } from '@/lib/validation/service';

export async function GET(req: NextRequest) {
  try {
    await requireApiAuth();
    await connectDB();

    const includeInactive = req.nextUrl.searchParams.get('all') === '1';
    const [services, taskStats] = await Promise.all([
      ServiceCategory.find(includeInactive ? {} : { isActive: true })
        .sort({ sortOrder: 1, name: 1 })
        .lean(),
      Task.aggregate([
        { $match: { status: { $ne: 'ARCHIVED' } } },
        {
          $group: {
            _id: '$serviceCategoryId',
            activeTasks: { $sum: { $cond: [{ $ne: ['$status', 'COMPLETED'] }, 1, 0] } },
            totalTasks: { $sum: 1 },
          },
        },
      ]),
    ]);

    const statMap = new Map(
      taskStats.map((s) => [
        String(s._id),
        { activeTasks: s.activeTasks as number, totalTasks: s.totalTasks as number },
      ])
    );

    return NextResponse.json({
      items: services.map((s) => {
        const st = statMap.get(String(s._id)) ?? { activeTasks: 0, totalTasks: 0 };
        return {
          id: String(s._id),
          name: s.name,
          price: s.price ?? null,
          feeStructure: getEffectiveServiceFees(s),
          durationDays: s.durationDays ?? null,
          requiredDocuments: s.requiredDocuments || [],
          defaultChecklistSteps: s.defaultChecklistSteps || [],
          sortOrder: s.sortOrder,
          isActive: s.isActive,
          activeTasks: st.activeTasks,
          totalTasks: st.totalTasks,
        };
      }),
    });
  } catch (err) {
    return handleApiError(err);
  }
}

export async function POST(req: NextRequest) {
  try {
    await requireApiAuth({ role: 'ADMIN' });
    const body = await req.json();
    const parsed = createServiceSchema.safeParse(body);
    if (!parsed.success) {
      throw new ApiError(
        400,
        'VALIDATION_ERROR',
        parsed.error.issues[0]?.message || 'Invalid service payload.'
      );
    }

    await connectDB();
    const escapedName = parsed.data.name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    const exists = await ServiceCategory.findOne({
      name: new RegExp(`^${escapedName}$`, 'i'),
    }).lean();
    if (exists) {
      throw new ApiError(409, 'SERVICE_EXISTS', 'A service with this name already exists.');
    }

    const last = await ServiceCategory.findOne().sort({ sortOrder: -1 }).lean();
    const resolvedFees = resolveServiceFeePayload({
      feeStructure: parsed.data.feeStructure,
      price: parsed.data.price,
    });
    const created = await ServiceCategory.create({
      name: parsed.data.name,
      price: resolvedFees.price,
      feeStructure: resolvedFees.feeStructure,
      durationDays: parsed.data.durationDays ?? null,
      requiredDocuments: parsed.data.requiredDocuments,
      defaultChecklistSteps: parsed.data.defaultChecklistSteps,
      sortOrder: (last?.sortOrder || 0) + 1,
      isActive: true,
    });

    return NextResponse.json(
      {
        service: {
          id: String(created._id),
          name: created.name,
          price: created.price ?? null,
          feeStructure: getEffectiveServiceFees(created),
          durationDays: created.durationDays ?? null,
          requiredDocuments: created.requiredDocuments || [],
          defaultChecklistSteps: created.defaultChecklistSteps || [],
          sortOrder: created.sortOrder,
          isActive: created.isActive,
          activeTasks: 0,
          totalTasks: 0,
        },
      },
      { status: 201 }
    );
  } catch (err) {
    return handleApiError(err);
  }
}
