import { NextRequest, NextResponse } from 'next/server';
import { connectDB } from '@/lib/db';
import { Task } from '@/models';
import { requireApiAuth, handleApiError, ApiError } from '@/lib/auth/api-guard';
import { createTaskSchema } from '@/lib/validation/task';
import { createTaskRecord, formatTasksCsv } from '@/lib/services/task-service';

export async function GET(req: NextRequest) {
  try {
    const { user } = await requireApiAuth();
    await connectDB();

    const sp = req.nextUrl.searchParams;
    const scope = sp.get('scope') || 'all';
    const format = sp.get('format') || 'json';

    const query: Record<string, unknown> = { status: { $ne: 'ARCHIVED' } };

    if (user.role === 'EMPLOYEE') {
      if (scope === 'mine') {
        query.currentOwnerId = user.id;
      } else if (scope === 'pool') {
        query.currentOwnerId = null;
        query.status = { $in: ['AVAILABLE', 'RELEASED'] };
      } else {
        query.$or = [
          { currentOwnerId: user.id },
          { currentOwnerId: null, status: { $in: ['AVAILABLE', 'RELEASED'] } },
        ];
      }
    } else {
      if (scope === 'released') query.status = 'RELEASED';
      else if (scope === 'available') query.status = 'AVAILABLE';
      else if (scope === 'mine') query.currentOwnerId = user.id;
      else if (scope === 'in-progress') query.status = 'IN_PROGRESS';
    }

    const tasks = await Task.find(query)
      .populate('clientId', 'name')
      .populate('serviceCategoryId', 'name')
      .populate('currentOwnerId', 'name')
      .sort({ dueDate: 1 })
      .lean();

    const mapped = tasks.map((t) => ({
      id: String(t._id),
      code: t.code,
      title: t.title,
      clientId: String((t.clientId as unknown as { _id?: unknown })?._id || t.clientId),
      clientName: (t.clientId as unknown as { name?: string })?.name || 'NGO Client',
      serviceCategoryId: String(
        (t.serviceCategoryId as unknown as { _id?: unknown })?._id || t.serviceCategoryId
      ),
      serviceName: (t.serviceCategoryId as unknown as { name?: string })?.name || 'General',
      ownerId: t.currentOwnerId
        ? String((t.currentOwnerId as unknown as { _id?: unknown })?._id || t.currentOwnerId)
        : null,
      ownerName: (t.currentOwnerId as unknown as { name?: string } | null)?.name || null,
      status: t.status,
      priority: t.priority,
      progressPercent: t.progressPercent,
      dueDate: t.dueDate,
      lastUpdatedAt: t.lastUpdatedAt,
      latestHandoverNote: t.latestHandoverNote || null,
    }));

    if (format === 'csv') {
      const csv = formatTasksCsv(
        mapped.map((m) => ({
          ...m,
          ownerName: m.ownerName || 'Open Pool',
        }))
      );
      return new NextResponse(csv, {
        status: 200,
        headers: {
          'Content-Type': 'text/csv; charset=utf-8',
          'Content-Disposition': 'attachment; filename="ngo-workspace-tasks.csv"',
        },
      });
    }

    return NextResponse.json({ items: mapped });
  } catch (err) {
    return handleApiError(err);
  }
}

export async function POST(req: NextRequest) {
  try {
    const { user } = await requireApiAuth();
    const body = await req.json();
    const parsed = createTaskSchema.safeParse(body);
    if (!parsed.success) {
      throw new ApiError(
        400,
        'VALIDATION_ERROR',
        parsed.error.issues[0]?.message || 'Invalid task payload.'
      );
    }

    const created = await createTaskRecord(user, parsed.data);
    return NextResponse.json(
      {
        task: {
          id: String(created._id),
          code: created.code,
          title: created.title,
          status: created.status,
        },
      },
      { status: 201 }
    );
  } catch (err) {
    return handleApiError(err);
  }
}
