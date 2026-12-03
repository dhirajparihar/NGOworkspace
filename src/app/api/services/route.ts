import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { connectDB } from '@/lib/db';
import { ServiceCategory } from '@/models';
import { requireApiAuth, handleApiError, ApiError } from '@/lib/auth/api-guard';

const createServiceSchema = z.object({
  name: z.string().trim().min(2, 'Service name is required.'),
  defaultChecklistSteps: z.array(z.string().trim().min(1)).optional().default([]),
});

export async function GET() {
  try {
    await requireApiAuth();
    await connectDB();
    const services = await ServiceCategory.find({ isActive: true })
      .sort({ sortOrder: 1, name: 1 })
      .lean();

    return NextResponse.json({
      items: services.map((s) => ({
        id: String(s._id),
        name: s.name,
        defaultChecklistSteps: s.defaultChecklistSteps || [],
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
    const parsed = createServiceSchema.safeParse(body);
    if (!parsed.success) {
      throw new ApiError(
        400,
        'VALIDATION_ERROR',
        parsed.error.issues[0]?.message || 'Invalid service name.'
      );
    }

    await connectDB();
    const exists = await ServiceCategory.findOne({ name: parsed.data.name }).lean();
    if (exists) {
      throw new ApiError(409, 'SERVICE_EXISTS', 'A service with this name already exists.');
    }

    const last = await ServiceCategory.findOne().sort({ sortOrder: -1 }).lean();
    const created = await ServiceCategory.create({
      name: parsed.data.name,
      sortOrder: (last?.sortOrder || 0) + 1,
      isActive: true,
      defaultChecklistSteps: parsed.data.defaultChecklistSteps,
    });

    return NextResponse.json(
      {
        service: {
          id: String(created._id),
          name: created.name,
          sortOrder: created.sortOrder,
          isActive: created.isActive,
          defaultChecklistSteps: created.defaultChecklistSteps,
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
