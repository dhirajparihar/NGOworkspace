import { NextRequest, NextResponse } from 'next/server';
import { connectDB } from '@/lib/db';
import { Client, Task } from '@/models';
import { requireApiAuth, handleApiError, ApiError } from '@/lib/auth/api-guard';
import { createClientSchema } from '@/lib/validation/client';
import { generateOpaqueToken } from '@/lib/auth/tokens';

export async function GET(req: NextRequest) {
  try {
    await requireApiAuth();
    await connectDB();

    const sp = req.nextUrl.searchParams;
    const search = (sp.get('search') || '').trim();
    const orgType = sp.get('orgType') || 'all';
    const status = sp.get('status') || 'all';
    const sort = sp.get('sort') || 'name';
    const page = Math.max(1, Number(sp.get('page') || 1));
    const limit = Math.min(50, Math.max(1, Number(sp.get('limit') || 20)));

    const filter: Record<string, unknown> = {};
    if (orgType !== 'all') filter.orgType = orgType;
    if (status !== 'all') filter.status = status;
    if (search) {
      const regex = new RegExp(search.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'i');
      filter.$or = [
        { name: regex },
        { registrationNumber: regex },
        { contactPerson: regex },
        { email: regex },
      ];
    }

    const sortSpec: Record<string, 1 | -1> =
      sort === 'activity' ? { lastActivityAt: -1, name: 1 } : { name: 1 };

    const [total, clients] = await Promise.all([
      Client.countDocuments(filter),
      Client.find(filter)
        .sort(sortSpec)
        .skip((page - 1) * limit)
        .limit(limit)
        .lean(),
    ]);

    const clientIds = clients.map((c) => c._id);
    const counts = await Task.aggregate([
      { $match: { clientId: { $in: clientIds }, status: { $ne: 'ARCHIVED' } } },
      {
        $group: {
          _id: '$clientId',
          activeTasks: {
            $sum: { $cond: [{ $ne: ['$status', 'COMPLETED'] }, 1, 0] },
          },
          completedTasks: {
            $sum: { $cond: [{ $eq: ['$status', 'COMPLETED'] }, 1, 0] },
          },
        },
      },
    ]);

    const countMap = new Map(
      counts.map((c) => [
        String(c._id),
        { activeTasks: c.activeTasks as number, completedTasks: c.completedTasks as number },
      ])
    );

    const items = clients.map((c) => {
      const stats = countMap.get(String(c._id)) ?? { activeTasks: 0, completedTasks: 0 };
      return {
        id: String(c._id),
        name: c.name,
        orgType: c.orgType,
        registrationNumber: c.registrationNumber,
        contactPerson: c.contactPerson,
        phone: c.phone,
        email: c.email,
        address: c.address,
        notes: c.notes,
        status: c.status,
        portalEnabled: c.portalEnabled,
        lastActivityAt: c.lastActivityAt,
        activeTasks: stats.activeTasks,
        completedTasks: stats.completedTasks,
      };
    });

    if (sort === 'active') {
      items.sort((a, b) => b.activeTasks - a.activeTasks || a.name.localeCompare(b.name));
    }

    return NextResponse.json({
      items,
      total,
      page,
      limit,
      totalPages: Math.max(1, Math.ceil(total / limit)),
    });
  } catch (err) {
    return handleApiError(err);
  }
}

export async function POST(req: NextRequest) {
  try {
    const auth = await requireApiAuth();
    const body = await req.json();
    const parsed = createClientSchema.safeParse(body);
    if (!parsed.success) {
      throw new ApiError(
        400,
        'VALIDATION_ERROR',
        parsed.error.issues[0]?.message || 'Invalid client payload.'
      );
    }

    await connectDB();
    const escapedName = parsed.data.name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    const duplicate = await Client.findOne({
      name: new RegExp(`^${escapedName}$`, 'i'),
    }).lean();
    if (duplicate) {
      throw new ApiError(
        409,
        'DUPLICATE_CLIENT',
        `A client named "${duplicate.name}" already exists.`
      );
    }

    const portalToken = generateOpaqueToken(18);
    const client = await Client.create({
      ...parsed.data,
      portalToken,
      portalEnabled: true,
      status: 'ACTIVE',
      lastActivityAt: new Date(),
    });

    return NextResponse.json(
      {
        client: {
          id: String(client._id),
          name: client.name,
          orgType: client.orgType,
          registrationNumber: client.registrationNumber,
          contactPerson: client.contactPerson,
          phone: client.phone,
          email: client.email,
          address: client.address,
          notes: client.notes,
          status: client.status,
          ...(auth.user.role === 'ADMIN' ? { portalToken: client.portalToken } : {}),
          portalEnabled: client.portalEnabled,
        },
      },
      { status: 201 }
    );
  } catch (err) {
    return handleApiError(err);
  }
}
