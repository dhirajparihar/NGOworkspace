import { notFound } from 'next/navigation';
import { Types } from 'mongoose';
import { requirePageAuth } from '@/lib/auth/session';
import { getShellCounts } from '@/lib/services/shell-counts';
import { connectDB } from '@/lib/db';
import { Client, DocumentFile, Task, TaskActivity } from '@/models';
import { decryptClientCredentials } from '@/lib/auth/credentials-crypto';
import { AppShell } from '@/components/layout/AppShell';
import { ClientDetailsView } from '@/components/clients/ClientDetailsView';

export default async function AdminClientDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { user } = await requirePageAuth({ role: 'ADMIN' });
  const { id } = await params;
  if (!Types.ObjectId.isValid(id)) notFound();
  await connectDB();

  const client = await Client.findById(id).lean();
  if (!client) notFound();

  const [counts, tasks, documents] = await Promise.all([
    getShellCounts(user),
    Task.find({ clientId: client._id, status: { $ne: 'ARCHIVED' } })
      .populate('serviceCategoryId', 'name')
      .populate('currentOwnerId', 'name')
      .sort({ dueDate: 1 })
      .lean(),
    DocumentFile.find({ clientId: client._id }).sort({ createdAt: -1 }).limit(50).lean(),
  ]);

  const taskCodeMap = new Map(tasks.map((t) => [String(t._id), t.code]));
  const activities =
    tasks.length > 0
      ? await TaskActivity.find({ taskId: { $in: tasks.map((t) => t._id) } })
          .sort({ createdAt: -1 })
          .limit(40)
          .lean()
      : [];

  const decryptedCreds = decryptClientCredentials(client);

  return (
    <AppShell user={user} {...counts}>
      <ClientDetailsView
        initialClient={{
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
          portalToken: client.portalToken,
          portalEnabled: client.portalEnabled,
        }}
        tasks={tasks.map((t) => ({
          id: String(t._id),
          code: t.code,
          title: t.title,
          serviceName:
            (t.serviceCategoryId as unknown as { name?: string })?.name || 'General',
          ownerName: (t.currentOwnerId as unknown as { name?: string } | null)?.name || null,
          status: t.status,
          priority: t.priority,
          dueDate: t.dueDate.toISOString(),
          lastUpdatedAt: t.lastUpdatedAt.toISOString(),
        }))}
        documents={documents.map((d) => ({
          id: String(d._id),
          fileName: d.fileName,
          docType: d.docType,
          uploadedByLabel: d.uploadedByLabel,
          uploadedViaPortal: d.uploadedViaPortal,
          createdAt: d.createdAt.toISOString(),
        }))}
        activities={activities.map((a) => ({
          id: String(a._id),
          taskId: String(a.taskId),
          taskCode: taskCodeMap.get(String(a.taskId)) || '',
          actorName: a.actorName,
          actionType: a.actionType,
          note: a.note,
          createdAt: a.createdAt.toISOString(),
        }))}
        appOrigin={process.env.APP_URL || 'http://localhost:3000'}
      />
    </AppShell>
  );
}
