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
} from '@/models';
import { ApiError } from '@/lib/auth/api-guard';
import { AuthUserDTO } from '@/lib/auth/session';
import { getCachedWorkspaceSettings } from '@/lib/settings-cache';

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
    description?: string;
    clientId: string;
    serviceCategoryId: string;
    initialOwnerId?: string | null;
    priority?: TaskPriority;
    dueDate: string;
    checklistSteps?: string[];
    recurringRuleId?: string | null;
  },
  options?: { session?: ClientSession | null }
) {
  const runInSession = async (session: ClientSession | null) => {
    const [client, service, settings] = await Promise.all([
      Client.findById(input.clientId).session(session),
      ServiceCategory.findById(input.serviceCategoryId).session(session),
      getCachedWorkspaceSettings(),
    ]);

    if (!client) throw new ApiError(404, 'CLIENT_NOT_FOUND', 'Selected NGO client was not found.');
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
          recurringRuleId: input.recurringRuleId ? new Types.ObjectId(input.recurringRuleId) : null,
        },
      ],
      { session: session ?? undefined }
    );

    const postCreateWrites: Promise<unknown>[] = [
      TaskActivity.create(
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
      ),
      Client.updateOne(
        { _id: client._id },
        { $set: { lastActivityAt: now } },
        { session: session ?? undefined }
      ),
    ];

    if (
      ownerUser &&
      String(ownerUser._id) !== actor.id &&
      ownerUser.notificationPrefs?.onAssigned !== false
    ) {
      postCreateWrites.push(
        Notification.create(
          [
            {
              userId: ownerUser._id,
              category: 'ASSIGNMENT',
              title: `Task Assigned to You · ${code}`,
              body: `${actor.name} created ${service.name} (${client.name}) and assigned it to you.`,
              taskId: created._id,
              taskCode: code,
            },
          ],
          { session: session ?? undefined }
        )
      );
    }

    await Promise.all(postCreateWrites);

    return created;
  };

  if (options?.session !== undefined) {
    return runInSession(options.session);
  }
  return withTransaction(runInSession);
}

export async function createBatchTaskRecords(
  actor: AuthUserDTO,
  input: {
    description?: string;
    clientId: string;
    initialOwnerId?: string | null;
    priority?: TaskPriority;
    items: Array<{
      serviceCategoryId: string;
      dueDate: string;
      checklistSteps?: string[];
    }>;
  }
) {
  return withTransaction(async (session) => {
    const created = [];
    for (const item of input.items) {
      const task = await createTaskRecord(
        actor,
        {
          description: input.description,
          clientId: input.clientId,
          serviceCategoryId: item.serviceCategoryId,
          initialOwnerId: input.initialOwnerId ?? null,
          priority: input.priority,
          dueDate: item.dueDate,
          checklistSteps: item.checklistSteps,
        },
        { session }
      );
      created.push(task);
    }
    return created;
  });
}

export async function pickUpTask(actor: AuthUserDTO, taskId: string) {
  return withTransaction(async (session) => {
    const settings = await getCachedWorkspaceSettings();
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
  const releasedTask = await withTransaction(async (session) => {
    const [task, settings] = await Promise.all([
      Task.findById(taskId).session(session),
      getCachedWorkspaceSettings(),
    ]);

    if (!task) throw new ApiError(404, 'TASK_NOT_FOUND', 'Task not found.');
    if (task.status === 'COMPLETED' || task.status === 'ARCHIVED') {
      throw new ApiError(400, 'INVALID_TRANSITION', 'Completed or archived tasks cannot be released.');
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

    const updated = await Task.findOneAndUpdate(
      {
        _id: task._id,
        version: task.version,
        status: { $nin: ['COMPLETED', 'ARCHIVED'] },
      },
      {
        $set: {
          currentOwnerId: null,
          status: 'RELEASED',
          lastUpdatedById: new Types.ObjectId(actor.id),
          lastUpdatedAt: now,
          latestHandoverNote: {
            authorId: new Types.ObjectId(actor.id),
            authorName: actor.name,
            note: noteToSave,
            releasedAt: now,
          },
        },
        $inc: { version: 1 },
      },
      { new: true, session: session ?? undefined }
    );

    if (!updated) {
      throw new ApiError(
        409,
        'TASK_CONFLICT',
        'Task was modified concurrently. Please refresh and try again.'
      );
    }

    await TaskActivity.create(
      [
        {
          taskId: updated._id,
          actorId: actor.id,
          actorName: actor.name,
          actorRoleSnapshot: 'Previous Contributor',
          actionType: 'RELEASED',
          note: `Handover note: ${noteToSave}`,
        },
      ],
      { session: session ?? undefined }
    );

    return updated;
  });

  // Dispatch pool-release fan-out notifications outside the transaction lock
  try {
    const recipients = await User.find({
      _id: { $ne: actor.id },
      status: 'ACTIVE',
      $or: [{ role: 'ADMIN' }, { 'notificationPrefs.onPoolRelease': true }],
    })
      .select('_id')
      .lean();

    if (recipients.length > 0) {
      const svc = await ServiceCategory.findById(releasedTask.serviceCategoryId)
        .select('name')
        .lean();
      const serviceName = svc?.name || 'Deliverable';
      await Notification.insertMany(
        recipients.map((r) => ({
          userId: r._id,
          category: 'HANDOVER',
          title: `Task Released to Pool · ${releasedTask.code}`,
          body: `${actor.name} released ${serviceName} with a handover note. Available for pickup.`,
          taskId: releasedTask._id,
          taskCode: releasedTask.code,
        })),
        { ordered: false }
      );
    }
  } catch (err) {
    console.error('[releaseTaskWithHandover] notification dispatch failed:', err);
  }

  return releasedTask;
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
      getCachedWorkspaceSettings(),
    ]);

    if (!task) throw new ApiError(404, 'TASK_NOT_FOUND', 'Task not found.');

    if (actor.role !== 'ADMIN' && settings && settings.allowEmployeeTransfer === false) {
      throw new ApiError(
        403,
        'TRANSFER_DISABLED',
        'Task reassignment by employees is currently disabled in Workspace Settings.'
      );
    }

    if (task.status === 'ARCHIVED') {
      throw new ApiError(400, 'TASK_ARCHIVED', 'Archived tasks cannot be reassigned.');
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
    } else if (task.status !== 'COMPLETED') {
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

    if (
      nextOwner &&
      String(nextOwner._id) !== actor.id &&
      nextOwner.notificationPrefs?.onAssigned !== false
    ) {
      const svc = await ServiceCategory.findById(task.serviceCategoryId)
        .session(session)
        .select('name')
        .lean();
      const serviceName = svc?.name || 'Deliverable';
      await Notification.create(
        [
          {
            userId: nextOwner._id,
            category: 'ASSIGNMENT',
            title: `Task Assigned to You · ${task.code}`,
            body: `${actor.name} assigned ${serviceName} to you.`,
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
    getCachedWorkspaceSettings(),
  ]);

  if (!task) throw new ApiError(404, 'TASK_NOT_FOUND', 'Task not found.');
  if (task.status === 'ARCHIVED') {
    throw new ApiError(
      400,
      'TASK_ARCHIVED',
      'Archived tasks cannot change status.'
    );
  }

  let resolvedStatus: TaskStatus = nextStatus;
  if (
    actor.role !== 'ADMIN' &&
    settings?.requireAdminApprovalForCompletion &&
    nextStatus === 'COMPLETED'
  ) {
    resolvedStatus = 'PENDING_APPROVAL';
  }

  if (nextStatus === 'COMPLETED' || nextStatus === 'PENDING_APPROVAL') {
    const unverified = task.checklist.filter((item) => !item.isVerified);
    if (unverified.length > 0) {
      throw new ApiError(
        422,
        'CHECKLIST_INCOMPLETE',
        `Sign-off locked: verify ${unverified.length} remaining checklist document(s) before completing.`
      );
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
  return withTransaction(async (session) => {
    const task = await Task.findById(taskId).session(session);
    if (!task) throw new ApiError(404, 'TASK_NOT_FOUND', 'Task not found.');

    if (task.status === 'COMPLETED' || task.status === 'ARCHIVED') {
      throw new ApiError(
        400,
        'INVALID_TRANSITION',
        'Reopen the task before modifying checklist verification items.'
      );
    }

    const item = task.checklist.find((c) => String(c._id) === itemId);
    if (!item) throw new ApiError(404, 'CHECKLIST_ITEM_NOT_FOUND', 'Checklist step not found.');

    const now = new Date();
    const updatedChecklist = task.checklist.map((c) => {
      if (String(c._id) !== itemId) return c;
      return {
        _id: c._id,
        label: c.label,
        sortOrder: c.sortOrder,
        isVerified,
        verifiedById: isVerified ? new Types.ObjectId(actor.id) : null,
        verifiedByName: isVerified ? actor.name : null,
        verifiedAt: isVerified ? now : null,
      };
    });

    const nextProgress =
      updatedChecklist.length > 0
        ? Math.round(
            (updatedChecklist.filter((c) => c.isVerified).length / updatedChecklist.length) * 100
          )
        : task.progressPercent;

    const updated = await Task.findOneAndUpdate(
      { _id: task._id, version: task.version },
      {
        $set: {
          checklist: updatedChecklist,
          progressPercent: nextProgress,
          lastUpdatedById: new Types.ObjectId(actor.id),
          lastUpdatedAt: now,
        },
        $inc: { version: 1 },
      },
      { new: true, session: session ?? undefined }
    );

    if (!updated) {
      throw new ApiError(
        409,
        'TASK_CONFLICT',
        'Checklist was modified concurrently. Please try again.'
      );
    }

    await TaskActivity.create(
      [
        {
          taskId: updated._id,
          actorId: actor.id,
          actorName: actor.name,
          actorRoleSnapshot: getActorRoleSnapshot(actor, updated.currentOwnerId),
          actionType: 'CHECKLIST_VERIFIED',
          note: `${isVerified ? 'Verified' : 'Unchecked'} checklist item: "${item.label}".`,
        },
      ],
      { session: session ?? undefined }
    );

    return updated;
  });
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

export { formatTasksCsv } from '@/lib/utils/task-csv';
