import { NextRequest, NextResponse } from 'next/server';
import { Types } from 'mongoose';
import { connectDB } from '@/lib/db';
import { Client, Task } from '@/models';
import { ApiError, handleApiError, requireApiAuth } from '@/lib/auth/api-guard';
import { decryptClientCredentials } from '@/lib/auth/credentials-crypto';
import { extractClientContacts } from '@/lib/clients/contact-helpers';
import { formatClientsCsv } from '@/lib/utils/client-csv';

export async function POST(req: NextRequest) {
  try {
    await requireApiAuth();
    const body = await req.json().catch(() => ({}));
    const rawIds: unknown[] = Array.isArray(body?.ids) ? body.ids : [];
    const validIds = rawIds
      .filter((id): id is string => typeof id === 'string' && Types.ObjectId.isValid(id))
      .map((id) => new Types.ObjectId(id));

    if (rawIds.length > 0 && validIds.length === 0) {
      throw new ApiError(400, 'INVALID_IDS', 'No valid client IDs provided.');
    }

    await connectDB();

    const filter = validIds.length > 0 ? { _id: { $in: validIds } } : {};
    const [clients, taskAgg] = await Promise.all([
      Client.find(filter).lean(),
      Task.aggregate([
        {
          $match: {
            ...(validIds.length > 0 ? { clientId: { $in: validIds } } : {}),
            status: { $ne: 'ARCHIVED' },
          },
        },
        {
          $group: {
            _id: '$clientId',
            activeTasks: { $sum: { $cond: [{ $ne: ['$status', 'COMPLETED'] }, 1, 0] } },
            completedTasks: { $sum: { $cond: [{ $eq: ['$status', 'COMPLETED'] }, 1, 0] } },
          },
        },
      ]),
    ]);

    const statsMap = new Map(
      taskAgg.map((t) => [
        String(t._id),
        { activeTasks: t.activeTasks as number, completedTasks: t.completedTasks as number },
      ])
    );

    // Preserve requested filter/sort order when ids are passed
    const clientMap = new Map(clients.map((c) => [String(c._id), c]));
    const orderedClients =
      validIds.length > 0
        ? validIds
            .map((oid) => clientMap.get(String(oid)))
            .filter((c): c is NonNullable<typeof c> => Boolean(c))
        : clients;

    const csv = formatClientsCsv(
      orderedClients.map((c) => {
        const stats = statsMap.get(String(c._id)) ?? { activeTasks: 0, completedTasks: 0 };
        return {
          name: c.name,
          clientType: c.clientType || 'CLIENT',
          orgType: c.orgType,
          city: c.city || '',
          registrationNumber: c.registrationNumber || '',
          organizationRegDate: c.organizationRegDate
            ? new Date(c.organizationRegDate).toISOString()
            : null,
          leadFollowUpDate: c.leadFollowUpDate
            ? new Date(c.leadFollowUpDate).toISOString()
            : null,
          contactPerson: c.contactPerson || '',
          phone: c.phone || '',
          contacts: extractClientContacts(c),
          email: c.email || '',
          credentials: decryptClientCredentials(c),
          notes: c.notes || '',
          status: c.status,
          activeTasks: stats.activeTasks,
          completedTasks: stats.completedTasks,
        };
      })
    );

    return new NextResponse(csv, {
      status: 200,
      headers: {
        'Content-Type': 'text/csv; charset=utf-8',
        'Cache-Control': 'no-store',
      },
    });
  } catch (err) {
    return handleApiError(err);
  }
}
