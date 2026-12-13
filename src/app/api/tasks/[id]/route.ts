import { NextRequest, NextResponse } from 'next/server';
import { Types } from 'mongoose';
import { connectDB, withTransaction } from '@/lib/db';
import { Client, DocumentFile, Task, TaskActivity } from '@/models';
import { requireApiAuth, handleApiError, ApiError } from '@/lib/auth/api-guard';
import { updateTaskSchema } from '@/lib/validation/task';
import { changeTaskStatus } from '@/lib/services/task-service';
import { getEffectiveServiceFees, ServiceFeeItemDTO } from '@/lib/services/service-fees';
import { extractClientContacts } from '@/lib/clients/contact-helpers';

export async function GET(
  _req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    await requireApiAuth();
    const { id } = await params;
    await connectDB();

    const task = await Task.findById(id)
      .populate('clientId', 'name contactPerson phone contacts orgType registrationNumber')
      .populate('serviceCategoryId', 'name price feeStructure durationDays requiredDocuments')
      .populate('currentOwnerId', 'name email')
      .populate('createdById', 'name role')
      .populate('lastUpdatedById', 'name')
      .lean();

    if (!task) throw new ApiError(404, 'TASK_NOT_FOUND', 'Task not found.');

    const serviceObj = task.serviceCategoryId as unknown as {
      _id?: unknown;
      name?: string;
      price?: number | null;
      feeStructure?: ServiceFeeItemDTO[];
      durationDays?: number | null;
      requiredDocuments?: string[];
    } | null;

    const [activities, documents, clientDocuments] = await Promise.all([
      TaskActivity.find({ taskId: task._id }).sort({ createdAt: -1 }).lean(),
      DocumentFile.find({ taskId: task._id }).sort({ createdAt: -1 }).lean(),
      DocumentFile.find({ clientId: task.clientId, taskId: null }).sort({ createdAt: -1 }).lean(),
    ]);

    return NextResponse.json({
      task: {
        id: String(task._id),
        code: task.code,
        description: task.description,
        clientId: String((task.clientId as unknown as { _id?: unknown })?._id || task.clientId),
        clientName: (task.clientId as unknown as { name?: string })?.name || 'NGO Client',
        clientPhone: (task.clientId as unknown as { phone?: string })?.phone || '',
        clientContacts: extractClientContacts(
          (task.clientId as unknown as {
            name?: string;
            contactPerson?: string;
            phone?: string;
            contacts?: never;
          }) || {}
        ),
        serviceCategoryId: String(serviceObj?._id || task.serviceCategoryId),
        serviceName: serviceObj?.name || 'General',
        servicePrice: serviceObj?.price ?? null,
        serviceFeeStructure: getEffectiveServiceFees(serviceObj || {}),
        serviceDurationDays: serviceObj?.durationDays ?? null,
        serviceRequiredDocuments: serviceObj?.requiredDocuments || [],
        ownerId: task.currentOwnerId
          ? String((task.currentOwnerId as unknown as { _id?: unknown })?._id || task.currentOwnerId)
          : null,
        ownerName: (task.currentOwnerId as unknown as { name?: string } | null)?.name || null,
        createdByName: (task.createdById as unknown as { name?: string })?.name || 'Unknown',
        lastUpdatedByName:
          (task.lastUpdatedById as unknown as { name?: string })?.name || 'Unknown',
        status: task.status,
        priority: task.priority,
        progressPercent: task.progressPercent,
        dueDate: task.dueDate,
        createdAt: task.createdAt,
        lastUpdatedAt: task.lastUpdatedAt,
        latestProgressNote: task.latestProgressNote || '',
        latestHandoverNote: task.latestHandoverNote || null,
        checklist: task.checklist.map((c) => ({
          id: String(c._id),
          label: c.label,
          sortOrder: c.sortOrder,
          isVerified: c.isVerified,
          verifiedByName: c.verifiedByName || null,
          verifiedAt: c.verifiedAt || null,
        })),
      },
      activities: activities.map((a) => ({
        id: String(a._id),
        actorName: a.actorName,
        actorRoleSnapshot: a.actorRoleSnapshot,
        actionType: a.actionType,
        note: a.note,
        createdAt: a.createdAt,
      })),
      documents: documents.map((d) => ({
        id: String(d._id),
        taskId: d.taskId ? String(d.taskId) : null,
        clientId: String(d.clientId),
        name: d.fileName,
        url: d.url || '',
        docType: d.docType || 'Task Document Link',
        uploadedByLabel: d.uploadedByLabel,
        createdAt: d.createdAt,
      })),
      clientDocuments: clientDocuments.map((d) => ({
        id: String(d._id),
        taskId: null,
        clientId: String(d.clientId),
        name: d.fileName,
        url: d.url || '',
        docType: d.docType || 'Client Document Link',
        uploadedByLabel: d.uploadedByLabel,
        createdAt: d.createdAt,
      })),
    });
  } catch (err) {
    return handleApiError(err);
  }
}

export async function PATCH(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { user } = await requireApiAuth();
    const { id } = await params;
    const body = await req.json();
    const parsed = updateTaskSchema.safeParse(body);
    if (!parsed.success) {
      throw new ApiError(
        400,
        'VALIDATION_ERROR',
        parsed.error.issues[0]?.message || 'Invalid task update.'
      );
    }

    await connectDB();

    if (parsed.data.status && Object.keys(parsed.data).length === 1) {
      const updated = await changeTaskStatus(user, id, parsed.data.status);
      return NextResponse.json({
        task: { id: String(updated._id), status: updated.status, progressPercent: updated.progressPercent },
      });
    }

    if (parsed.data.dueDate !== undefined) {
      const parsedDueDate = new Date(parsed.data.dueDate);
      if (Number.isNaN(parsedDueDate.getTime())) {
        throw new ApiError(400, 'INVALID_DATE', 'Invalid due date.');
      }
    }

    const updatedTask = await withTransaction(async (session) => {
      const task = await Task.findById(id).session(session);
      if (!task) throw new ApiError(404, 'TASK_NOT_FOUND', 'Task not found.');

      if (parsed.data.description !== undefined) task.description = parsed.data.description;
      if (parsed.data.clientId) {
        const targetClient = await Client.findById(parsed.data.clientId).session(session).lean();
        if (!targetClient) {
          throw new ApiError(404, 'CLIENT_NOT_FOUND', 'Selected NGO client was not found.');
        }
        task.clientId = new Types.ObjectId(parsed.data.clientId);
      }
      if (parsed.data.serviceCategoryId) {
        task.serviceCategoryId = new Types.ObjectId(parsed.data.serviceCategoryId);
      }
      if (parsed.data.priority) task.priority = parsed.data.priority;
      if (parsed.data.dueDate !== undefined) task.dueDate = new Date(parsed.data.dueDate);
      if (parsed.data.checklistSteps) {
        const existingMap = new Map(task.checklist.map((c) => [String(c._id), c]));
        task.checklist = parsed.data.checklistSteps.map((step, idx) => {
          const prev = step.id ? existingMap.get(step.id) : undefined;
          return {
            _id: prev ? prev._id : new Types.ObjectId(),
            label: step.label,
            sortOrder: idx + 1,
            // Verification state can only change via toggleChecklistStep (never bypassed in PATCH)
            isVerified: prev?.isVerified ?? false,
            verifiedById: prev?.verifiedById ?? null,
            verifiedByName: prev?.verifiedByName ?? null,
            verifiedAt: prev?.verifiedAt ?? null,
          };
        });
        if (task.checklist.length > 0) {
          const verifiedCount = task.checklist.filter((c) => c.isVerified).length;
          task.progressPercent = Math.round((verifiedCount / task.checklist.length) * 100);
        }
      }

      task.lastUpdatedById = new Types.ObjectId(user.id);
      task.lastUpdatedAt = new Date();
      task.version += 1;
      await task.save({ session: session ?? undefined });

      if (parsed.data.status) {
        const statusUpdated = await changeTaskStatus(user, id, parsed.data.status, session);
        task.status = statusUpdated.status;
        task.progressPercent = statusUpdated.progressPercent;
      }

      return task;
    });

    return NextResponse.json({
      task: {
        id: String(updatedTask._id),
        code: updatedTask.code,
        status: updatedTask.status,
        priority: updatedTask.priority,
        progressPercent: updatedTask.progressPercent,
        dueDate: updatedTask.dueDate,
      },
    });
  } catch (err) {
    return handleApiError(err);
  }
}
