import { Types } from 'mongoose';
import { withTransaction } from '@/lib/db';
import { ServiceCategory } from '@/models';
import { ApiError } from '@/lib/auth/api-guard';

export async function reorderServiceCatalog(
  orderedIds: string[]
): Promise<{ orderedIds: string[] }> {
  if (orderedIds.some((id) => !Types.ObjectId.isValid(id))) {
    throw new ApiError(400, 'INVALID_ID', 'One or more service IDs are invalid.');
  }

  return withTransaction(async (session) => {
    const existing = await ServiceCategory.find({})
      .sort({ sortOrder: 1, name: 1 })
      .select('_id sortOrder')
      .session(session)
      .lean();

    if (existing.length === 0) {
      return { orderedIds: [] };
    }

    const existingSet = new Set(existing.map((doc) => String(doc._id)));
    const validOrdered = orderedIds.filter((id) => existingSet.has(id));
    if (validOrdered.length === 0) {
      throw new ApiError(404, 'SERVICE_NOT_FOUND', 'No matching services found to reorder.');
    }

    const placedSet = new Set(validOrdered);
    const remaining = existing
      .map((doc) => String(doc._id))
      .filter((id) => !placedSet.has(id));

    const finalOrder = [...validOrdered, ...remaining];

    await ServiceCategory.bulkWrite(
      finalOrder.map((id, idx) => ({
        updateOne: {
          filter: { _id: new Types.ObjectId(id) },
          update: { $set: { sortOrder: idx + 1 } },
        },
      })),
      { session: session ?? undefined }
    );

    return { orderedIds: finalOrder };
  });
}
