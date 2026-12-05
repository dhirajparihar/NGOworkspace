import { NextRequest, NextResponse } from 'next/server';
import { Types } from 'mongoose';
import { connectDB } from '@/lib/db';
import { Client, DocumentFile, Task, TaskActivity } from '@/models';
import { requireApiAuth, handleApiError, ApiError } from '@/lib/auth/api-guard';
import { updateDocumentLinkSchema } from '@/lib/validation/document';

export async function PATCH(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { user } = await requireApiAuth();
    const { id } = await params;
    if (!Types.ObjectId.isValid(id)) {
      throw new ApiError(400, 'INVALID_ID', 'Invalid document ID.');
    }

    const body = await req.json();
    const parsed = updateDocumentLinkSchema.safeParse(body);
    if (!parsed.success) {
      throw new ApiError(
        400,
        'VALIDATION_ERROR',
        parsed.error.issues[0]?.message || 'Invalid document update.'
      );
    }

    await connectDB();
    const doc = await DocumentFile.findById(id);
    if (!doc) throw new ApiError(404, 'DOCUMENT_NOT_FOUND', 'Document link not found.');

    if (parsed.data.name !== undefined) doc.fileName = parsed.data.name;
    if (parsed.data.url !== undefined) doc.url = parsed.data.url;
    await doc.save();

    const now = new Date();
    await Client.updateOne({ _id: doc.clientId }, { $set: { lastActivityAt: now } });

    if (doc.taskId) {
      const task = await Task.findById(doc.taskId).select('currentOwnerId').lean();
      if (task) {
        await Task.updateOne(
          { _id: doc.taskId },
          {
            $set: { lastUpdatedById: new Types.ObjectId(user.id), lastUpdatedAt: now },
            $addToSet: { contributorIds: new Types.ObjectId(user.id) },
          }
        );
        await TaskActivity.create({
          taskId: doc.taskId,
          actorId: user.id,
          actorName: user.name,
          actorRoleSnapshot:
            String(task.currentOwnerId || '') === user.id
              ? 'Current Owner'
              : user.role === 'ADMIN'
                ? 'Admin'
                : 'Previous Contributor',
          actionType: 'DOCUMENT_UPLOADED',
          note: `Updated document link "${doc.fileName}".`,
        });
      }
    }

    return NextResponse.json({
      document: {
        id: String(doc._id),
        taskId: doc.taskId ? String(doc.taskId) : null,
        clientId: String(doc.clientId),
        name: doc.fileName,
        url: doc.url,
        docType: doc.docType,
        uploadedByLabel: doc.uploadedByLabel,
        createdAt: doc.createdAt,
      },
    });
  } catch (err) {
    return handleApiError(err);
  }
}

export async function DELETE(
  _req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { user } = await requireApiAuth();
    const { id } = await params;
    if (!Types.ObjectId.isValid(id)) {
      throw new ApiError(400, 'INVALID_ID', 'Invalid document ID.');
    }

    await connectDB();
    const doc = await DocumentFile.findByIdAndDelete(id).lean();
    if (!doc) throw new ApiError(404, 'DOCUMENT_NOT_FOUND', 'Document link not found.');

    const now = new Date();
    await Client.updateOne({ _id: doc.clientId }, { $set: { lastActivityAt: now } });

    if (doc.taskId) {
      const task = await Task.findById(doc.taskId).select('currentOwnerId').lean();
      if (task) {
        await Task.updateOne(
          { _id: doc.taskId },
          {
            $set: { lastUpdatedById: new Types.ObjectId(user.id), lastUpdatedAt: now },
          }
        );
        await TaskActivity.create({
          taskId: doc.taskId,
          actorId: user.id,
          actorName: user.name,
          actorRoleSnapshot:
            String(task.currentOwnerId || '') === user.id
              ? 'Current Owner'
              : user.role === 'ADMIN'
                ? 'Admin'
                : 'Previous Contributor',
          actionType: 'DOCUMENT_UPLOADED',
          note: `Removed document link "${doc.fileName}".`,
        });
      }
    }

    return NextResponse.json({ ok: true, id });
  } catch (err) {
    return handleApiError(err);
  }
}
