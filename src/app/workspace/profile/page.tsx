import { requirePageAuth } from '@/lib/auth/session';
import { getShellCounts } from '@/lib/services/shell-counts';
import { connectDB } from '@/lib/db';
import { User } from '@/models';
import { AppShell } from '@/components/layout/AppShell';
import { EmployeeProfileView } from '@/components/profile/EmployeeProfileView';

export default async function EmployeeProfilePage() {
  const { user } = await requirePageAuth();
  await connectDB();

  const [counts, userDoc] = await Promise.all([
    getShellCounts(user),
    User.findById(user.id).lean(),
  ]);

  return (
    <AppShell user={user} {...counts}>
      <EmployeeProfileView
        initialProfile={{
          name: userDoc?.name || user.name,
          email: userDoc?.email || user.email,
          phone: userDoc?.phone || '',
          title: userDoc?.title || user.title,
          status: userDoc?.status || 'ACTIVE',
          passwordUpdatedAt: (userDoc?.passwordUpdatedAt || new Date()).toISOString(),
          notificationPrefs: {
            onAssigned: userDoc?.notificationPrefs?.onAssigned ?? true,
            onDeadline: userDoc?.notificationPrefs?.onDeadline ?? true,
            onPoolRelease: userDoc?.notificationPrefs?.onPoolRelease ?? false,
          },
        }}
      />
    </AppShell>
  );
}
