import { connectDB } from '@/lib/db';
import { Client, ServiceCategory, Task, User } from '@/models';
import { getCachedWorkspaceSettings } from '@/lib/settings-cache';
import { getEffectiveServiceFees, ServiceFeeItemDTO } from '@/lib/services/service-fees';
import type { TaskRowDTO } from '@/components/tasks/TaskWorkspaceView';

export const COMPLETED_WINDOW_DAYS = 30;
export const TASK_LIST_PROJECTION =
  'code clientId serviceCategoryId currentOwnerId status priority progressPercent dueDate lastUpdatedAt latestHandoverNote';

export interface WorkspaceServiceOption {
  id: string;
  name: string;
  price: number | null;
  feeStructure?: ServiceFeeItemDTO[];
  durationDays: number | null;
  requiredDocuments: string[];
}

export function buildTaskListFilter(includeOlderCompleted = false, nowMs: number = Date.now()) {
  const cutoff = new Date(nowMs - COMPLETED_WINDOW_DAYS * 86_400_000);
  const query = includeOlderCompleted
    ? { status: { $ne: 'ARCHIVED' } }
    : {
        $or: [
          { status: { $nin: ['COMPLETED', 'ARCHIVED'] } },
          { status: 'COMPLETED', lastUpdatedAt: { $gte: cutoff } },
        ],
      };
  return { query, cutoff };
}

export async function getTasksWorkspaceData(options?: {
  includeOlderCompleted?: boolean;
}): Promise<{
  initialTasks: TaskRowDTO[];
  clients: Array<{ id: string; name: string }>;
  services: WorkspaceServiceOption[];
  teammates: Array<{ id: string; name: string }>;
  requireHandoverNote: boolean;
  hiddenCompletedCount: number;
  includeOlderCompleted: boolean;
}> {
  await connectDB();

  const includeOlderCompleted = Boolean(options?.includeOlderCompleted);
  const { query, cutoff } = buildTaskListFilter(includeOlderCompleted);

  const [tasks, hiddenCompletedCount, clients, services, users, settings] = await Promise.all([
    Task.find(query)
      .select(TASK_LIST_PROJECTION)
      .populate('clientId', 'name')
      .populate('serviceCategoryId', 'name')
      .populate('currentOwnerId', 'name')
      .sort({ dueDate: 1 })
      .lean(),
    includeOlderCompleted
      ? Promise.resolve(0)
      : Task.countDocuments({ status: 'COMPLETED', lastUpdatedAt: { $lt: cutoff } }),
    Client.find({ status: 'ACTIVE', clientType: { $ne: 'LEAD' } })
      .sort({ name: 1 })
      .select('_id name')
      .lean(),
    ServiceCategory.find({ isActive: true })
      .sort({ sortOrder: 1 })
      .select('_id name price feeStructure durationDays requiredDocuments')
      .lean(),
    User.find({ status: 'ACTIVE' }).sort({ name: 1 }).select('_id name').lean(),
    getCachedWorkspaceSettings(),
  ]);

  const initialTasks: TaskRowDTO[] = tasks.map((t) => ({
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
    latestHandoverNote: t.latestHandoverNote
      ? {
          authorName: t.latestHandoverNote.authorName,
          note: t.latestHandoverNote.note,
          releasedAt: t.latestHandoverNote.releasedAt.toISOString(),
        }
      : null,
  }));

  return {
    initialTasks,
    clients: clients.map((c) => ({ id: String(c._id), name: c.name })),
    services: services.map((s) => ({
      id: String(s._id),
      name: s.name,
      price: s.price ?? null,
      feeStructure: getEffectiveServiceFees(s),
      durationDays: s.durationDays ?? null,
      requiredDocuments: s.requiredDocuments || [],
    })),
    teammates: users.map((u) => ({ id: String(u._id), name: u.name })),
    requireHandoverNote: settings?.requireHandoverNote ?? true,
    hiddenCompletedCount,
    includeOlderCompleted,
  };
}
