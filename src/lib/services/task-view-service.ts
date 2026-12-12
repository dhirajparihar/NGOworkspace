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

  const [tasks, hiddenCompletedCount, allClients, allServices, allUsers, settings] =
    await Promise.all([
      Task.find(query).select(TASK_LIST_PROJECTION).sort({ dueDate: 1 }).lean(),
      includeOlderCompleted
        ? Promise.resolve(0)
        : Task.countDocuments({ status: 'COMPLETED', lastUpdatedAt: { $lt: cutoff } }),
      Client.find().sort({ name: 1 }).select('_id name status clientType').lean(),
      ServiceCategory.find()
        .sort({ sortOrder: 1 })
        .select('_id name price feeStructure durationDays requiredDocuments isActive')
        .lean(),
      User.find().sort({ name: 1 }).select('_id name status').lean(),
      getCachedWorkspaceSettings(),
    ]);

  const clientNameMap = new Map(allClients.map((c) => [String(c._id), c.name]));
  const serviceNameMap = new Map(allServices.map((s) => [String(s._id), s.name]));
  const userNameMap = new Map(allUsers.map((u) => [String(u._id), u.name]));

  const clients = allClients.filter((c) => c.status === 'ACTIVE' && c.clientType !== 'LEAD');
  const services = allServices.filter((s) => s.isActive);
  const users = allUsers.filter((u) => u.status === 'ACTIVE');

  const initialTasks: TaskRowDTO[] = tasks.map((t) => {
    const clientId = String(t.clientId);
    const serviceCategoryId = String(t.serviceCategoryId);
    const ownerId = t.currentOwnerId ? String(t.currentOwnerId) : null;
    return {
      id: String(t._id),
      code: t.code,
      clientId,
      clientName: clientNameMap.get(clientId) || 'NGO Client',
      serviceCategoryId,
      serviceName: serviceNameMap.get(serviceCategoryId) || 'General',
      ownerId,
      ownerName: (ownerId && userNameMap.get(ownerId)) || null,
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
    };
  });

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
