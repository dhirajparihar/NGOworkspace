import { NextRequest, NextResponse } from 'next/server';
import { Types } from 'mongoose';
import { connectDB } from '@/lib/db';
import { ServiceCategory } from '@/models';
import { requireApiAuth, handleApiError, ApiError } from '@/lib/auth/api-guard';
import { updateServiceSchema } from '@/lib/validation/service';

export async function PATCH(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    await requireApiAuth();
    const { id } = await params;
    if (!Types.ObjectId.isValid(id)) {
      throw new ApiError(400, 'INVALID_ID', 'Invalid service ID.');
    }

    const body = await req.json();
    const parsed = updateServiceSchema.safeParse(body);
    if (!parsed.success) {
      throw new ApiError(
        400,
        'VALIDATION_ERROR',
        parsed.error.issues[0]?.message || 'Invalid service update.'
      );
    }

    await connectDB();
    const service = await ServiceCategory.findById(id);
    if (!service) throw new ApiError(404, 'SERVICE_NOT_FOUND', 'Service not found.');

    if (parsed.data.name !== undefined && parsed.data.name !== service.name) {
      const escapedName = parsed.data.name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
      const duplicate = await ServiceCategory.findOne({
        _id: { $ne: service._id },
        name: new RegExp(`^${escapedName}$`, 'i'),
      }).lean();
      if (duplicate) {
        throw new ApiError(409, 'SERVICE_EXISTS', 'A service with this name already exists.');
      }
      service.name = parsed.data.name;
    }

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

    if (parsed.data.price !== undefined) service.price = parsed.data.price;
    if (parsed.data.durationDays !== undefined) service.durationDays = parsed.data.durationDays;
    if (parsed.data.requiredDocuments !== undefined) {
      service.requiredDocuments = parsed.data.requiredDocuments;
    }
    if (parsed.data.defaultChecklistSteps !== undefined) {
      service.defaultChecklistSteps = parsed.data.defaultChecklistSteps;
    }
    if (parsed.data.isActive !== undefined) service.isActive = parsed.data.isActive;

    await service.save();

    return NextResponse.json({
      ok: true,
      service: {
        id: String(service._id),
        name: service.name,
        price: service.price ?? null,
        durationDays: service.durationDays ?? null,
        requiredDocuments: service.requiredDocuments || [],
        defaultChecklistSteps: service.defaultChecklistSteps || [],
        sortOrder: service.sortOrder,
        isActive: service.isActive,
      },
    });
  } catch (err) {
    return handleApiError(err);
  }
}
