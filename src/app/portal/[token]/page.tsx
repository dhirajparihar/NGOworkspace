import { Link2Off } from 'lucide-react';
import { connectDB } from '@/lib/db';
import { Client, DocumentFile, Task } from '@/models';
import { ClientPortalView, PortalTaskDTO } from '@/components/portal/ClientPortalView';
import { ErrorStateView } from '@/components/layout/ErrorStateView';

export default async function ClientPortalPage({
  params,
}: {
  params: Promise<{ token: string }>;
}) {
  const { token } = await params;
  await connectDB();

  const client = await Client.findOne({ portalToken: token, status: 'ACTIVE' }).lean();
  if (!client || !client.portalEnabled) {
    return (
      <ErrorStateView
        code="PORTAL UNAVAILABLE"
        title="Upload Link Inactive"
        description="This client upload portal link has been disabled or rotated. Contact your NGO Workspace consultant for an updated link."
        icon={<Link2Off className="w-6 h-6" />}
        iconTone="warning"
        primaryLabel="Go to Sign In"
        primaryHref="/login"
      />
    );
  }

  const tasks = await Task.find({ clientId: client._id, status: { $ne: 'ARCHIVED' } })
    .populate('serviceCategoryId', 'name')
    .sort({ dueDate: 1 })
    .lean();

  const docs = await DocumentFile.find({
    clientId: client._id,
    taskId: { $in: tasks.map((t) => t._id) },
  })
    .sort({ createdAt: -1 })
    .lean();

  const docsByTask = new Map<string, Array<{ id: string; fileName: string; createdAt: string }>>();
  for (const d of docs) {
    const key = String(d.taskId);
    const arr = docsByTask.get(key) || [];
    arr.push({
      id: String(d._id),
      fileName: d.fileName,
      createdAt: d.createdAt.toISOString(),
    });
    docsByTask.set(key, arr);
  }

  const initialTasks: PortalTaskDTO[] = tasks.map((t) => ({
    id: String(t._id),
    code: t.code,
    title: t.title,
    serviceName: (t.serviceCategoryId as unknown as { name?: string })?.name || 'General',
    status: t.status,
    dueDate: t.dueDate.toISOString(),
    documents: docsByTask.get(String(t._id)) || [],
  }));

  return (
    <ClientPortalView
      token={token}
      clientName={client.name}
      contactPerson={client.contactPerson}
      initialTasks={initialTasks}
    />
  );
}
