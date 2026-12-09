import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import mongoose from 'mongoose';
import { MongoMemoryReplSet } from 'mongodb-memory-server';
import { ServiceCategory } from '@/models';
import { reorderServiceCatalog } from '@/lib/services/service-catalog-service';

let replset: MongoMemoryReplSet;

beforeAll(async () => {
  replset = await MongoMemoryReplSet.create({ replSet: { count: 1 } });
  process.env.MONGODB_URI = replset.getUri();
  await mongoose.connect(replset.getUri());
});

afterAll(async () => {
  await mongoose.disconnect();
  if (replset) await replset.stop();
});

describe('Service Catalog Reordering', () => {
  it('updates sortOrder in a single batch while preserving unreferenced services safely', async () => {
    const [s1, s2, s3, s4] = await ServiceCategory.create([
      { name: 'Trust RC', sortOrder: 1 },
      { name: 'Permanent 12A', sortOrder: 2 },
      { name: '80G', sortOrder: 3 },
      { name: 'FCRA', sortOrder: 4 },
    ]);

    // Move FCRA -> #1, 80G -> #2, Trust RC -> #3 (with s2 appended after cleanly)
    const result = await reorderServiceCatalog([
      String(s4._id),
      String(s3._id),
      String(s1._id),
    ]);

    expect(result.orderedIds).toEqual([
      String(s4._id),
      String(s3._id),
      String(s1._id),
      String(s2._id),
    ]);

    const sorted = await ServiceCategory.find({}).sort({ sortOrder: 1 }).lean();
    expect(sorted.map((s) => ({ name: s.name, sortOrder: s.sortOrder }))).toEqual([
      { name: 'FCRA', sortOrder: 1 },
      { name: '80G', sortOrder: 2 },
      { name: 'Trust RC', sortOrder: 3 },
      { name: 'Permanent 12A', sortOrder: 4 },
    ]);

    await expect(reorderServiceCatalog(['not-an-object-id'])).rejects.toMatchObject({
      status: 400,
      code: 'INVALID_ID',
    });
  });
});
