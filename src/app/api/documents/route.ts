import { NextRequest, NextResponse } from 'next/server';
import { Types } from 'mongoose';
import { connectDB } from '@/lib/db';
import { Client, DocumentFile, Notification, Task, TaskActivity } from '@/models';
import { requireApiAuth, handleApiError, ApiError } from '@/lib/auth/api-guard';
import {
  sanitizeFileName,
  storeFileBuffer,
  validateUploadFile,
} from '@/lib/storage/storage';

export async function POST(req: NextRequest) {
  try {
    const { user } = await requireApiAuth();
    const formData = await req.formData();
    const file = formData.get('file');
    const taskId = String(formData.get('taskId') || '');
    const docType = String(formData.get('docType') || 'Compliance Document');

    if (!(file instanceof File)) {
      throw new ApiError(400, 'MISSING_FILE', 'Please attach a file to upload.');
    }
    if (!taskId) {
      throw new ApiError(400, 'MISSING_TASK', 'taskId is required.');
    }

    validateUploadFile({ name: file.name, type: file.type, size: file.size });
    await connectDB();

    const task = await Task.findById(taskId);
    if (!task) throw new ApiError(404, 'TASK_NOT_FOUND', 'Task not found.');

    const buffer = Buffer.from(await file.arrayBuffer());
    const cleanName = sanitizeFileName(file.name);
    const mimeType = file.type || 'application/octet-stream';
    const { storageProvider, storageKey } = await storeFileBuffer(buffer, cleanName, mimeType);

    const now = new Date();
    const doc = await DocumentFile.create({
      taskId: task._id,
      clientId: task.clientId,
      fileName: cleanName,
      mimeType,
      sizeBytes: file.size,
      storageProvider,
      storageKey,
      docType,
      uploadedByUserId: user.id,
      uploadedByLabel: user.name,
      uploadedViaPortal: false,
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
        note: `Uploaded ${cleanName}.`,
      }),
    ]);

    if (task.currentOwnerId && String(task.currentOwnerId) !== user.id) {
      await Notification.create({
        userId: task.currentOwnerId,
        category: 'DOCUMENT',
        title: `Document Uploaded · ${task.code}`,
        body: `${user.name} uploaded ${cleanName} to ${task.title}.`,
        taskId: task._id,
        taskCode: task.code,
      });
    }

    return NextResponse.json(
      {
        document: {
          id: String(doc._id),
          fileName: doc.fileName,
          mimeType: doc.mimeType,
          sizeBytes: doc.sizeBytes,
          uploadedByLabel: doc.uploadedByLabel,
          uploadedViaPortal: doc.uploadedViaPortal,
          createdAt: doc.createdAt,
        },
      },
      { status: 201 }
    );
  } catch (err) {
    return handleApiError(err);
  }
}
