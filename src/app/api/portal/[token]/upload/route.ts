import { NextRequest, NextResponse } from 'next/server';
import { connectDB } from '@/lib/db';
import { Client, DocumentFile, Notification, Task, TaskActivity, User } from '@/models';
import { ApiError, handleApiError } from '@/lib/auth/api-guard';
import { checkRateLimit } from '@/lib/rate-limit';
import {
  sanitizeFileName,
  storeFileBuffer,
  validateUploadFile,
} from '@/lib/storage/storage';

export async function POST(
  req: NextRequest,
  { params }: { params: Promise<{ token: string }> }
) {
  try {
    const ip = req.headers.get('x-forwarded-for')?.split(',')[0].trim() || '127.0.0.1';
    const rl = checkRateLimit(`portal-upload:${ip}`, 20, 60_000);
    if (!rl.allowed) {
      throw new ApiError(429, 'RATE_LIMITED', 'Too many uploads. Please wait a moment.');
    }

    const { token } = await params;
    await connectDB();

    const client = await Client.findOne({ portalToken: token, status: 'ACTIVE' });
    if (!client || !client.portalEnabled) {
      throw new ApiError(403, 'PORTAL_DISABLED', 'This upload portal link is inactive or revoked.');
    }

    const formData = await req.formData();
    const file = formData.get('file');
    const taskId = String(formData.get('taskId') || '');

    if (!(file instanceof File)) {
      throw new ApiError(400, 'MISSING_FILE', 'Please attach a document.');
    }
    if (!taskId) {
      throw new ApiError(400, 'MISSING_TASK', 'Please select a deliverable.');
    }

    validateUploadFile({ name: file.name, type: file.type, size: file.size });

    const task = await Task.findOne({
      _id: taskId,
      clientId: client._id,
      status: { $ne: 'ARCHIVED' },
    });
    if (!task) {
      throw new ApiError(404, 'TASK_NOT_FOUND', 'Deliverable not found for this client.');
    }

    const buffer = Buffer.from(await file.arrayBuffer());
    const cleanName = sanitizeFileName(file.name);
    const mimeType = file.type || 'application/octet-stream';
    const { storageProvider, storageKey } = await storeFileBuffer(buffer, cleanName, mimeType);

    const uploaderLabel = client.contactPerson || client.name;
    const now = new Date();

    const doc = await DocumentFile.create({
      taskId: task._id,
      clientId: client._id,
      fileName: cleanName,
      mimeType,
      sizeBytes: file.size,
      storageProvider,
      storageKey,
      docType: 'Client Portal Upload',
      uploadedByUserId: null,
      uploadedByLabel: uploaderLabel,
      uploadedViaPortal: true,
    });

    task.lastUpdatedAt = now;
    if (task.status === 'AWAITING_CLIENT') {
      task.status = 'IN_PROGRESS';
    }
    await task.save();

    await Promise.all([
      Client.updateOne({ _id: client._id }, { $set: { lastActivityAt: now } }),
      TaskActivity.create({
        taskId: task._id,
        actorId: null,
        actorName: uploaderLabel,
        actorRoleSnapshot: 'Client Portal',
        actionType: 'DOCUMENT_UPLOADED',
        note: `Client uploaded ${cleanName} via external portal.`,
      }),
    ]);

    const notifyIds = new Set<string>();
    if (task.currentOwnerId) notifyIds.add(String(task.currentOwnerId));
    if (notifyIds.size === 0) {
      const admins = await User.find({ role: 'ADMIN', status: 'ACTIVE' }).select('_id').lean();
      admins.forEach((a) => notifyIds.add(String(a._id)));
    }

    if (notifyIds.size > 0) {
      await Notification.insertMany(
        Array.from(notifyIds).map((uid) => ({
          userId: uid,
          category: 'DOCUMENT',
          title: `Client Document Uploaded · ${task.code}`,
          body: `${client.name} uploaded ${cleanName} for ${task.title}.`,
          taskId: task._id,
          taskCode: task.code,
        }))
      );
    }

    return NextResponse.json(
      {
        document: {
          id: String(doc._id),
          taskId: String(task._id),
          fileName: doc.fileName,
          createdAt: doc.createdAt,
        },
      },
      { status: 201 }
    );
  } catch (err) {
    return handleApiError(err);
  }
}
