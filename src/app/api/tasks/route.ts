import { NextRequest, NextResponse } from 'next/server';
import { connectDB } from '@/lib/db';
import { ServiceCategory, Task } from '@/models';
import { requireApiAuth, handleApiError, ApiError } from '@/lib/auth/api-guard';
import { createBatchTasksSchema, createTaskSchema } from '@/lib/validation/task';
import {
  createBatchTaskRecords,
  createTaskRecord,
  formatTasksCsv,
} from '@/lib/services/task-service';
import {
  TASK_LIST_PROJECTION,
  buildTaskListFilter,
} from '@/lib/services/task-view-service';
import {
  getDueUrgency,
  getIstTodayKey,
  parseTaskSort,
  sortTasks,
  toIstDateKey,
} from '@/lib/tasks/task-workspace-helpers';

export async function GET(req: NextRequest) {
  try {
    const { user } = await requireApiAuth();
    await connectDB();

    const sp = req.nextUrl.searchParams;
    const scope = sp.get('scope') || 'all';
    const format = sp.get('format') || 'json';
    const includeOlderCompleted = sp.get('completed') === 'all';
    const ownerFilter = sp.get('owner') || 'all';
    const serviceFilter = sp.get('service') || 'all';
    const search = (sp.get('q') || '').trim().toLowerCase();
    const sortBy = parseTaskSort(sp.get('sort') || undefined);

    const { query: baseListQuery, cutoff } = buildTaskListFilter(includeOlderCompleted);
    let query: Record<string, unknown> = baseListQuery;

    if (scope === 'released') query = { status: 'RELEASED' };
    else if (scope === 'available') query = { status: 'AVAILABLE' };
    else if (scope === 'mine') query = { status: { $ne: 'ARCHIVED' }, currentOwnerId: user.id };
    else if (scope === 'pool') {
      query = { currentOwnerId: null, status: { $in: ['AVAILABLE', 'RELEASED'] } };
    } else if (scope === 'in-progress') query = { status: 'IN_PROGRESS' };
    else if (scope === 'awaiting-client') query = { status: 'AWAITING_CLIENT' };
    else if (scope === 'overdue') {
      query = { status: { $nin: ['COMPLETED', 'ARCHIVED'] }, dueDate: { $lt: new Date() } };
    }

    const [tasks, hiddenCompletedCount] = await Promise.all([
      Task.find(query)
        .select(TASK_LIST_PROJECTION)
        .populate('clientId', 'name')
        .populate('serviceCategoryId', 'name')
        .populate('currentOwnerId', 'name')
        .sort({ dueDate: 1 })
        .lean(),
      scope === 'all' && !includeOlderCompleted
        ? Task.countDocuments({ status: 'COMPLETED', lastUpdatedAt: { $lt: cutoff } })
        : Promise.resolve(0),
    ]);

    const nowMs = Date.now();
    const todayKey = getIstTodayKey(nowMs);

    const mapped = tasks.map((t) => ({
      id: String(t._id),
      code: t.code,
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
      dueDate: t.dueDate.toISOString(),
      lastUpdatedAt: t.lastUpdatedAt.toISOString(),
      latestHandoverNote: t.latestHandoverNote || null,
    }));

    const filteredMapped = mapped.filter((t) => {
      if (scope === 'overdue' && getDueUrgency(t.dueDate, t.status, nowMs).tone !== 'overdue') {
        return false;
      }
      if (
        scope === 'due-today' &&
        (t.ownerId !== user.id || toIstDateKey(t.dueDate) !== todayKey)
      ) {
        return false;
      }
      if (ownerFilter === 'pool' && t.ownerId !== null) return false;
      if (ownerFilter !== 'all' && ownerFilter !== 'pool' && t.ownerId !== ownerFilter) {
        return false;
      }
      if (serviceFilter !== 'all' && t.serviceCategoryId !== serviceFilter) {
        return false;
      }
      if (search) {
        const hay =
          `${t.code} ${t.clientName} ${t.serviceName} ${t.ownerName || ''}`.toLowerCase();
        if (!hay.includes(search)) return false;
      }
      return true;
    });

    const sortedMapped = sortTasks(filteredMapped, sortBy);

    if (format === 'csv') {
      const csv = formatTasksCsv(
        sortedMapped.map((m) => ({
          ...m,
          ownerName: m.ownerName || 'Open Pool',
          latestHandoverNote: m.latestHandoverNote
            ? `${m.latestHandoverNote.authorName}: ${m.latestHandoverNote.note}`
            : '',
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

    return NextResponse.json({ items: sortedMapped, hiddenCompletedCount });
  } catch (err) {
    return handleApiError(err);
  }
}

export async function POST(req: NextRequest) {
  try {
    const { user } = await requireApiAuth();
    const body = await req.json();

    if (Array.isArray(body?.items)) {
      const parsed = createBatchTasksSchema.safeParse(body);
      if (!parsed.success) {
        throw new ApiError(
          400,
          'VALIDATION_ERROR',
          parsed.error.issues[0]?.message || 'Invalid batch task payload.'
        );
      }

      const createdList = await createBatchTaskRecords(user, parsed.data);
      const svcs = await ServiceCategory.find({
        _id: { $in: createdList.map((t) => t.serviceCategoryId) },
      })
        .select('_id name')
        .lean();
      const svcNameMap = new Map(svcs.map((s) => [String(s._id), s.name]));

      const taskDtos = createdList.map((t) => ({
        id: String(t._id),
        code: t.code,
        serviceCategoryId: String(t.serviceCategoryId),
        serviceName: svcNameMap.get(String(t.serviceCategoryId)) || 'Service',
        status: t.status,
      }));

      return NextResponse.json(
        {
          task: taskDtos[0],
          tasks: taskDtos,
        },
        { status: 201 }
      );
    }

    const parsed = createTaskSchema.safeParse(body);
    if (!parsed.success) {
      throw new ApiError(
        400,
        'VALIDATION_ERROR',
        parsed.error.issues[0]?.message || 'Invalid task payload.'
      );
    }

    const created = await createTaskRecord(user, parsed.data);
    const svc = await ServiceCategory.findById(created.serviceCategoryId).select('name').lean();
    const taskDto = {
      id: String(created._id),
      code: created.code,
      serviceCategoryId: String(created.serviceCategoryId),
      serviceName: svc?.name || 'Service',
      status: created.status,
    };
    return NextResponse.json(
      {
        task: taskDto,
        tasks: [taskDto],
      },
      { status: 201 }
    );
  } catch (err) {
    return handleApiError(err);
  }
}
