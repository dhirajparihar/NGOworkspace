import { Types } from 'mongoose';
import { connectDB } from '@/lib/db';
import {
  Client,
  DocumentFile,
  LeadTodo,
  ServiceCategory,
  Task,
  TaskActivity,
  User,
} from '@/models';
import { decryptClientCredentials } from '@/lib/auth/credentials-crypto';
import { extractClientContacts } from '@/lib/clients/contact-helpers';
import { getClientPayments, PaymentRecordDTO } from '@/lib/services/payment-service';
import { getClientQuotations, QuotationDTO } from '@/lib/services/quotation-service';
import {
  getClientLeadTodosAndLogs,
  LeadFollowUpLogDTO,
  LeadTodoDTO,
} from '@/lib/services/lead-followup-service';
import { getBillingProfile } from '@/lib/billing/billing-profile';
import { getEffectiveServiceFees, ServiceFeeItemDTO } from '@/lib/services/service-fees';
import { BillingProfileDTO } from '@/lib/billing/billing-types';
import type { ClientRowDTO } from '@/components/clients/AdminClientsView';
import type {
  ClientActivityDTO,
  ClientDetailDTO,
  ClientDocDTO,
  ClientTaskDTO,
} from '@/components/clients/ClientDetailsView';
import type {
  QuotationEmployeeOption,
  QuotationServiceOption,
} from '@/components/quotations/QuotationModals';

export async function getClientDirectoryRows(): Promise<ClientRowDTO[]> {
  await connectDB();

  const [clients, taskAgg, todoAgg, userDocs] = await Promise.all([
    Client.find()
      .select(
        'name clientType orgType registrationNumber organizationRegDate leadFollowUpDate leadStage leadOwnerId interestedServices contactPerson phone contacts email city credentials credentialId credentialPassword notes status lastActivityAt'
      )
      .sort({ name: 1 })
      .lean(),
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
    LeadTodo.aggregate([
      { $match: { isDone: false } },
      { $group: { _id: '$clientId', openTodos: { $sum: 1 } } },
    ]),
    User.find({}).select('name').lean(),
  ]);

  const map = new Map(
    taskAgg.map((t) => [
      String(t._id),
      { activeTasks: t.activeTasks as number, completedTasks: t.completedTasks as number },
    ])
  );
  const todoMap = new Map(todoAgg.map((t) => [String(t._id), (t.openTodos as number) || 0]));
  const userMap = new Map(userDocs.map((u) => [String(u._id), u.name]));

  return clients.map((c) => {
    const s = map.get(String(c._id)) ?? { activeTasks: 0, completedTasks: 0 };
    const leadOwnerId = c.leadOwnerId ? String(c.leadOwnerId) : null;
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
      leadStage: c.leadStage || 'NEW',
      leadOwnerId,
      leadOwnerName: leadOwnerId ? userMap.get(leadOwnerId) || null : null,
      interestedServices: Array.isArray(c.interestedServices) ? c.interestedServices : [],
      openTodosCount: todoMap.get(String(c._id)) || 0,
      contactPerson: c.contactPerson,
      phone: c.phone,
      contacts: extractClientContacts(c),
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
  leadTodos: LeadTodoDTO[];
  followUpLogs: LeadFollowUpLogDTO[];
  payments: PaymentRecordDTO[];
  quotations: QuotationDTO[];
  services: QuotationServiceOption[];
  employees: QuotationEmployeeOption[];
  billingProfile: BillingProfileDTO;
} | null> {
  void _options;
  if (!Types.ObjectId.isValid(id)) return null;
  await connectDB();

  const client = await Client.findById(id).lean();
  if (!client) return null;

  const [
    tasks,
    documents,
    paymentsData,
    quotations,
    serviceDocs,
    employeeDocs,
    billingProfile,
    leadFollowUpData,
  ] = await Promise.all([
      Task.aggregate<{
        _id: Types.ObjectId;
        code: string;
        status: ClientTaskDTO['status'];
        priority: ClientTaskDTO['priority'];
        dueDate: Date;
        lastUpdatedAt: Date;
        serviceDoc?: {
          name?: string;
          price?: number | null;
          feeStructure?: ServiceFeeItemDTO[];
        } | null;
        ownerName?: string | null;
      }>([
        { $match: { clientId: client._id, status: { $ne: 'ARCHIVED' } } },
        { $sort: { dueDate: 1 } },
        {
          $lookup: {
            from: ServiceCategory.collection.collectionName,
            localField: 'serviceCategoryId',
            foreignField: '_id',
            pipeline: [{ $project: { name: 1, price: 1, feeStructure: 1 } }],
            as: 'svcArr',
          },
        },
        {
          $lookup: {
            from: User.collection.collectionName,
            localField: 'currentOwnerId',
            foreignField: '_id',
            pipeline: [{ $project: { name: 1 } }],
            as: 'ownerArr',
          },
        },
        {
          $project: {
            _id: 1,
            code: 1,
            status: 1,
            priority: 1,
            dueDate: 1,
            lastUpdatedAt: 1,
            serviceDoc: { $arrayElemAt: ['$svcArr', 0] },
            ownerName: { $arrayElemAt: ['$ownerArr.name', 0] },
          },
        },
      ]),
      DocumentFile.find({ clientId: client._id }).sort({ createdAt: -1 }).limit(100).lean(),
      getClientPayments(id),
      getClientQuotations(id),
      ServiceCategory.find({ isActive: true })
        .select('name price feeStructure durationDays requiredDocuments')
        .sort({ sortOrder: 1, name: 1 })
        .lean(),
      User.find({ status: 'ACTIVE' }).select('name').sort({ name: 1 }).lean(),
      getBillingProfile(),
      getClientLeadTodosAndLogs(id),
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
  const leadOwnerId = client.leadOwnerId ? String(client.leadOwnerId) : null;
  const leadOwnerDoc = leadOwnerId
    ? employeeDocs.find((e) => String(e._id) === leadOwnerId)
    : null;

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
      leadStage: client.leadStage || 'NEW',
      leadOwnerId,
      leadOwnerName: leadOwnerDoc?.name || null,
      interestedServices: Array.isArray(client.interestedServices) ? client.interestedServices : [],
      contactPerson: client.contactPerson,
      phone: client.phone,
      contacts: extractClientContacts(client),
      email: client.email,
      city: client.city || '',
      credentialId: decryptedCreds[0]?.credentialId || '',
      credentialPassword: decryptedCreds[0]?.credentialPassword || '',
      credentials: decryptedCreds,
      notes: client.notes,
      status: client.status,
    },
    tasks: tasks.map((t) => {
      const svc = t.serviceDoc || null;
      return {
        id: String(t._id),
        code: t.code,
        serviceName: svc?.name || 'General',
        servicePrice: typeof svc?.price === 'number' ? svc.price : null,
        serviceFeeStructure: getEffectiveServiceFees(svc || {}),
        ownerName: t.ownerName || null,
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
    leadTodos: leadFollowUpData.todos,
    followUpLogs: leadFollowUpData.followUpLogs,
    payments: paymentsData.payments,
    quotations,
    services: serviceDocs.map((s) => ({
      id: String(s._id),
      name: s.name,
      price: typeof s.price === 'number' ? s.price : null,
      feeStructure: getEffectiveServiceFees(s),
      durationDays: typeof s.durationDays === 'number' ? s.durationDays : null,
      requiredDocuments: Array.isArray(s.requiredDocuments) ? s.requiredDocuments : [],
    })),
    employees: employeeDocs.map((u) => ({
      id: String(u._id),
      name: u.name,
    })),
    billingProfile,
  };
}
