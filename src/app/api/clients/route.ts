import { NextRequest, NextResponse } from 'next/server';
import { connectDB } from '@/lib/db';
import { Client, Task } from '@/models';
import { requireApiAuth, handleApiError, ApiError } from '@/lib/auth/api-guard';
import { createClientSchema, parseOptionalUtcDate } from '@/lib/validation/client';
import {
  decryptClientCredentials,
  encryptCredentialList,
  encryptSecret,
} from '@/lib/auth/credentials-crypto';

let legacyPortalIndexDropped = false;

export async function GET(req: NextRequest) {
  try {
    await requireApiAuth();
    await connectDB();

    const sp = req.nextUrl.searchParams;
    const search = (sp.get('search') || '').trim();
    const clientType = sp.get('clientType') || 'all';
    const orgType = sp.get('orgType') || 'all';
    const city = (sp.get('city') || 'all').trim();
    const regMonth = sp.get('regMonth') || 'all';
    const status = sp.get('status') || 'all';
    const sort = sp.get('sort') || 'name';
    const rawPage = Number(sp.get('page'));
    const rawLimit = Number(sp.get('limit'));
    const page = Number.isFinite(rawPage) ? Math.max(1, Math.trunc(rawPage)) : 1;
    const limit = Number.isFinite(rawLimit) ? Math.min(50, Math.max(1, Math.trunc(rawLimit))) : 20;

    const andClauses: Record<string, unknown>[] = [];
    if (clientType === 'CLIENT') {
      andClauses.push({ $or: [{ clientType: 'CLIENT' }, { clientType: { $exists: false } }] });
    } else if (clientType === 'LEAD') {
      andClauses.push({ clientType: 'LEAD' });
    }
    if (orgType !== 'all') andClauses.push({ orgType });
    if (city && city !== 'all') andClauses.push({ city });
    if (status !== 'all') andClauses.push({ status });
    if (regMonth !== 'all') {
      const monthNum = Number(regMonth);
      if (Number.isInteger(monthNum) && monthNum >= 1 && monthNum <= 12) {
        andClauses.push({
          organizationRegDate: { $ne: null },
          $expr: {
            $eq: [{ $month: { date: '$organizationRegDate', timezone: 'UTC' } }, monthNum],
          },
        });
      }
    }
    if (search) {
      const regex = new RegExp(search.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'i');
      andClauses.push({
        $or: [
          { name: regex },
          { registrationNumber: regex },
          { contactPerson: regex },
          { email: regex },
          { city: regex },
        ],
      });
    }
    const filter = andClauses.length > 0 ? { $and: andClauses } : {};

    const sortSpec: Record<string, 1 | -1> =
      sort === 'activity'
        ? { lastActivityAt: -1, name: 1 }
        : sort === 'regDate'
          ? { organizationRegDate: -1, name: 1 }
          : { name: 1 };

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
      const decryptedCreds = decryptClientCredentials(c);
      return {
        id: String(c._id),
        name: c.name,
        clientType: c.clientType || 'CLIENT',
        orgType: c.orgType,
        registrationNumber: c.registrationNumber,
        organizationRegDate: c.organizationRegDate
          ? new Date(c.organizationRegDate).toISOString()
          : null,
        leadFollowUpDate: c.leadFollowUpDate ? new Date(c.leadFollowUpDate).toISOString() : null,
        contactPerson: c.contactPerson,
        phone: c.phone,
        email: c.email,
        city: c.city || '',
        credentialId: decryptedCreds[0]?.credentialId || '',
        credentialPassword: decryptedCreds[0]?.credentialPassword || '',
        credentials: decryptedCreds,
        notes: c.notes,
        status: c.status,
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
    await requireApiAuth();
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

    if (!legacyPortalIndexDropped) {
      await Client.collection.dropIndex('portalToken_1').catch(() => {});
      legacyPortalIndexDropped = true;
    }

    const {
      organizationRegDate,
      leadFollowUpDate,
      credentialId,
      credentialPassword,
      credentials,
      ...rest
    } = parsed.data;

    const normalizedInput =
      credentials && credentials.length > 0
        ? credentials
        : credentialId || credentialPassword
          ? [{ portal: 'Primary Portal', credentialId, credentialPassword }]
          : [];
    const encryptedCredentials = encryptCredentialList(normalizedInput);

    const primaryEncrypted = encryptedCredentials[0];
    const client = await Client.create({
      ...rest,
      organizationRegDate: parseOptionalUtcDate(organizationRegDate),
      leadFollowUpDate: parseOptionalUtcDate(leadFollowUpDate),
      credentialId: primaryEncrypted?.credentialId || credentialId,
      credentialPassword: primaryEncrypted?.credentialPassword || encryptSecret(credentialPassword),
      credentials: encryptedCredentials,
      status: 'ACTIVE',
      lastActivityAt: new Date(),
    });

    const decryptedCreds = decryptClientCredentials(client);

    return NextResponse.json(
      {
        client: {
          id: String(client._id),
          name: client.name,
          clientType: client.clientType || 'CLIENT',
          orgType: client.orgType,
          registrationNumber: client.registrationNumber,
          organizationRegDate: client.organizationRegDate
            ? client.organizationRegDate.toISOString()
            : null,
          leadFollowUpDate: client.leadFollowUpDate
            ? client.leadFollowUpDate.toISOString()
            : null,
          contactPerson: client.contactPerson,
          phone: client.phone,
          email: client.email,
          city: client.city || '',
          notes: client.notes,
          status: client.status,
          credentialId: decryptedCreds[0]?.credentialId || '',
          credentialPassword: decryptedCreds[0]?.credentialPassword || '',
          credentials: decryptedCreds,
        },
      },
      { status: 201 }
    );
  } catch (err) {
    return handleApiError(err);
  }
}
