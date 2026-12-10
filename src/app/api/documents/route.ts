import { NextRequest, NextResponse } from 'next/server';
import { Types } from 'mongoose';
import { connectDB } from '@/lib/db';
import { Client, DocumentFile, Notification, Task, TaskActivity } from '@/models';
import { requireApiAuth, handleApiError, ApiError } from '@/lib/auth/api-guard';
import { createDocumentLinkSchema } from '@/lib/validation/document';

export async function GET(req: NextRequest) {
  try {
    await requireApiAuth();
    const sp = req.nextUrl.searchParams;
    const taskId = sp.get('taskId');
    const clientId = sp.get('clientId');

    if (!taskId && !clientId) {
      throw new ApiError(400, 'MISSING_FILTER', 'taskId or clientId is required.');
    }

    await connectDB();

    const filter: Record<string, unknown> = {};
    if (taskId) {
      if (!Types.ObjectId.isValid(taskId)) {
        throw new ApiError(400, 'INVALID_ID', 'Invalid taskId.');
      }
      filter.taskId = new Types.ObjectId(taskId);
    } else if (clientId) {
      if (!Types.ObjectId.isValid(clientId)) {
        throw new ApiError(400, 'INVALID_ID', 'Invalid clientId.');
      }
      filter.clientId = new Types.ObjectId(clientId);
    }

    const docs = await DocumentFile.find(filter).sort({ createdAt: -1 }).limit(100).lean();

    return NextResponse.json({
      items: docs.map((d) => ({
        id: String(d._id),
        taskId: d.taskId ? String(d.taskId) : null,
        clientId: String(d.clientId),
        name: d.fileName,
        url: d.url || '',
        docType: d.docType || 'Document Link',
        uploadedByLabel: d.uploadedByLabel,
        createdAt: d.createdAt,
      })),
    });
  } catch (err) {
    return handleApiError(err);
  }
}

export async function POST(req: NextRequest) {
  try {
    const { user } = await requireApiAuth();
    const body = await req.json();
    const parsed = createDocumentLinkSchema.safeParse(body);
    if (!parsed.success) {
      throw new ApiError(
        400,
        'VALIDATION_ERROR',
        parsed.error.issues[0]?.message || 'Invalid document link payload.'
      );
    }

    await connectDB();
    const now = new Date();
    const { name, url, taskId, clientId, docType } = parsed.data;

    if (taskId) {
      if (!Types.ObjectId.isValid(taskId)) {
        throw new ApiError(400, 'INVALID_ID', 'Invalid taskId.');
      }
      const task = await Task.findById(taskId).populate('serviceCategoryId', 'name');
      if (!task) throw new ApiError(404, 'TASK_NOT_FOUND', 'Task not found.');

      const doc = await DocumentFile.create({
        taskId: task._id,
        clientId: task.clientId,
        fileName: name,
        url,
        docType: docType || 'Task Document Link',
        uploadedByUserId: user.id,
        uploadedByLabel: user.name,
      });

      if (!task.contributorIds.some((c) => String(c) === user.id)) {
        task.contributorIds.push(new Types.ObjectId(user.id));
      }
      task.lastUpdatedById = new Types.ObjectId(user.id);
      task.lastUpdatedAt = now;
      await task.save();

      await Promise.all([
        Client.updateOne({ _id: task.clientId }, { $set: { lastActivityAt: now } }),
        TaskActivity.create({
          taskId: task._id,
          actorId: user.id,
          actorName: user.name,
          actorRoleSnapshot:
            String(task.currentOwnerId || '') === user.id
              ? 'Current Owner'
              : user.role === 'ADMIN'
                ? 'Admin'
                : 'Previous Contributor',
          actionType: 'DOCUMENT_UPLOADED',
          note: `Added document link "${name}".`,
        }),
      ]);

      if (task.currentOwnerId && String(task.currentOwnerId) !== user.id) {
        const svcName =
          (task.serviceCategoryId as unknown as { name?: string } | null)?.name || task.code;
        await Notification.create({
          userId: task.currentOwnerId,
          category: 'DOCUMENT',
          title: `Document Link Added · ${task.code}`,
          body: `${user.name} added "${name}" to ${svcName}.`,
          taskId: task._id,
          taskCode: task.code,
        });
      }

      return NextResponse.json(
        {
          document: {
            id: String(doc._id),
            taskId: String(task._id),
            clientId: String(task.clientId),
            name: doc.fileName,
            url: doc.url,
            docType: doc.docType,
            uploadedByLabel: doc.uploadedByLabel,
            createdAt: doc.createdAt,
          },
        },
        { status: 201 }
      );
    }

    if (!clientId || !Types.ObjectId.isValid(clientId)) {
      throw new ApiError(400, 'INVALID_ID', 'Valid clientId is required.');
    }

    const client = await Client.findById(clientId);
    if (!client) throw new ApiError(404, 'CLIENT_NOT_FOUND', 'Client not found.');

    const doc = await DocumentFile.create({
      taskId: null,
      clientId: client._id,
      fileName: name,
      url,
      docType: docType || 'Client Document Link',
      uploadedByUserId: user.id,
      uploadedByLabel: user.name,
    });

    await Client.updateOne({ _id: client._id }, { $set: { lastActivityAt: now } });

    return NextResponse.json(
      {
        document: {
          id: String(doc._id),
          taskId: null,
          clientId: String(client._id),
          name: doc.fileName,
          url: doc.url,
          docType: doc.docType,
          uploadedByLabel: doc.uploadedByLabel,
          createdAt: doc.createdAt,
        },
      },
      { status: 201 }
    );
  } catch (err) {
    return handleApiError(err);
  }
}
