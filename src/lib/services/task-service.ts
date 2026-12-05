import { ClientSession, Types } from 'mongoose';
import { connectDB, withTransaction } from '@/lib/db';
import {
  Client,
  getNextTaskCode,
  Notification,
  ServiceCategory,
  Task,
  TaskActivity,
  TaskPriority,
  TaskStatus,
  User,
  WorkspaceSettings,
} from '@/models';
import { ApiError } from '@/lib/auth/api-guard';
import { AuthUserDTO } from '@/lib/auth/session';

function getActorRoleSnapshot(
  actor: AuthUserDTO,
  currentOwnerId?: Types.ObjectId | string | null
): 'Admin' | 'Current Owner' | 'Previous Contributor' {
  if (actor.role === 'ADMIN' && String(currentOwnerId || '') !== actor.id) {
    return 'Admin';
  }
  if (String(currentOwnerId || '') === actor.id) {
    return 'Current Owner';
  }
  return 'Previous Contributor';
}

export async function createTaskRecord(
  actor: AuthUserDTO,
  input: {
    title: string;
    description?: string;
    clientId: string;
    serviceCategoryId: string;
    initialOwnerId?: string | null;
    priority?: TaskPriority;
    dueDate: string;
    checklistSteps?: string[];
  }
) {
  return withTransaction(async (session) => {
    const [client, service, settings] = await Promise.all([
      Client.findById(input.clientId).session(session),
      ServiceCategory.findById(input.serviceCategoryId).session(session),
      WorkspaceSettings.findOne({ key: 'default' }).session(session).lean(),
    ]);

    if (!client) throw new ApiError(404, 'CLIENT_NOT_FOUND', 'Selected NGO client was not found.');
    if (client.clientType === 'LEAD') {
      throw new ApiError(
        400,
        'CLIENT_IS_LEAD',
        'Tasks can only be created for Clients, not Leads. Convert this Lead to a Client first.'
      );
    }
    if (!service)
      throw new ApiError(404, 'SERVICE_NOT_FOUND', 'Selected service category was not found.');

    let ownerUser = null;
    if (input.initialOwnerId) {
      ownerUser = await User.findOne({
        _id: input.initialOwnerId,
        status: 'ACTIVE',
      }).session(session);
      if (!ownerUser) {
        throw new ApiError(400, 'INVALID_OWNER', 'Assigned owner is inactive or does not exist.');
      }
    }

    const code = await getNextTaskCode(session);
    const now = new Date();
    const stepsSource =
      input.checklistSteps && input.checklistSteps.length > 0
        ? input.checklistSteps
        : service.defaultChecklistSteps || [];

    const checklist = stepsSource.map((label, idx) => ({
      label,
      sortOrder: idx + 1,
      isVerified: false,
    }));

    const initialStatus: TaskStatus = ownerUser ? 'IN_PROGRESS' : 'AVAILABLE';
    const contributorIds = ownerUser ? [ownerUser._id] : [];

    const [created] = await Task.create(
      [
        {
          code,
          title: input.title,
          description: input.description || '',
          clientId: client._id,
          serviceCategoryId: service._id,
          createdById: actor.id,
          currentOwnerId: ownerUser ? ownerUser._id : null,
          contributorIds,
          status: initialStatus,
          priority: input.priority ?? settings?.defaultPriority ?? 'MEDIUM',
          progressPercent: 0,
          dueDate: new Date(input.dueDate),
          lastUpdatedById: actor.id,
          lastUpdatedAt: now,
          checklist,
        },
      ],
      { session: session ?? undefined }
    );

    await TaskActivity.create(
      [
        {
          taskId: created._id,
          actorId: actor.id,
          actorName: actor.role === 'ADMIN' ? `${actor.name} (Admin)` : actor.name,
          actorRoleSnapshot: actor.role === 'ADMIN' ? 'Admin' : 'Current Owner',
          actionType: 'CREATED',
          note: ownerUser
            ? `Created ${code} for ${client.name} and assigned to ${ownerUser.name}.`
            : `Created ${code} for ${client.name} in the Open Pool.`,
        },
      ],
      { session: session ?? undefined }
    );

    await Client.updateOne(
      { _id: client._id },
      { $set: { lastActivityAt: now } },
      { session: session ?? undefined }
    );

    if (ownerUser && String(ownerUser._id) !== actor.id) {
      await Notification.create(
        [
          {
            userId: ownerUser._id,
            category: 'ASSIGNMENT',
            title: `Task Assigned to You · ${code}`,
            body: `${actor.name} created ${input.title} (${client.name}) and assigned it to you.`,
            taskId: created._id,
            taskCode: code,
          },
        ],
        { session: session ?? undefined }
      );
    }

    return created;
  });
}

export async function pickUpTask(actor: AuthUserDTO, taskId: string) {
  return withTransaction(async (session) => {
    const settings = await WorkspaceSettings.findOne({ key: 'default' })
      .session(session)
      .lean();
    if (actor.role !== 'ADMIN' && settings && !settings.allowEmployeePickup) {
      throw new ApiError(
        403,
        'PICKUP_DISABLED',
        'Task self-pickup is currently disabled by workspace settings.'
      );
    }

    const now = new Date();
    const updated = await Task.findOneAndUpdate(
      {
        _id: taskId,
        currentOwnerId: null,
        status: { $in: ['AVAILABLE', 'RELEASED'] },
      },
      {
        $set: {
          currentOwnerId: actor.id,
          status: 'IN_PROGRESS',
          lastUpdatedById: actor.id,
          lastUpdatedAt: now,
        },
        $addToSet: { contributorIds: new Types.ObjectId(actor.id) },
        $inc: { version: 1 },
      },
      { new: true, session: session ?? undefined }
    );

    if (!updated) {
      const exists = await Task.findById(taskId).session(session).lean();
      if (!exists) throw new ApiError(404, 'TASK_NOT_FOUND', 'Task not found.');
      throw new ApiError(
        409,
        'TASK_ALREADY_CLAIMED',
        'This task is already owned or no longer in the available pool.'
      );
    }

    await TaskActivity.create(
      [
        {
          taskId: updated._id,
          actorId: actor.id,
          actorName: actor.name,
          actorRoleSnapshot: 'Current Owner',
          actionType: 'PICKED_UP',
          note: updated.latestHandoverNote
            ? 'Picked up task from pool and resumed with preserved handover history.'
            : 'Picked up task from unassigned pool.',
        },
      ],
      { session: session ?? undefined }
    );

    return updated;
  });
}

export async function releaseTaskWithHandover(
  actor: AuthUserDTO,
  taskId: string,
  handoverNote: string
) {
  return withTransaction(async (session) => {
    const [task, settings] = await Promise.all([
      Task.findById(taskId).session(session),
      WorkspaceSettings.findOne({ key: 'default' }).session(session).lean(),
    ]);

    if (!task) throw new ApiError(404, 'TASK_NOT_FOUND', 'Task not found.');
    if (task.status === 'COMPLETED' || task.status === 'ARCHIVED') {
      throw new ApiError(400, 'INVALID_TRANSITION', 'Completed or archived tasks cannot be released.');
    }

    const isOwner = String(task.currentOwnerId || '') === actor.id;
    if (!isOwner && actor.role !== 'ADMIN') {
      throw new ApiError(403, 'FORBIDDEN', 'Only the current owner or an Admin can release this task.');
    }

    const trimmed = handoverNote.trim();
    if ((settings?.requireHandoverNote ?? true) && !trimmed) {
      throw new ApiError(
        400,
        'HANDOVER_NOTE_REQUIRED',
        'A handover note is required before releasing this task.'
      );
    }

    const now = new Date();
    const noteToSave = trimmed || 'Released back to Open Pool.';

    task.currentOwnerId = null;
    task.status = 'RELEASED';
    task.lastUpdatedById = new Types.ObjectId(actor.id);
    task.lastUpdatedAt = now;
    task.latestHandoverNote = {
      authorId: new Types.ObjectId(actor.id),
      authorName: actor.name,
      note: noteToSave,
      releasedAt: now,
    };
    task.version += 1;
    await task.save({ session: session ?? undefined });

    await TaskActivity.create(
      [
        {
          taskId: task._id,
          actorId: actor.id,
          actorName: actor.name,
          actorRoleSnapshot: 'Previous Contributor',
          actionType: 'RELEASED',
          note: `Handover note: ${noteToSave}`,
        },
      ],
      { session: session ?? undefined }
    );

    // Notify active employees who opted into pool-release alerts (plus admins)
    const recipients = await User.find({
      _id: { $ne: actor.id },
      status: 'ACTIVE',
      $or: [{ role: 'ADMIN' }, { 'notificationPrefs.onPoolRelease': true }],
    })
      .select('_id')
      .session(session)
      .lean();

    if (recipients.length > 0) {
      await Notification.insertMany(
        recipients.map((r) => ({
          userId: r._id,
          category: 'HANDOVER',
          title: `Task Released to Pool · ${task.code}`,
          body: `${actor.name} released ${task.title} with a handover note. Available for pickup.`,
          taskId: task._id,
          taskCode: task.code,
        })),
        { session: session ?? undefined }
      );
    }

    return task;
  });
}

export async function reassignTask(
  actor: AuthUserDTO,
  taskId: string,
  ownerId: string | null,
  note?: string
) {
  return withTransaction(async (session) => {
    const [task, settings] = await Promise.all([
      Task.findById(taskId).session(session),
      WorkspaceSettings.findOne({ key: 'default' }).session(session).lean(),
    ]);

    if (!task) throw new ApiError(404, 'TASK_NOT_FOUND', 'Task not found.');

    const isOwner = String(task.currentOwnerId || '') === actor.id;
    const canEmployeeTransfer = settings?.allowEmployeeTransfer ?? true;
    if (actor.role !== 'ADMIN' && (!isOwner || !canEmployeeTransfer)) {
      throw new ApiError(403, 'FORBIDDEN', 'You do not have permission to reassign this task.');
    }

    let nextOwner = null;
    if (ownerId) {
      nextOwner = await User.findOne({ _id: ownerId, status: 'ACTIVE' }).session(session);
      if (!nextOwner) {
        throw new ApiError(400, 'INVALID_OWNER', 'Target user is inactive or does not exist.');
      }
    }

    const now = new Date();
    task.currentOwnerId = nextOwner ? nextOwner._id : null;
    if (nextOwner) {
      if (task.status === 'AVAILABLE' || task.status === 'RELEASED') {
        task.status = 'IN_PROGRESS';
      }
      if (!task.contributorIds.some((c) => String(c) === String(nextOwner._id))) {
        task.contributorIds.push(nextOwner._id);
      }
    } else if (task.status !== 'COMPLETED' && task.status !== 'ARCHIVED') {
      task.status = 'RELEASED';
    }

    task.lastUpdatedById = new Types.ObjectId(actor.id);
    task.lastUpdatedAt = now;
    task.version += 1;
    await task.save({ session: session ?? undefined });

    const actionType = actor.role === 'ADMIN' ? 'REASSIGNED' : 'TRANSFERRED';
    const activityNote = nextOwner
      ? `${actionType === 'REASSIGNED' ? 'Reassigned' : 'Transferred'} task to ${nextOwner.name}.${note ? ` Note: ${note}` : ''}`
      : `Returned task to Open Pool.${note ? ` Note: ${note}` : ''}`;

    await TaskActivity.create(
      [
        {
          taskId: task._id,
          actorId: actor.id,
          actorName: actor.role === 'ADMIN' ? `${actor.name} (Admin)` : actor.name,
          actorRoleSnapshot: getActorRoleSnapshot(actor, task.currentOwnerId),
          actionType,
          note: activityNote,
        },
      ],
      { session: session ?? undefined }
    );

    if (nextOwner && String(nextOwner._id) !== actor.id) {
      await Notification.create(
        [
          {
            userId: nextOwner._id,
            category: 'ASSIGNMENT',
            title: `Task Assigned to You · ${task.code}`,
            body: `${actor.name} assigned ${task.title} to you.`,
            taskId: task._id,
            taskCode: task.code,
          },
        ],
        { session: session ?? undefined }
      );
    }

    return task;
  });
}

export async function changeTaskStatus(
  actor: AuthUserDTO,
  taskId: string,
  nextStatus: TaskStatus,
  session?: ClientSession | null
) {
  await connectDB();
  const [task, settings] = await Promise.all([
    Task.findById(taskId).session(session ?? null),
    WorkspaceSettings.findOne({ key: 'default' }).session(session ?? null).lean(),
  ]);

  if (!task) throw new ApiError(404, 'TASK_NOT_FOUND', 'Task not found.');

  const isOwner = String(task.currentOwnerId || '') === actor.id;
  if (actor.role !== 'ADMIN' && !isOwner) {
    throw new ApiError(403, 'FORBIDDEN', 'Only the current owner or an Admin can update status.');
  }

  if (nextStatus === 'ARCHIVED' && actor.role !== 'ADMIN') {
    throw new ApiError(403, 'FORBIDDEN', 'Only an Admin can archive tasks.');
  }

  let resolvedStatus: TaskStatus = nextStatus;

  if (nextStatus === 'COMPLETED' || nextStatus === 'PENDING_APPROVAL') {
    const unverified = task.checklist.filter((item) => !item.isVerified);
    if (unverified.length > 0) {
      throw new ApiError(
        422,
        'CHECKLIST_INCOMPLETE',
        `Sign-off locked: verify ${unverified.length} remaining checklist document(s) before completing.`
      );
    }

    if (
      nextStatus === 'COMPLETED' &&
      settings?.requireAdminApprovalForCompletion &&
      actor.role !== 'ADMIN'
    ) {
      resolvedStatus = 'PENDING_APPROVAL';
    }
  }

  const now = new Date();
  task.status = resolvedStatus;
  if (resolvedStatus === 'COMPLETED') {
    task.progressPercent = 100;
    task.completedAt = now;
  } else if (resolvedStatus !== 'ARCHIVED') {
    task.completedAt = null;
  }
  task.lastUpdatedById = new Types.ObjectId(actor.id);
  task.lastUpdatedAt = now;
  task.version += 1;
  await task.save({ session: session ?? undefined });

  await TaskActivity.create(
    [
      {
        taskId: task._id,
        actorId: actor.id,
        actorName: actor.role === 'ADMIN' ? `${actor.name} (Admin)` : actor.name,
        actorRoleSnapshot: getActorRoleSnapshot(actor, task.currentOwnerId),
        actionType: resolvedStatus === 'COMPLETED' ? 'COMPLETED' : resolvedStatus === 'ARCHIVED' ? 'ARCHIVED' : 'STATUS_CHANGED',
        note: `Updated status to ${resolvedStatus.replace('_', ' ')}.`,
      },
    ],
    { session: session ?? undefined }
  );

  return task;
}

export async function toggleChecklistStep(
  actor: AuthUserDTO,
  taskId: string,
  itemId: string,
  isVerified: boolean
) {
  await connectDB();
  const task = await Task.findById(taskId);
  if (!task) throw new ApiError(404, 'TASK_NOT_FOUND', 'Task not found.');

  const isOwner = String(task.currentOwnerId || '') === actor.id;
  if (actor.role !== 'ADMIN' && !isOwner) {
    throw new ApiError(403, 'FORBIDDEN', 'Only the current owner or an Admin can verify checklist items.');
  }

  const item = task.checklist.find((c) => String(c._id) === itemId);
  if (!item) throw new ApiError(404, 'CHECKLIST_ITEM_NOT_FOUND', 'Checklist step not found.');

  const now = new Date();
  item.isVerified = isVerified;
  item.verifiedById = isVerified ? new Types.ObjectId(actor.id) : null;
  item.verifiedByName = isVerified ? actor.name : null;
  item.verifiedAt = isVerified ? now : null;

  // Auto-sync progress percentage if checklist exists and status is active
  if (task.checklist.length > 0 && task.status !== 'COMPLETED') {
    const done = task.checklist.filter((c) => c.isVerified).length;
    task.progressPercent = Math.round((done / task.checklist.length) * 100);
  }

  task.lastUpdatedById = new Types.ObjectId(actor.id);
  task.lastUpdatedAt = now;
  task.version += 1;
  await task.save();

  await TaskActivity.create({
    taskId: task._id,
    actorId: actor.id,
    actorName: actor.name,
    actorRoleSnapshot: getActorRoleSnapshot(actor, task.currentOwnerId),
    actionType: 'CHECKLIST_VERIFIED',
    note: `${isVerified ? 'Verified' : 'Unchecked'} checklist item: "${item.label}".`,
  });

  return task;
}

export async function addTaskProgressUpdate(
  actor: AuthUserDTO,
  taskId: string,
  progressPercent: number,
  note: string
) {
  await connectDB();
  const task = await Task.findById(taskId);
  if (!task) throw new ApiError(404, 'TASK_NOT_FOUND', 'Task not found.');

  const isOwner = String(task.currentOwnerId || '') === actor.id;
  if (actor.role !== 'ADMIN' && !isOwner) {
    throw new ApiError(403, 'FORBIDDEN', 'Only the current owner or an Admin can update progress.');
  }

  const now = new Date();
  task.progressPercent = progressPercent;
  task.latestProgressNote = note;
  task.lastUpdatedById = new Types.ObjectId(actor.id);
  task.lastUpdatedAt = now;
  if (!task.contributorIds.some((c) => String(c) === actor.id)) {
    task.contributorIds.push(new Types.ObjectId(actor.id));
  }
  task.version += 1;
  await task.save();

  await TaskActivity.create({
    taskId: task._id,
    actorId: actor.id,
    actorName: actor.name,
    actorRoleSnapshot: getActorRoleSnapshot(actor, task.currentOwnerId),
    actionType: 'PROGRESS_UPDATED',
    note: `Progress updated to ${progressPercent}%: ${note}`,
  });

  return task;
}

export async function addTaskRemark(actor: AuthUserDTO, taskId: string, note: string) {
  await connectDB();
  const task = await Task.findById(taskId);
  if (!task) throw new ApiError(404, 'TASK_NOT_FOUND', 'Task not found.');

  const now = new Date();
  task.lastUpdatedById = new Types.ObjectId(actor.id);
  task.lastUpdatedAt = now;
  if (!task.contributorIds.some((c) => String(c) === actor.id)) {
    task.contributorIds.push(new Types.ObjectId(actor.id));
  }
  await task.save();

  const activity = await TaskActivity.create({
    taskId: task._id,
    actorId: actor.id,
    actorName: actor.role === 'ADMIN' ? `${actor.name} (Admin)` : actor.name,
    actorRoleSnapshot: getActorRoleSnapshot(actor, task.currentOwnerId),
    actionType: 'REMARK_ADDED',
    note,
  });

  return activity;
}

function sanitizeCsvCell(val: unknown): string {
  const s = String(val ?? '');
  const formulaSafe = /^[=+\-@\t\r]/.test(s) ? `'${s}` : s;
  return `"${formulaSafe.replace(/"/g, '""')}"`;
}

export function formatTasksCsv(
  rows: Array<{
    code: string;
    title: string;
    clientName: string;
    serviceName: string;
    ownerName: string;
    status: string;
    priority: string;
    progressPercent: number;
    dueDate: Date | string;
  }>
): string {
  const header = [
    'Task ID',
    'Title',
    'Client',
    'Service Type',
    'Current Owner',
    'Status',
    'Priority',
    'Progress (%)',
    'Due Date',
  ];
  const lines = [header.map(sanitizeCsvCell).join(',')];
  for (const r of rows) {
    lines.push(
      [
        r.code,
        r.title,
        r.clientName,
        r.serviceName,
        r.ownerName,
        r.status,
        r.priority,
        r.progressPercent,
        new Date(r.dueDate).toISOString().slice(0, 10),
      ]
        .map(sanitizeCsvCell)
        .join(',')
    );
  }
  return lines.join('\r\n');
}
