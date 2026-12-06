import { Types } from 'mongoose';
import { connectDB } from '@/lib/db';
import { Client, DocumentFile, Task, TaskActivity } from '@/models';
import { decryptClientCredentials } from '@/lib/auth/credentials-crypto';
import { getClientPayments, PaymentRecordDTO } from '@/lib/services/payment-service';
import type { ClientRowDTO } from '@/components/clients/AdminClientsView';
import type {
  ClientActivityDTO,
  ClientDetailDTO,
  ClientDocDTO,
  ClientTaskDTO,
} from '@/components/clients/ClientDetailsView';

export async function getClientDirectoryRows(): Promise<ClientRowDTO[]> {
  await connectDB();

  const [clients, taskAgg] = await Promise.all([
    Client.find().sort({ name: 1 }).lean(),
    Task.aggregate([
      { $match: { status: { $ne: 'ARCHIVED' } } },
      {
        $group: {
          _id: '$clientId',
          activeTasks: { $sum: { $cond: [{ $ne: ['$status', 'COMPLETED'] }, 1, 0] } },
          completedTasks: { $sum: { $cond: [{ $eq: ['$status', 'COMPLETED'] }, 1, 0] } },
        },
      },
    ]),
  ]);

  const map = new Map(
    taskAgg.map((t) => [
      String(t._id),
      { activeTasks: t.activeTasks as number, completedTasks: t.completedTasks as number },
    ])
  );

  return clients.map((c) => {
    const s = map.get(String(c._id)) ?? { activeTasks: 0, completedTasks: 0 };
    return {
      id: String(c._id),
      name: c.name,
      clientType: c.clientType || 'CLIENT',
      orgType: c.orgType,
      registrationNumber: c.registrationNumber,
      organizationRegDate: c.organizationRegDate
        ? new Date(c.organizationRegDate).toISOString()
        : null,
      leadFollowUpDate: c.leadFollowUpDate ? new Date(c.leadFollowUpDate).toISOString() : null,
      contactPerson: c.contactPerson,
      phone: c.phone,
      email: c.email,
      city: c.city || '',
      credentials: decryptClientCredentials(c),
      notes: c.notes,
      status: c.status,
      activeTasks: s.activeTasks,
      completedTasks: s.completedTasks,
      lastActivityAt: c.lastActivityAt ? c.lastActivityAt.toISOString() : null,
    };
  });
}

export async function getClientDetailPageData(
  id: string,
  _options?: { isAdmin?: boolean }
): Promise<{
  client: ClientDetailDTO;
  tasks: ClientTaskDTO[];
  documents: ClientDocDTO[];
  activities: ClientActivityDTO[];
  payments: PaymentRecordDTO[];
} | null> {
  void _options;
  if (!Types.ObjectId.isValid(id)) return null;
  await connectDB();

  const client = await Client.findById(id).lean();
  if (!client) return null;

  const [tasks, documents, paymentsData] = await Promise.all([
    Task.find({ clientId: client._id, status: { $ne: 'ARCHIVED' } })
      .populate('serviceCategoryId', 'name price')
      .populate('currentOwnerId', 'name')
      .sort({ dueDate: 1 })
      .lean(),
    DocumentFile.find({ clientId: client._id }).sort({ createdAt: -1 }).limit(100).lean(),
    getClientPayments(id),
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

  return {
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
    },
    tasks: tasks.map((t) => {
      const svc = t.serviceCategoryId as unknown as { name?: string; price?: number | null } | null;
      return {
        id: String(t._id),
        code: t.code,
        title: t.title,
        serviceName: svc?.name || 'General',
        servicePrice: typeof svc?.price === 'number' ? svc.price : null,
        ownerName: (t.currentOwnerId as unknown as { name?: string } | null)?.name || null,
        status: t.status,
        priority: t.priority,
        dueDate: t.dueDate.toISOString(),
        lastUpdatedAt: t.lastUpdatedAt.toISOString(),
      };
    }),
    documents: documents.map((d) => ({
      id: String(d._id),
      taskId: d.taskId ? String(d.taskId) : null,
      clientId: String(d.clientId),
      name: d.fileName,
      url: d.url || '',
      docType: d.docType || 'Document Link',
      uploadedByLabel: d.uploadedByLabel,
      createdAt: d.createdAt.toISOString(),
    })),
    activities: activities.map((a) => ({
      id: String(a._id),
      taskId: String(a.taskId),
      taskCode: taskCodeMap.get(String(a.taskId)) || '',
      actorName: a.actorName,
      actionType: a.actionType,
      note: a.note,
      createdAt: a.createdAt.toISOString(),
    })),
    payments: paymentsData.payments,
  };
}
