import { NextRequest, NextResponse } from 'next/server';
import { connectDB } from '@/lib/db';
import { Client, DocumentFile, Task, TaskActivity } from '@/models';
import { requireApiAuth, handleApiError, ApiError } from '@/lib/auth/api-guard';
import { updateClientSchema } from '@/lib/validation/client';
import { generateOpaqueToken } from '@/lib/auth/tokens';

export async function GET(
  _req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    await requireApiAuth({ role: 'ADMIN' });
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
      (t) => t.status !== 'COMPLETED' && new Date(t.dueDate).getTime() < now
    ).length;

    return NextResponse.json({
      client: {
        id: String(client._id),
        name: client.name,
        orgType: client.orgType,
        registrationNumber: client.registrationNumber,
        contactPerson: client.contactPerson,
        phone: client.phone,
        email: client.email,
        address: client.address,
        notes: client.notes,
        status: client.status,
        portalToken: client.portalToken,
        portalEnabled: client.portalEnabled,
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
        fileName: d.fileName,
        docType: d.docType,
        uploadedByLabel: d.uploadedByLabel,
        uploadedViaPortal: d.uploadedViaPortal,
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
    await requireApiAuth({ role: 'ADMIN' });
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
    const { regeneratePortalToken, ...rest } = parsed.data;
    const updatePayload: Record<string, unknown> = { ...rest };
    if (regeneratePortalToken) {
      updatePayload.portalToken = generateOpaqueToken(18);
    }

    const updated = await Client.findByIdAndUpdate(
      id,
      { $set: updatePayload },
      { new: true }
    ).lean();

    if (!updated) throw new ApiError(404, 'CLIENT_NOT_FOUND', 'Client not found.');

    return NextResponse.json({
      client: {
        id: String(updated._id),
        name: updated.name,
        orgType: updated.orgType,
        registrationNumber: updated.registrationNumber,
        contactPerson: updated.contactPerson,
        phone: updated.phone,
        email: updated.email,
        address: updated.address,
        notes: updated.notes,
        status: updated.status,
        portalToken: updated.portalToken,
        portalEnabled: updated.portalEnabled,
      },
    });
  } catch (err) {
    return handleApiError(err);
  }
}
