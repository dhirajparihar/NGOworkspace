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
import {
  extractClientContacts,
  sanitizeClientContacts,
  syncLegacyContactFields,
} from '@/lib/clients/contact-helpers';
import { assertNoDuplicateClient } from '@/lib/services/client-duplicate-service';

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
          { phone: regex },
          { 'contacts.name': regex },
          { 'contacts.role': regex },
          { 'contacts.phones.number': regex },
          { email: regex },
          { city: regex },
        ],
      });
    }
    const filter = andClauses.length > 0 ? { $and: andClauses } : {};

    let total = 0;
    let clients: Array<Record<string, unknown>> = [];
    const countMap = new Map<string, { activeTasks: number; completedTasks: number }>();

    if (sort === 'active') {
      const [aggResult] = await Client.aggregate([
        { $match: filter },
        {
          $lookup: {
            from: 'tasks',
            let: { cid: '$_id' },
            pipeline: [
              { $match: { $expr: { $eq: ['$clientId', '$$cid'] }, status: { $ne: 'ARCHIVED' } } },
              {
                $group: {
                  _id: null,
                  activeTasks: { $sum: { $cond: [{ $ne: ['$status', 'COMPLETED'] }, 1, 0] } },
                  completedTasks: { $sum: { $cond: [{ $eq: ['$status', 'COMPLETED'] }, 1, 0] } },
                },
              },
            ],
            as: 'taskStats',
          },
        },
        {
          $addFields: {
            activeTasks: { $ifNull: [{ $arrayElemAt: ['$taskStats.activeTasks', 0] }, 0] },
            completedTasks: { $ifNull: [{ $arrayElemAt: ['$taskStats.completedTasks', 0] }, 0] },
          },
        },
        { $project: { taskStats: 0 } },
        { $sort: { activeTasks: -1, name: 1 } },
        {
          $facet: {
            meta: [{ $count: 'total' }],
            items: [{ $skip: (page - 1) * limit }, { $limit: limit }],
          },
        },
      ]);
      total = aggResult?.meta?.[0]?.total ?? 0;
      clients = aggResult?.items || [];
      for (const c of clients) {
        countMap.set(String(c._id), {
          activeTasks: Number(c.activeTasks ?? 0),
          completedTasks: Number(c.completedTasks ?? 0),
        });
      }
    } else {
      const sortSpec: Record<string, 1 | -1> =
        sort === 'activity'
          ? { lastActivityAt: -1, name: 1 }
          : sort === 'regDate'
            ? { organizationRegDate: -1, name: 1 }
            : { name: 1 };

      const [docTotal, docList] = await Promise.all([
        Client.countDocuments(filter),
        Client.find(filter)
          .sort(sortSpec)
          .skip((page - 1) * limit)
          .limit(limit)
          .lean(),
      ]);
      total = docTotal;
      clients = docList as Array<Record<string, unknown>>;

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

      for (const c of counts) {
        countMap.set(String(c._id), {
          activeTasks: c.activeTasks as number,
          completedTasks: c.completedTasks as number,
        });
      }
    }

    const items = clients.map((c) => {
      const stats = countMap.get(String(c._id)) ?? { activeTasks: 0, completedTasks: 0 };
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      const decryptedCreds = decryptClientCredentials(c as any);
      return {
        id: String(c._id),
        name: c.name as string,
        clientType: (c.clientType as string) || 'CLIENT',
        orgType: (c.orgType as string | null) ?? null,
        registrationNumber: c.registrationNumber as string,
        organizationRegDate: c.organizationRegDate
          ? new Date(c.organizationRegDate as string | Date).toISOString()
          : null,
        leadFollowUpDate: c.leadFollowUpDate
          ? new Date(c.leadFollowUpDate as string | Date).toISOString()
          : null,
        leadStage: (c.leadStage as string) || 'NEW',
        leadOwnerId: c.leadOwnerId ? String(c.leadOwnerId) : null,
        interestedServices: Array.isArray(c.interestedServices)
          ? (c.interestedServices as string[])
          : [],
        contactPerson: c.contactPerson as string,
        phone: c.phone as string,
        // eslint-disable-next-line @typescript-eslint/no-explicit-any
        contacts: extractClientContacts(c as any),
        email: c.email as string,
        city: (c.city as string) || '',
        credentialId: decryptedCreds[0]?.credentialId || '',
        credentialPassword: decryptedCreds[0]?.credentialPassword || '',
        credentials: decryptedCreds,
        notes: c.notes as string,
        status: c.status as string,
        lastActivityAt: c.lastActivityAt,
        activeTasks: stats.activeTasks,
        completedTasks: stats.completedTasks,
      };
    });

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
    const {
      organizationRegDate,
      leadFollowUpDate,
      leadOwnerId,
      interestedServices,
      credentialId,
      credentialPassword,
      credentials,
      contacts: rawContacts,
      contactPerson: rawContactPerson,
      phone: rawPhone,
      ...rest
    } = parsed.data;

    const normalizedContacts =
      rawContacts !== undefined
        ? sanitizeClientContacts(rawContacts)
        : extractClientContacts({ contactPerson: rawContactPerson, phone: rawPhone });
    const syncedLegacy = syncLegacyContactFields(normalizedContacts, {
      contactPerson: rawContactPerson,
      phone: rawPhone,
    });

    const resolvedName = (parsed.data.name || syncedLegacy.contactPerson || '').trim();

    await assertNoDuplicateClient({
      name: resolvedName,
      phone: syncedLegacy.phone,
      contacts: normalizedContacts,
      isUnnamedLead: parsed.data.clientType === 'LEAD' && !parsed.data.name,
    });

    if (!legacyPortalIndexDropped) {
      await Client.collection.dropIndex('portalToken_1').catch(() => {});
      legacyPortalIndexDropped = true;
    }

    const normalizedInput =
      credentials && credentials.length > 0
        ? credentials
        : credentialId || credentialPassword
          ? [{ portal: 'Primary Portal', credentialId, credentialPassword }]
          : [];
    const encryptedCredentials = encryptCredentialList(normalizedInput);

    const primaryEncrypted = encryptedCredentials[0];
    const resolvedOrgType =
      parsed.data.orgType !== undefined
        ? parsed.data.orgType
        : parsed.data.clientType === 'LEAD'
          ? null
          : 'TRUST';
    const client = await Client.create({
      ...rest,
      name: resolvedName,
      contactPerson: syncedLegacy.contactPerson,
      phone: syncedLegacy.phone,
      contacts: normalizedContacts,
      orgType: resolvedOrgType,
      organizationRegDate: parseOptionalUtcDate(organizationRegDate),
      leadFollowUpDate: parseOptionalUtcDate(leadFollowUpDate),
      leadOwnerId: leadOwnerId ? leadOwnerId : null,
      interestedServices: Array.isArray(interestedServices) ? interestedServices : [],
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
          leadStage: client.leadStage || 'NEW',
          leadOwnerId: client.leadOwnerId ? String(client.leadOwnerId) : null,
          interestedServices: client.interestedServices || [],
          contactPerson: client.contactPerson,
          phone: client.phone,
          contacts: extractClientContacts(client),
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
