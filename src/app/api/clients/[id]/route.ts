import { NextRequest, NextResponse } from 'next/server';
import { connectDB } from '@/lib/db';
import { Client, DocumentFile, Task, TaskActivity } from '@/models';
import { requireApiAuth, handleApiError, ApiError } from '@/lib/auth/api-guard';
import { updateClientSchema, parseOptionalUtcDate } from '@/lib/validation/client';
import {
  decryptClientCredentials,
  encryptCredentialList,
  encryptSecret,
} from '@/lib/auth/credentials-crypto';
import { getDueUrgency } from '@/lib/tasks/task-workspace-helpers';

export async function GET(
  _req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    await requireApiAuth();
    const { id } = await params;
    await connectDB();

    const client = await Client.findById(id).lean();
    if (!client) throw new ApiError(404, 'CLIENT_NOT_FOUND', 'Client not found.');

    const [tasks, documents] = await Promise.all([
      Task.find({ clientId: client._id, status: { $ne: 'ARCHIVED' } })
        .populate('serviceCategoryId', 'name')
        .populate('currentOwnerId', 'name')
        .sort({ dueDate: 1 })
        .lean(),
      DocumentFile.find({ clientId: client._id }).sort({ createdAt: -1 }).limit(50).lean(),
    ]);

    const taskIds = tasks.map((t) => t._id);
    const activities =
      taskIds.length > 0
        ? await TaskActivity.find({ taskId: { $in: taskIds } })
            .sort({ createdAt: -1 })
            .limit(40)
            .lean()
        : [];

    const now = Date.now();
    const totalTasks = tasks.length;
    const completedTasks = tasks.filter((t) => t.status === 'COMPLETED').length;
    const activeTasks = totalTasks - completedTasks;
    const overdueTasks = tasks.filter(
      (t) => getDueUrgency(t.dueDate.toISOString(), t.status, now).tone === 'overdue'
    ).length;

    const decryptedCreds = decryptClientCredentials(client);

    return NextResponse.json({
      client: {
        id: String(client._id),
        name: client.name,
        clientType: client.clientType || 'CLIENT',
        orgType: client.orgType,
        registrationNumber: client.registrationNumber,
        organizationRegDate: client.organizationRegDate
          ? new Date(client.organizationRegDate).toISOString()
          : null,
        leadFollowUpDate: client.leadFollowUpDate
          ? new Date(client.leadFollowUpDate).toISOString()
          : null,
        contactPerson: client.contactPerson,
        phone: client.phone,
        email: client.email,
        city: client.city || '',
        credentialId: decryptedCreds[0]?.credentialId || '',
        credentialPassword: decryptedCreds[0]?.credentialPassword || '',
        credentials: decryptedCreds,
        notes: client.notes,
        status: client.status,
        lastActivityAt: client.lastActivityAt,
      },
      summary: { totalTasks, activeTasks, completedTasks, overdueTasks },
      tasks: tasks.map((t) => ({
        id: String(t._id),
        code: t.code,
        title: t.title,
        serviceName:
          (t.serviceCategoryId as unknown as { name?: string })?.name || 'General',
        ownerName:
          (t.currentOwnerId as unknown as { name?: string } | null)?.name || null,
        status: t.status,
        priority: t.priority,
        progressPercent: t.progressPercent,
        dueDate: t.dueDate,
        lastUpdatedAt: t.lastUpdatedAt,
      })),
      documents: documents.map((d) => ({
        id: String(d._id),
        taskId: d.taskId ? String(d.taskId) : null,
        clientId: String(d.clientId),
        name: d.fileName,
        url: d.url || '',
        docType: d.docType || 'Document Link',
        uploadedByLabel: d.uploadedByLabel,
        createdAt: d.createdAt,
      })),
      activities: activities.map((a) => ({
        id: String(a._id),
        taskId: String(a.taskId),
        actorName: a.actorName,
        actionType: a.actionType,
        note: a.note,
        createdAt: a.createdAt,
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
    await requireApiAuth();
    const { id } = await params;
    const body = await req.json();
    const parsed = updateClientSchema.safeParse(body);
    if (!parsed.success) {
      throw new ApiError(
        400,
        'VALIDATION_ERROR',
        parsed.error.issues[0]?.message || 'Invalid client update payload.'
      );
    }

    await connectDB();

    if (parsed.data.name) {
      const escapedName = parsed.data.name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
      const duplicate = await Client.findOne({
        _id: { $ne: id },
        name: new RegExp(`^${escapedName}$`, 'i'),
      }).lean();
      if (duplicate) {
        throw new ApiError(409, 'CLIENT_EXISTS', 'Another NGO / client with this name already exists.');
      }
    }

    const {
      organizationRegDate,
      leadFollowUpDate,
      credentials,
      credentialId,
      credentialPassword,
      ...rest
    } = parsed.data;
    const updatePayload: Record<string, unknown> = { ...rest };
    if (organizationRegDate !== undefined) {
      updatePayload.organizationRegDate = parseOptionalUtcDate(organizationRegDate);
    }
    if (leadFollowUpDate !== undefined) {
      updatePayload.leadFollowUpDate = parseOptionalUtcDate(leadFollowUpDate);
    }
    if (credentials !== undefined) {
      const encryptedCreds = encryptCredentialList(credentials);
      updatePayload.credentials = encryptedCreds;
      updatePayload.credentialId = encryptedCreds[0]?.credentialId || '';
      updatePayload.credentialPassword = encryptedCreds[0]?.credentialPassword || '';
    } else if (credentialId !== undefined || credentialPassword !== undefined) {
      const existing = await Client.findById(id).lean();
      if (!existing) throw new ApiError(404, 'CLIENT_NOT_FOUND', 'Client not found.');
      const nextId = credentialId !== undefined ? credentialId : existing.credentialId || '';
      const nextPass =
        credentialPassword !== undefined
          ? encryptSecret(credentialPassword)
          : existing.credentialPassword || '';
      updatePayload.credentialId = nextId;
      updatePayload.credentialPassword = nextPass;
      if (Array.isArray(existing.credentials) && existing.credentials.length > 0) {
        updatePayload.credentials = [
          {
            portal: existing.credentials[0].portal || 'Primary Portal',
            credentialId: nextId,
            credentialPassword: nextPass,
          },
          ...existing.credentials.slice(1),
        ];
      } else if (nextId || nextPass) {
        updatePayload.credentials = [
          { portal: 'Primary Portal', credentialId: nextId, credentialPassword: nextPass },
        ];
      }
    }

    const updated = await Client.findByIdAndUpdate(
      id,
      { $set: updatePayload },
      { new: true }
    ).lean();

    if (!updated) throw new ApiError(404, 'CLIENT_NOT_FOUND', 'Client not found.');

    const decryptedCreds = decryptClientCredentials(updated);

    return NextResponse.json({
      client: {
        id: String(updated._id),
        name: updated.name,
        clientType: updated.clientType || 'CLIENT',
        orgType: updated.orgType,
        registrationNumber: updated.registrationNumber,
        organizationRegDate: updated.organizationRegDate
          ? new Date(updated.organizationRegDate).toISOString()
          : null,
        leadFollowUpDate: updated.leadFollowUpDate
          ? new Date(updated.leadFollowUpDate).toISOString()
          : null,
        contactPerson: updated.contactPerson,
        phone: updated.phone,
        email: updated.email,
        city: updated.city || '',
        credentialId: decryptedCreds[0]?.credentialId || '',
        credentialPassword: decryptedCreds[0]?.credentialPassword || '',
        credentials: decryptedCreds,
        notes: updated.notes,
        status: updated.status,
      },
    });
  } catch (err) {
    return handleApiError(err);
  }
}
