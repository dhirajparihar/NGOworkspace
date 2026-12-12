import { Types } from 'mongoose';
import { withTransaction } from '@/lib/db';
import {
  Notification,
  RecurringComplianceRule,
  Task,
  TaskActivity,
  User,
  UserSession,
} from '@/models';
import { generateTemporaryPassword, hashPassword } from '@/lib/auth/password';
import { ApiError } from '@/lib/auth/api-guard';
import { AuthUserDTO } from '@/lib/auth/session';
import { UserRole } from '@/models/constants';

export interface EmployeeWorkloadMetrics {
  activeTasks: number;
  overdueTasks: number;
  tasksWorkedOn: number;
  completedTasks: number;
}

function getIstStartOfToday(nowMs = Date.now()): Date {
  const istKey = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Kolkata',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(new Date(nowMs));
  return new Date(`${istKey}T00:00:00.000+05:30`);
}

/**
 * Single $facet aggregation computing active, overdue, worked-on, and completed
 * task counts per user across the workspace.
 */
export async function getEmployeeWorkloadMap(): Promise<Map<string, EmployeeWorkloadMetrics>> {
  const istTodayStart = getIstStartOfToday();
  const [facet] = await Task.aggregate<{
    active: Array<{ _id: unknown; count: number; overdue: number }>;
    worked: Array<{ _id: unknown; count: number }>;
    completed: Array<{ _id: unknown; count: number }>;
  }>([
    { $match: { status: { $ne: 'ARCHIVED' } } },
    {
      $facet: {
        active: [
          {
            $match: {
              currentOwnerId: { $ne: null },
              status: { $ne: 'COMPLETED' },
            },
          },
          {
            $group: {
              _id: '$currentOwnerId',
              count: { $sum: 1 },
              overdue: { $sum: { $cond: [{ $lt: ['$dueDate', istTodayStart] }, 1, 0] } },
            },
          },
        ],
        worked: [
          { $unwind: '$contributorIds' },
          { $group: { _id: '$contributorIds', count: { $sum: 1 } } },
        ],
        completed: [
          { $match: { status: 'COMPLETED', currentOwnerId: { $ne: null } } },
          { $group: { _id: '$currentOwnerId', count: { $sum: 1 } } },
        ],
      },
    },
  ]);

  const map = new Map<string, EmployeeWorkloadMetrics>();
  const ensure = (id: string) => {
    let entry = map.get(id);
    if (!entry) {
      entry = { activeTasks: 0, overdueTasks: 0, tasksWorkedOn: 0, completedTasks: 0 };
      map.set(id, entry);
    }
    return entry;
  };

  for (const row of facet?.active || []) {
    const e = ensure(String(row._id));
    e.activeTasks = row.count;
    e.overdueTasks = row.overdue;
  }
  for (const row of facet?.worked || []) {
    ensure(String(row._id)).tasksWorkedOn = row.count;
  }
  for (const row of facet?.completed || []) {
    ensure(String(row._id)).completedTasks = row.count;
  }
  return map;
}

export async function createEmployeeAccount(input: {
  name: string;
  email: string;
  phone?: string;
  title?: string;
  role?: UserRole;
  password?: string;
  temporaryPassword?: string;
  requirePasswordChange?: boolean;
}) {
  const chosenPassword =
    input.password || input.temporaryPassword || generateTemporaryPassword(12);
  const passwordHash = await hashPassword(chosenPassword);

  const existing = await User.findOne({ email: input.email.toLowerCase() }).lean();
  if (existing) {
    throw new ApiError(409, 'EMAIL_EXISTS', 'An account with this email address already exists.');
  }

  const user = await User.create({
    name: input.name,
    email: input.email.toLowerCase(),
    phone: input.phone || '',
    title: input.title || 'Compliance Consultant',
    role: input.role || 'EMPLOYEE',
    status: 'ACTIVE',
    passwordHash,
    mustChangePassword: Boolean(input.requirePasswordChange),
  });

  return { user, password: chosenPassword, temporaryPassword: chosenPassword };
}

export async function resetEmployeePassword(
  employeeId: string,
  options?: { password?: string; requirePasswordChange?: boolean }
) {
  const nextPassword = options?.password || generateTemporaryPassword(12);
  const passwordHash = await hashPassword(nextPassword);
  const now = new Date();

  const user = await User.findByIdAndUpdate(
    employeeId,
    {
      $set: {
        passwordHash,
        mustChangePassword: Boolean(options?.requirePasswordChange),
        passwordUpdatedAt: now,
      },
    },
    { new: true }
  );

  if (!user) throw new ApiError(404, 'USER_NOT_FOUND', 'Employee not found.');

  await UserSession.updateMany(
    { userId: user._id, revokedAt: null },
    { $set: { revokedAt: now } }
  );

  return { user, password: nextPassword, temporaryPassword: nextPassword };
}

export async function deactivateEmployeeAccount(
  actor: AuthUserDTO,
  employeeId: string,
  resolution: 'REASSIGN' | 'RELEASE_TO_POOL',
  targetEmployeeId?: string
) {
  if (actor.id === employeeId) {
    throw new ApiError(400, 'SELF_DEACTIVATION', 'You cannot deactivate your own Admin account.');
  }

  return withTransaction(async (session) => {
    const employee = await User.findById(employeeId).session(session);
    if (!employee) throw new ApiError(404, 'USER_NOT_FOUND', 'Employee not found.');

    const activeTasks = await Task.find({
      currentOwnerId: employee._id,
      status: { $nin: ['COMPLETED', 'ARCHIVED'] },
    })
      .populate('serviceCategoryId', 'name')
      .session(session);

    let targetUser = null;
    if (activeTasks.length > 0 && resolution === 'REASSIGN') {
      if (!targetEmployeeId || targetEmployeeId === employeeId) {
        throw new ApiError(
          400,
          'TARGET_REQUIRED',
          'Please select an active teammate to receive active tasks.'
        );
      }
      targetUser = await User.findOne({
        _id: targetEmployeeId,
        status: 'ACTIVE',
      }).session(session);
      if (!targetUser) {
        throw new ApiError(400, 'INVALID_TARGET', 'Target employee is inactive or does not exist.');
      }
    }

    const now = new Date();

    if (activeTasks.length > 0) {
      if (resolution === 'REASSIGN' && targetUser) {
        await Task.updateMany(
          { _id: { $in: activeTasks.map((t) => t._id) } },
          {
            $set: {
              currentOwnerId: targetUser._id,
              lastUpdatedById: new Types.ObjectId(actor.id),
              lastUpdatedAt: now,
            },
            $addToSet: { contributorIds: targetUser._id },
            $inc: { version: 1 },
          },
          { session: session ?? undefined }
        );

        await TaskActivity.insertMany(
          activeTasks.map((t) => ({
            taskId: t._id,
            actorId: actor.id,
            actorName: `${actor.name} (Admin)`,
            actorRoleSnapshot: 'Admin',
            actionType: 'REASSIGNED',
            note: `Reassigned from ${employee.name} to ${targetUser.name} upon account deactivation.`,
          })),
          { session: session ?? undefined }
        );

        await Notification.insertMany(
          activeTasks.map((t) => {
            const svcName =
              (t.serviceCategoryId as unknown as { name?: string } | null)?.name || t.code;
            return {
              userId: targetUser._id,
              category: 'ASSIGNMENT',
              title: `Task Reassigned to You · ${t.code}`,
              body: `${svcName} was reassigned to you from ${employee.name}.`,
              taskId: t._id,
              taskCode: t.code,
            };
          }),
          { session: session ?? undefined }
        );
      } else {
        await Task.updateMany(
          { _id: { $in: activeTasks.map((t) => t._id) } },
          {
            $set: {
              currentOwnerId: null,
              status: 'RELEASED',
              lastUpdatedById: new Types.ObjectId(actor.id),
              lastUpdatedAt: now,
              latestHandoverNote: {
                authorId: new Types.ObjectId(actor.id),
                authorName: `${actor.name} (Admin)`,
                note: `Returned to Open Pool upon deactivation of ${employee.name}.`,
                releasedAt: now,
              },
            },
            $inc: { version: 1 },
          },
          { session: session ?? undefined }
        );

        await TaskActivity.insertMany(
          activeTasks.map((t) => ({
            taskId: t._id,
            actorId: actor.id,
            actorName: `${actor.name} (Admin)`,
            actorRoleSnapshot: 'Admin',
            actionType: 'RELEASED',
            note: `Returned to Open Pool upon deactivation of ${employee.name}.`,
          })),
          { session: session ?? undefined }
        );
      }
    }

    employee.status = 'INACTIVE';
    await employee.save({ session: session ?? undefined });

    await UserSession.updateMany(
      { userId: employee._id, revokedAt: null },
      { $set: { revokedAt: now } },
      { session: session ?? undefined }
    );

    await RecurringComplianceRule.updateMany(
      { defaultOwnerId: employee._id },
      { $set: { defaultOwnerId: null } },
      { session: session ?? undefined }
    );

    return {
      employee,
      affectedTaskCount: activeTasks.length,
    };
  });
}
