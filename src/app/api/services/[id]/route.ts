import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { connectDB } from '@/lib/db';
import { ServiceCategory } from '@/models';
import { requireApiAuth, handleApiError, ApiError } from '@/lib/auth/api-guard';

const patchServiceSchema = z.object({
  name: z.string().trim().min(2).optional(),
  isActive: z.boolean().optional(),
  direction: z.enum(['UP', 'DOWN']).optional(),
  defaultChecklistSteps: z.array(z.string().trim().min(1)).optional(),
});

export async function PATCH(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    await requireApiAuth({ role: 'ADMIN' });
    const { id } = await params;
    const body = await req.json();
    const parsed = patchServiceSchema.safeParse(body);
    if (!parsed.success) {
      throw new ApiError(400, 'VALIDATION_ERROR', 'Invalid service update.');
    }

    await connectDB();
    const service = await ServiceCategory.findById(id);
    if (!service) throw new ApiError(404, 'SERVICE_NOT_FOUND', 'Service not found.');

    if (parsed.data.direction) {
      const sibling = await ServiceCategory.findOne({
        sortOrder:
          parsed.data.direction === 'UP'
            ? { $lt: service.sortOrder }
            : { $gt: service.sortOrder },
      }).sort({ sortOrder: parsed.data.direction === 'UP' ? -1 : 1 });

      if (sibling) {
        const tmp = service.sortOrder;
        service.sortOrder = sibling.sortOrder;
        sibling.sortOrder = tmp;
        await sibling.save();
      }
    }

    if (parsed.data.name !== undefined) service.name = parsed.data.name;
    if (parsed.data.isActive !== undefined) service.isActive = parsed.data.isActive;
    if (parsed.data.defaultChecklistSteps !== undefined) {
      service.defaultChecklistSteps = parsed.data.defaultChecklistSteps;
    }

    await service.save();
    return NextResponse.json({ ok: true });
  } catch (err) {
    return handleApiError(err);
  }
}
