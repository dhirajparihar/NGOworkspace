import { NextRequest, NextResponse } from 'next/server';
import { requireApiAuth, handleApiError } from '@/lib/auth/api-guard';
import { connectDB } from '@/lib/db';
import { Client, Quotation, ServiceCategory, Task } from '@/models';
import { escapeRegex } from '@/lib/utils';

export async function GET(req: NextRequest) {
  try {
    await requireApiAuth();
    const raw = (req.nextUrl.searchParams.get('q') || '').trim().slice(0, 80);
    if (raw.length < 2) {
      return NextResponse.json({ clients: [], tasks: [], quotations: [] });
    }

    await connectDB();

    const regex = new RegExp(escapeRegex(raw), 'i');
    const digits = raw.replace(/\D/g, '');
    const phoneDigitsRegex =
      digits.length >= 3 ? new RegExp(digits.split('').map(escapeRegex).join('\\D*')) : null;

    const clientOr: Record<string, unknown>[] = [
      { name: regex },
      { contactPerson: regex },
      { phone: regex },
      { registrationNumber: regex },
      { city: regex },
    ];
    if (phoneDigitsRegex) {
      clientOr.push({ phone: phoneDigitsRegex });
    }

    const [matchingClients, matchingServices] = await Promise.all([
      Client.find({ $or: clientOr })
        .select('_id name contactPerson clientType phone city registrationNumber status')
        .sort({ lastActivityAt: -1, name: 1 })
        .limit(8)
        .lean(),
      ServiceCategory.find({ name: regex }).select('_id').limit(15).lean(),
    ]);

    const matchedClientIds = matchingClients.map((c) => c._id);
    const matchedServiceIds = matchingServices.map((s) => s._id);

    const taskOr: Record<string, unknown>[] = [{ code: regex }];
    if (matchedClientIds.length > 0) taskOr.push({ clientId: { $in: matchedClientIds } });
    if (matchedServiceIds.length > 0) taskOr.push({ serviceCategoryId: { $in: matchedServiceIds } });

    const quoteOr: Record<string, unknown>[] = [{ code: regex }, { title: regex }];
    if (matchedClientIds.length > 0) quoteOr.push({ clientId: { $in: matchedClientIds } });

    const [matchingTasks, matchingQuotations] = await Promise.all([
      Task.find({ status: { $ne: 'ARCHIVED' }, $or: taskOr })
        .select('_id code status clientId serviceCategoryId lastUpdatedAt')
        .populate('clientId', 'name contactPerson')
        .populate('serviceCategoryId', 'name')
        .sort({ lastUpdatedAt: -1 })
        .limit(6)
        .lean(),
      Quotation.find({ $or: quoteOr })
        .select('_id code title status clientId totalAmount updatedAt')
        .populate('clientId', 'name contactPerson')
        .sort({ updatedAt: -1 })
        .limit(5)
        .lean(),
    ]);

    return NextResponse.json({
      clients: matchingClients.slice(0, 6).map((c) => ({
        id: String(c._id),
        title: c.clientType === 'LEAD' ? c.contactPerson || c.name || c.phone : c.name || c.contactPerson,
        subtitle: [
          c.clientType === 'LEAD' ? c.name : c.contactPerson,
          c.phone,
          c.city,
          c.registrationNumber,
        ]
          .filter(Boolean)
          .join(' · '),
        clientType: c.clientType || 'CLIENT',
      })),
      tasks: matchingTasks.map((t) => {
        const c = t.clientId as unknown as { name?: string; contactPerson?: string } | null;
        const s = t.serviceCategoryId as unknown as { name?: string } | null;
        return {
          id: String(t._id),
          code: t.code,
          serviceName: s?.name || 'Deliverable',
          clientName: c?.name || c?.contactPerson || 'Client',
          status: t.status,
        };
      }),
      quotations: matchingQuotations.map((q) => {
        const c = q.clientId as unknown as { name?: string; contactPerson?: string } | null;
        return {
          id: String(q._id),
          code: q.code,
          title: q.title,
          clientName: c?.name || c?.contactPerson || 'Client',
          totalAmount: q.totalAmount,
          status: q.status,
        };
      }),
    });
  } catch (err) {
    return handleApiError(err);
  }
}
