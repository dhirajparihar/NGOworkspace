import { Types } from 'mongoose';
import { requirePageAuth } from '@/lib/auth/session';
import { getShellCounts } from '@/lib/services/shell-counts';
import { connectDB } from '@/lib/db';
import {
  Client,
  ServiceCategory,
  Task,
  TaskActivity,
  UserSession,
  WorkspaceSettings,
} from '@/models';
import { DEFAULT_BILLING_PROFILE } from '@/lib/billing/billing-types';
import { AppShell } from '@/components/layout/AppShell';
import { AdminHistoryRowDTO, AdminSettingsView } from '@/components/settings/AdminSettingsView';

export default async function AdminSettingsPage() {
  const { user, sessionId } = await requirePageAuth({ role: 'ADMIN' });
  await connectDB();
  const userObjectId = new Types.ObjectId(user.id);

  const [counts, settingsDoc, sessions, completedTasks, releasedLogs] =
    await Promise.all([
      getShellCounts(user),
      WorkspaceSettings.findOne({ key: 'default' }).lean(),
      UserSession.find({ userId: user.id, revokedAt: null, expiresAt: { $gt: new Date() } })
        .sort({ lastSeenAt: -1 })
        .lean(),
      Task.aggregate<{
        _id: Types.ObjectId;
        code: string;
        completedAt?: Date | null;
        lastUpdatedAt: Date;
        clientName?: string;
        serviceName?: string;
      }>([
        { $match: { currentOwnerId: userObjectId, status: 'COMPLETED' } },
        { $sort: { completedAt: -1 } },
        { $limit: 20 },
        {
          $lookup: {
            from: Client.collection.collectionName,
            localField: 'clientId',
            foreignField: '_id',
            pipeline: [{ $project: { name: 1 } }],
            as: 'clientDoc',
          },
        },
        {
          $lookup: {
            from: ServiceCategory.collection.collectionName,
            localField: 'serviceCategoryId',
            foreignField: '_id',
            pipeline: [{ $project: { name: 1 } }],
            as: 'serviceDoc',
          },
        },
        {
          $project: {
            _id: 1,
            code: 1,
            completedAt: 1,
            lastUpdatedAt: 1,
            clientName: { $arrayElemAt: ['$clientDoc.name', 0] },
            serviceName: { $arrayElemAt: ['$serviceDoc.name', 0] },
          },
        },
      ]),
      TaskActivity.aggregate<{
        taskId: Types.ObjectId;
        createdAt: Date;
        code?: string;
        clientName?: string;
        serviceName?: string;
      }>([
        { $match: { actorId: userObjectId, actionType: 'RELEASED' } },
        { $sort: { createdAt: -1 } },
        { $limit: 20 },
        {
          $lookup: {
            from: Task.collection.collectionName,
            localField: 'taskId',
            foreignField: '_id',
            pipeline: [{ $project: { code: 1, clientId: 1, serviceCategoryId: 1 } }],
            as: 'taskDoc',
          },
        },
        { $unwind: { path: '$taskDoc', preserveNullAndEmptyArrays: false } },
        {
          $lookup: {
            from: Client.collection.collectionName,
            localField: 'taskDoc.clientId',
            foreignField: '_id',
            pipeline: [{ $project: { name: 1 } }],
            as: 'clientDoc',
          },
        },
        {
          $lookup: {
            from: ServiceCategory.collection.collectionName,
            localField: 'taskDoc.serviceCategoryId',
            foreignField: '_id',
            pipeline: [{ $project: { name: 1 } }],
            as: 'serviceDoc',
          },
        },
        {
          $project: {
            taskId: '$taskDoc._id',
            createdAt: 1,
            code: '$taskDoc.code',
            clientName: { $arrayElemAt: ['$clientDoc.name', 0] },
            serviceName: { $arrayElemAt: ['$serviceDoc.name', 0] },
          },
        },
      ]),
    ]);

  const workHistory: AdminHistoryRowDTO[] = [
    ...completedTasks.map((t) => ({
      id: String(t._id),
      code: t.code,
      serviceName: t.serviceName || 'Deliverable',
      clientName: t.clientName || 'NGO Client',
      outcome: 'Completed' as const,
      date: (t.completedAt || t.lastUpdatedAt).toISOString(),
    })),
    ...releasedLogs.map((a) => ({
      id: String(a.taskId),
      code: a.code || '',
      serviceName: a.serviceName || 'Deliverable',
      clientName: a.clientName || 'NGO Client',
      outcome: 'Released with Handover' as const,
      date: a.createdAt.toISOString(),
    })),
  ].sort((a, b) => new Date(b.date).getTime() - new Date(a.date).getTime());

  return (
    <AppShell user={user} {...counts}>
      <AdminSettingsView
        initialSettings={{
          consultancyName:
            settingsDoc?.consultancyName || DEFAULT_BILLING_PROFILE.consultancyName,
          tagline: settingsDoc?.tagline ?? DEFAULT_BILLING_PROFILE.tagline,
          website: settingsDoc?.website ?? DEFAULT_BILLING_PROFILE.website,
          contactEmail: settingsDoc?.contactEmail || DEFAULT_BILLING_PROFILE.contactEmail,
          phone: settingsDoc?.phone ?? DEFAULT_BILLING_PROFILE.phone,
          secondaryPhone: settingsDoc?.secondaryPhone ?? '',
          address: settingsDoc?.address ?? DEFAULT_BILLING_PROFILE.address,
          workingHours: settingsDoc?.workingHours ?? DEFAULT_BILLING_PROFILE.workingHours,
          mapUrl: settingsDoc?.mapUrl ?? '',
          timezone: settingsDoc?.timezone || 'Asia/Kolkata',
          defaultPriority: settingsDoc?.defaultPriority || 'MEDIUM',
          allowEmployeePickup: settingsDoc?.allowEmployeePickup ?? true,
          requireHandoverNote: settingsDoc?.requireHandoverNote ?? true,
          allowEmployeeTransfer: settingsDoc?.allowEmployeeTransfer ?? true,
          requireAdminApprovalForCompletion:
            settingsDoc?.requireAdminApprovalForCompletion ?? false,
          deadlineReminderHours: settingsDoc?.deadlineReminderHours ?? 24,
          sessionTimeoutMinutes: settingsDoc?.sessionTimeoutMinutes ?? 60,
          bankName: settingsDoc?.bankName || '',
          accountName: settingsDoc?.accountName || '',
          accountNumber: settingsDoc?.accountNumber || '',
          ifscCode: settingsDoc?.ifscCode || '',
          upiId: settingsDoc?.upiId || '',
          defaultQuoteNotes:
            settingsDoc?.defaultQuoteNotes ||
            'Thank you for considering our consultancy for your NGO compliance and registration needs.',
          defaultQuoteTerms:
            settingsDoc?.defaultQuoteTerms ||
            'The nature of services, deliverables, and timelines are specified in this proposal. Statutory / Government fees and challans are payable on an actual basis.',
          defaultInvoiceTerms:
            settingsDoc?.defaultInvoiceTerms ||
            'Please settle balance fees on or before the due date via UPI or Bank Transfer. Mention the Invoice number in payment remarks.',
        }}
        initialSessions={sessions.map((s) => ({
          id: String(s._id),
          deviceLabel: s.deviceLabel,
          ipAddress: s.ipAddress,
          lastSeenAt: s.lastSeenAt.toISOString(),
          isCurrent: String(s._id) === sessionId,
        }))}
        workHistory={workHistory}
        adminName={user.name}
      />
    </AppShell>
  );
}
