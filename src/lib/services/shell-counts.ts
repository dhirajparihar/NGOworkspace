import { connectDB } from '@/lib/db';
import { Client, LeadTodo, Notification, Task } from '@/models';
import { AuthUserDTO } from '@/lib/auth/session';
import { getTodayIstDayString } from '@/lib/clients/client-directory-helpers';
import { getCachedWorkspaceSettings } from '@/lib/settings-cache';
import { ConsultancyPublicInfo, DEFAULT_BILLING_PROFILE } from '@/lib/billing/billing-types';

export async function getShellCounts(user: AuthUserDTO): Promise<{
  taskBadgeCount: number;
  followUpBadgeCount: number;
  unreadNotificationCount: number;
  orgInfo: ConsultancyPublicInfo;
}> {
  await connectDB();

  const todayIst = getTodayIstDayString();
  const endOfTodayUtc = new Date(`${todayIst}T23:59:59.999Z`);

  const taskQuery =
    user.role === 'ADMIN'
      ? { status: { $nin: ['COMPLETED', 'ARCHIVED'] } }
      : {
          $or: [
            { currentOwnerId: user.id, status: { $nin: ['COMPLETED', 'ARCHIVED'] } },
            { currentOwnerId: null, status: { $in: ['AVAILABLE', 'RELEASED'] } },
          ],
        };

  const [taskBadgeCount, dueFollowUpCount, dueTodoCount, unreadNotificationCount, settings] =
    await Promise.all([
      Task.countDocuments(taskQuery),
      Client.countDocuments({
        clientType: 'LEAD',
        status: 'ACTIVE',
        leadStage: { $ne: 'COLD' },
        leadFollowUpDate: { $ne: null, $lte: endOfTodayUtc },
      }),
      LeadTodo.countDocuments({
        isDone: false,
        dueDate: { $ne: null, $lte: endOfTodayUtc },
      }),
      Notification.countDocuments({ userId: user.id, isRead: false }),
      getCachedWorkspaceSettings(),
    ]);

  const orgInfo: ConsultancyPublicInfo = {
    consultancyName: settings?.consultancyName || DEFAULT_BILLING_PROFILE.consultancyName,
    tagline: settings?.tagline ?? DEFAULT_BILLING_PROFILE.tagline,
    website: settings?.website ?? DEFAULT_BILLING_PROFILE.website,
    contactEmail: settings?.contactEmail || DEFAULT_BILLING_PROFILE.contactEmail,
    phone: settings?.phone ?? DEFAULT_BILLING_PROFILE.phone,
    secondaryPhone: settings?.secondaryPhone ?? '',
    address: settings?.address ?? DEFAULT_BILLING_PROFILE.address,
    workingHours: settings?.workingHours ?? DEFAULT_BILLING_PROFILE.workingHours,
    mapUrl: settings?.mapUrl ?? '',
  };

  return {
    taskBadgeCount,
    followUpBadgeCount: dueFollowUpCount + dueTodoCount,
    unreadNotificationCount,
    orgInfo,
  };
}
