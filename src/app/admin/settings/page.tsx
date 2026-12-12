import { requirePageAuth } from '@/lib/auth/session';
import { getShellCounts } from '@/lib/services/shell-counts';
import { connectDB } from '@/lib/db';
import {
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

  const [counts, settingsDoc, sessions, completedTasks, releasedLogs] =
    await Promise.all([
      getShellCounts(user),
      WorkspaceSettings.findOne({ key: 'default' }).lean(),
      UserSession.find({ userId: user.id, revokedAt: null, expiresAt: { $gt: new Date() } })
        .sort({ lastSeenAt: -1 })
        .lean(),
      Task.find({ currentOwnerId: user.id, status: 'COMPLETED' })
        .populate('clientId', 'name')
        .populate('serviceCategoryId', 'name')
        .sort({ completedAt: -1 })
        .limit(20)
        .lean(),
      TaskActivity.find({ actorId: user.id, actionType: 'RELEASED' })
        .populate({
          path: 'taskId',
          populate: [
            { path: 'clientId', select: 'name' },
            { path: 'serviceCategoryId', select: 'name' },
          ],
        })
        .sort({ createdAt: -1 })
        .limit(20)
        .lean(),
    ]);

  const workHistory: AdminHistoryRowDTO[] = [
    ...completedTasks.map((t) => ({
      id: String(t._id),
      code: t.code,
      serviceName: (t.serviceCategoryId as unknown as { name?: string })?.name || 'Deliverable',
      clientName: (t.clientId as unknown as { name?: string })?.name || 'NGO Client',
      outcome: 'Completed' as const,
      date: (t.completedAt || t.lastUpdatedAt).toISOString(),
    })),
    ...releasedLogs
      .filter((a) => Boolean(a.taskId))
      .map((a) => {
        const t = a.taskId as unknown as {
          _id: unknown;
          code: string;
          clientId?: { name?: string };
          serviceCategoryId?: { name?: string };
        };
        return {
          id: String(t._id),
          code: t.code,
          serviceName: t.serviceCategoryId?.name || 'Deliverable',
          clientName: t.clientId?.name || 'NGO Client',
          outcome: 'Released with Handover' as const,
          date: a.createdAt.toISOString(),
        };
      }),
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
