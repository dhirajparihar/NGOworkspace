import { notFound } from 'next/navigation';
import { Types } from 'mongoose';
import { requirePageAuth } from '@/lib/auth/session';
import { getShellCounts } from '@/lib/services/shell-counts';
import { markTaskNotificationsRead } from '@/lib/services/notification-service';
import { getTaskPayments } from '@/lib/services/payment-service';
import { getEffectiveServiceFees, ServiceFeeItemDTO } from '@/lib/services/service-fees';
import { getBillingProfile } from '@/lib/billing/billing-profile';
import { connectDB } from '@/lib/db';
import { DocumentFile, Task, TaskActivity, User, WorkspaceSettings } from '@/models';
import { AppShell } from '@/components/layout/AppShell';
import { TaskDetailsView } from '@/components/tasks/TaskDetailsView';
import { extractClientContacts } from '@/lib/clients/contact-helpers';

export default async function TaskDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { user } = await requirePageAuth();
  const { id } = await params;
  if (!Types.ObjectId.isValid(id)) notFound();
  await connectDB();

  const task = await Task.findById(id)
    .populate('clientId', 'name contactPerson phone contacts')
    .populate('serviceCategoryId', 'name price feeStructure durationDays requiredDocuments')
    .populate('currentOwnerId', 'name')
    .populate('createdById', 'name')
    .populate('lastUpdatedById', 'name')
    .lean();

  if (!task) notFound();

  await markTaskNotificationsRead(user.id, String(task._id));

  const serviceObj = task.serviceCategoryId as unknown as {
    name?: string;
    price?: number | null;
    feeStructure?: ServiceFeeItemDTO[];
    durationDays?: number | null;
    requiredDocuments?: string[];
  } | null;

  const [counts, activities, documents, clientDocuments, teammates, settings, taskPayments, billingProfile] =
    await Promise.all([
      getShellCounts(user),
      TaskActivity.find({ taskId: task._id }).sort({ createdAt: -1 }).lean(),
      DocumentFile.find({ taskId: task._id }).sort({ createdAt: -1 }).lean(),
      DocumentFile.find({ clientId: task.clientId, taskId: null }).sort({ createdAt: -1 }).lean(),
      User.find({ status: 'ACTIVE' }).sort({ name: 1 }).select('_id name').lean(),
      WorkspaceSettings.findOne({ key: 'default' }).lean(),
      getTaskPayments(id),
      getBillingProfile(),
    ]);

  return (
    <AppShell user={user} {...counts}>
      <TaskDetailsView
        initialTask={{
          id: String(task._id),
          code: task.code,
          description: task.description,
          clientId: String((task.clientId as unknown as { _id?: unknown })?._id || task.clientId),
          clientName:
            (task.clientId as unknown as { name?: string; contactPerson?: string })?.name ||
            (task.clientId as unknown as { contactPerson?: string })?.contactPerson ||
            'NGO Client',
          clientPhone: (task.clientId as unknown as { phone?: string })?.phone || '',
          clientContacts: extractClientContacts(
            (task.clientId as unknown as {
              name?: string;
              contactPerson?: string;
              phone?: string;
              contacts?: never;
            }) || {}
          ),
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
          dueDate: task.dueDate.toISOString(),
          createdAt: task.createdAt.toISOString(),
          lastUpdatedAt: task.lastUpdatedAt.toISOString(),
          latestProgressNote: task.latestProgressNote || '',
          latestHandoverNote: task.latestHandoverNote
            ? {
                authorName: task.latestHandoverNote.authorName,
                note: task.latestHandoverNote.note,
                releasedAt: task.latestHandoverNote.releasedAt.toISOString(),
              }
            : null,
          checklist: task.checklist.map((c) => ({
            id: String(c._id),
            label: c.label,
            sortOrder: c.sortOrder,
            isVerified: c.isVerified,
            verifiedByName: c.verifiedByName || null,
          })),
        }}
        initialActivities={activities.map((a) => ({
          id: String(a._id),
          actorName: a.actorName,
          actorRoleSnapshot: a.actorRoleSnapshot,
          actionType: a.actionType,
          note: a.note,
          createdAt: a.createdAt.toISOString(),
        }))}
        initialDocuments={documents.map((d) => ({
          id: String(d._id),
          taskId: d.taskId ? String(d.taskId) : null,
          clientId: String(d.clientId),
          name: d.fileName,
          url: d.url || '',
          docType: d.docType || 'Task Document Link',
          uploadedByLabel: d.uploadedByLabel,
          createdAt: d.createdAt.toISOString(),
        }))}
        initialClientDocuments={clientDocuments.map((d) => ({
          id: String(d._id),
          taskId: null,
          clientId: String(d.clientId),
          name: d.fileName,
          url: d.url || '',
          docType: d.docType || 'Client Document Link',
          uploadedByLabel: d.uploadedByLabel,
          createdAt: d.createdAt.toISOString(),
        }))}
        initialPayments={taskPayments.payments}
        billingProfile={billingProfile}
        teammates={teammates.map((t) => ({ id: String(t._id), name: t.name }))}
        currentUser={{ id: user.id, name: user.name, role: user.role }}
        requireHandoverNote={settings?.requireHandoverNote ?? true}
        allowEmployeeTransfer={settings?.allowEmployeeTransfer ?? true}
      />
    </AppShell>
  );
}
