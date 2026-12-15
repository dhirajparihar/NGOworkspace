import { Types } from 'mongoose';
import { connectDB } from '@/lib/db';
import {
  Client,
  FollowUpChannel,
  FollowUpOutcome,
  getNextLeadTodoCode,
  LeadFollowUpLog,
  LeadStage,
  LeadTodo,
  User,
} from '@/models';
import { ApiError } from '@/lib/auth/api-guard';
import { AuthUserDTO } from '@/lib/auth/session';
import { parseOptionalUtcDate } from '@/lib/validation/client';

export interface LeadTodoDTO {
  id: string;
  code: string;
  clientId: string;
  title: string;
  isDone: boolean;
  dueDate: string | null;
  assignedToId: string | null;
  assignedToName: string | null;
  createdById: string;
  completedAt: string | null;
  completedByName: string | null;
  createdAt: string;
}

export interface LeadFollowUpLogDTO {
  id: string;
  clientId: string;
  channel: FollowUpChannel;
  outcome: FollowUpOutcome;
  note: string;
  nextFollowUpDate: string | null;
  loggedById: string;
  loggedByName: string;
  createdAt: string;
}

export interface DashboardLeadTodoDTO {
  id: string;
  code: string;
  title: string;
  clientId: string;
  clientName: string;
  clientType: 'CLIENT' | 'LEAD';
  dueDate: string | null;
  assignedToId: string | null;
  assignedToName: string | null;
}

function inferStageFromOutcome(
  currentStage: LeadStage | undefined,
  outcome: FollowUpOutcome
): LeadStage {
  if (outcome === 'NOT_INTERESTED') return 'COLD';
  if (outcome === 'QUOTED') return 'QUOTED';
  if (outcome === 'CALL_BACK') return 'FOLLOW_UP';
  if (outcome === 'CONNECTED' && (!currentStage || currentStage === 'NEW')) return 'CONTACTED';
  return currentStage || 'CONTACTED';
}

export async function getClientLeadTodosAndLogs(clientId: string): Promise<{
  todos: LeadTodoDTO[];
  followUpLogs: LeadFollowUpLogDTO[];
}> {
  if (!Types.ObjectId.isValid(clientId)) {
    return { todos: [], followUpLogs: [] };
  }
  await connectDB();

  const cid = new Types.ObjectId(clientId);
  const [todos, logs] = await Promise.all([
    LeadTodo.find({ clientId: cid })
      .populate('assignedToId', 'name')
      .populate('completedById', 'name')
      .sort({ isDone: 1, dueDate: 1, createdAt: -1 })
      .lean(),
    LeadFollowUpLog.find({ clientId: cid }).sort({ createdAt: -1 }).limit(80).lean(),
  ]);

  return {
    todos: todos.map((t) => ({
      id: String(t._id),
      code: t.code,
      clientId: String(t.clientId),
      title: t.title,
      isDone: Boolean(t.isDone),
      dueDate: t.dueDate ? new Date(t.dueDate).toISOString() : null,
      assignedToId: t.assignedToId
        ? String((t.assignedToId as unknown as { _id?: Types.ObjectId })?._id || t.assignedToId)
        : null,
      assignedToName: (t.assignedToId as unknown as { name?: string } | null)?.name || null,
      createdById: String(t.createdById),
      completedAt: t.completedAt ? new Date(t.completedAt).toISOString() : null,
      completedByName: (t.completedById as unknown as { name?: string } | null)?.name || null,
      createdAt: t.createdAt.toISOString(),
    })),
    followUpLogs: logs.map((l) => ({
      id: String(l._id),
      clientId: String(l.clientId),
      channel: l.channel,
      outcome: l.outcome,
      note: l.note || '',
      nextFollowUpDate: l.nextFollowUpDate ? new Date(l.nextFollowUpDate).toISOString() : null,
      loggedById: String(l.loggedById),
      loggedByName: l.loggedByName,
      createdAt: l.createdAt.toISOString(),
    })),
  };
}

export async function createLeadTodo(
  actor: AuthUserDTO,
  clientId: string,
  input: {
    title: string;
    dueDate?: string | null;
    assignedToId?: string | null;
  }
): Promise<LeadTodoDTO> {
  if (!Types.ObjectId.isValid(clientId)) {
    throw new ApiError(400, 'INVALID_CLIENT_ID', 'Invalid client identifier.');
  }
  await connectDB();

  const client = await Client.findById(clientId).select('_id').lean();
  if (!client) throw new ApiError(404, 'CLIENT_NOT_FOUND', 'Client or lead not found.');

  let assignee: { _id: Types.ObjectId; name: string } | null = null;
  if (input.assignedToId) {
    if (!Types.ObjectId.isValid(input.assignedToId)) {
      throw new ApiError(400, 'INVALID_ASSIGNEE', 'Invalid assignee selected.');
    }
    assignee = await User.findOne({ _id: input.assignedToId, status: 'ACTIVE' })
      .select('_id name')
      .lean();
    if (!assignee) {
      throw new ApiError(400, 'INVALID_ASSIGNEE', 'Assigned user is inactive or not found.');
    }
  }

  const code = await getNextLeadTodoCode(null);
  const dueDate = parseOptionalUtcDate(input.dueDate ?? null);
  const created = await LeadTodo.create({
    code,
    clientId: client._id,
    title: input.title.trim(),
    isDone: false,
    dueDate,
    assignedToId: assignee ? assignee._id : null,
    createdById: new Types.ObjectId(actor.id),
  });

  await Client.updateOne({ _id: client._id }, { $set: { lastActivityAt: new Date() } });

  return {
    id: String(created._id),
    code: created.code,
    clientId: String(created.clientId),
    title: created.title,
    isDone: created.isDone,
    dueDate: created.dueDate ? created.dueDate.toISOString() : null,
    assignedToId: assignee ? String(assignee._id) : null,
    assignedToName: assignee ? assignee.name : null,
    createdById: String(created.createdById),
    completedAt: null,
    completedByName: null,
    createdAt: created.createdAt.toISOString(),
  };
}

export async function updateLeadTodo(
  actor: AuthUserDTO,
  clientId: string,
  todoId: string,
  input: {
    title?: string;
    isDone?: boolean;
    dueDate?: string | null;
    assignedToId?: string | null;
  }
): Promise<LeadTodoDTO> {
  if (!Types.ObjectId.isValid(clientId) || !Types.ObjectId.isValid(todoId)) {
    throw new ApiError(400, 'INVALID_ID', 'Invalid identifier.');
  }
  await connectDB();

  const existing = await LeadTodo.findOne({ _id: todoId, clientId });
  if (!existing) throw new ApiError(404, 'TODO_NOT_FOUND', 'Lead to-do not found.');

  if (input.title !== undefined) {
    existing.title = input.title.trim();
  }
  if (input.dueDate !== undefined) {
    existing.dueDate = parseOptionalUtcDate(input.dueDate);
  }
  if (input.assignedToId !== undefined) {
    if (!input.assignedToId) {
      existing.assignedToId = null;
    } else {
      if (!Types.ObjectId.isValid(input.assignedToId)) {
        throw new ApiError(400, 'INVALID_ASSIGNEE', 'Invalid assignee selected.');
      }
      const user = await User.findOne({ _id: input.assignedToId, status: 'ACTIVE' })
        .select('_id')
        .lean();
      if (!user) {
        throw new ApiError(400, 'INVALID_ASSIGNEE', 'Assigned user is inactive or not found.');
      }
      existing.assignedToId = user._id;
    }
  }
  if (input.isDone !== undefined) {
    existing.isDone = input.isDone;
    if (input.isDone) {
      existing.completedAt = new Date();
      existing.completedById = new Types.ObjectId(actor.id);
    } else {
      existing.completedAt = null;
      existing.completedById = null;
    }
  }

  await existing.save();
  await Client.updateOne({ _id: clientId }, { $set: { lastActivityAt: new Date() } });

  const [assignee, completer] = await Promise.all([
    existing.assignedToId
      ? User.findById(existing.assignedToId).select('name').lean()
      : Promise.resolve(null),
    existing.completedById
      ? User.findById(existing.completedById).select('name').lean()
      : Promise.resolve(null),
  ]);

  return {
    id: String(existing._id),
    code: existing.code,
    clientId: String(existing.clientId),
    title: existing.title,
    isDone: existing.isDone,
    dueDate: existing.dueDate ? existing.dueDate.toISOString() : null,
    assignedToId: existing.assignedToId ? String(existing.assignedToId) : null,
    assignedToName: assignee?.name || null,
    createdById: String(existing.createdById),
    completedAt: existing.completedAt ? existing.completedAt.toISOString() : null,
    completedByName: completer?.name || null,
    createdAt: existing.createdAt.toISOString(),
  };
}

export async function deleteLeadTodo(clientId: string, todoId: string): Promise<void> {
  if (!Types.ObjectId.isValid(clientId) || !Types.ObjectId.isValid(todoId)) {
    throw new ApiError(400, 'INVALID_ID', 'Invalid identifier.');
  }
  await connectDB();

  const deleted = await LeadTodo.findOneAndDelete({ _id: todoId, clientId }).lean();
  if (!deleted) throw new ApiError(404, 'TODO_NOT_FOUND', 'Lead to-do not found.');
  await Client.updateOne({ _id: clientId }, { $set: { lastActivityAt: new Date() } });
}

export async function createLeadFollowUpLog(
  actor: AuthUserDTO,
  clientId: string,
  input: {
    channel?: FollowUpChannel;
    outcome?: FollowUpOutcome;
    note?: string;
    nextFollowUpDate?: string | null;
    leadStage?: LeadStage;
  }
): Promise<{
  log: LeadFollowUpLogDTO;
  leadFollowUpDate: string | null;
  leadStage: LeadStage;
}> {
  if (!Types.ObjectId.isValid(clientId)) {
    throw new ApiError(400, 'INVALID_CLIENT_ID', 'Invalid client identifier.');
  }
  await connectDB();

  const client = await Client.findById(clientId).select('_id leadStage leadFollowUpDate').lean();
  if (!client) throw new ApiError(404, 'CLIENT_NOT_FOUND', 'Client or lead not found.');

  const channel: FollowUpChannel = input.channel || 'CALL';
  const outcome: FollowUpOutcome = input.outcome || 'CONNECTED';
  const nextDate =
    input.nextFollowUpDate !== undefined
      ? parseOptionalUtcDate(input.nextFollowUpDate)
      : null;

  const created = await LeadFollowUpLog.create({
    clientId: client._id,
    channel,
    outcome,
    note: (input.note || '').trim(),
    nextFollowUpDate: nextDate,
    loggedById: new Types.ObjectId(actor.id),
    loggedByName: actor.name,
  });

  const nextStage =
    input.leadStage || inferStageFromOutcome(client.leadStage as LeadStage | undefined, outcome);
  const clientSet: Record<string, unknown> = {
    leadStage: nextStage,
    lastActivityAt: new Date(),
  };
  if (input.nextFollowUpDate !== undefined) {
    clientSet.leadFollowUpDate = nextDate;
  }

  await Client.updateOne({ _id: client._id }, { $set: clientSet });

  const effectiveFollowUpDate =
    input.nextFollowUpDate !== undefined
      ? nextDate
        ? nextDate.toISOString()
        : null
      : client.leadFollowUpDate
        ? new Date(client.leadFollowUpDate).toISOString()
        : null;

  return {
    log: {
      id: String(created._id),
      clientId: String(created.clientId),
      channel: created.channel,
      outcome: created.outcome,
      note: created.note,
      nextFollowUpDate: created.nextFollowUpDate ? created.nextFollowUpDate.toISOString() : null,
      loggedById: String(created.loggedById),
      loggedByName: created.loggedByName,
      createdAt: created.createdAt.toISOString(),
    },
    leadFollowUpDate: effectiveFollowUpDate,
    leadStage: nextStage,
  };
}

export async function deleteLeadFollowUpLog(clientId: string, logId: string): Promise<void> {
  if (!Types.ObjectId.isValid(clientId) || !Types.ObjectId.isValid(logId)) {
    throw new ApiError(400, 'INVALID_ID', 'Invalid identifier.');
  }
  await connectDB();

  const deleted = await LeadFollowUpLog.findOneAndDelete({ _id: logId, clientId }).lean();
  if (!deleted) throw new ApiError(404, 'LOG_NOT_FOUND', 'Follow-up log entry not found.');
  await Client.updateOne({ _id: clientId }, { $set: { lastActivityAt: new Date() } });
}

export async function getDashboardOpenLeadTodos(limit = 12): Promise<DashboardLeadTodoDTO[]> {
  await connectDB();
  const todos = await LeadTodo.find({ isDone: false })
    .populate('clientId', 'name contactPerson clientType status')
    .populate('assignedToId', 'name')
    .sort({ dueDate: 1, createdAt: -1 })
    .limit(limit * 2)
    .lean();

  const active = todos.filter((t) => {
    const c = t.clientId as unknown as { status?: string } | null;
    return c && c.status !== 'INACTIVE';
  });

  // Sort items with a due date first (earliest first), then undated items by newest
  active.sort((a, b) => {
    const ta = a.dueDate ? new Date(a.dueDate).getTime() : Number.POSITIVE_INFINITY;
    const tb = b.dueDate ? new Date(b.dueDate).getTime() : Number.POSITIVE_INFINITY;
    if (ta !== tb) return ta - tb;
    return b.createdAt.getTime() - a.createdAt.getTime();
  });

  return active.slice(0, limit).map((t) => {
    const c = t.clientId as unknown as {
      _id: Types.ObjectId;
      name?: string;
      contactPerson?: string;
      clientType?: 'CLIENT' | 'LEAD';
    };
    const assignee = t.assignedToId as unknown as { _id?: Types.ObjectId; name?: string } | null;
    return {
      id: String(t._id),
      code: t.code,
      title: t.title,
      clientId: String(c._id),
      clientName: c.name || c.contactPerson || 'NGO',
      clientType: c.clientType || 'LEAD',
      dueDate: t.dueDate ? new Date(t.dueDate).toISOString() : null,
      assignedToId: assignee?._id ? String(assignee._id) : null,
      assignedToName: assignee?.name || null,
    };
  });
}
