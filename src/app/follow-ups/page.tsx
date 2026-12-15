import { requirePageAuth } from '@/lib/auth/session';
import { getShellCounts } from '@/lib/services/shell-counts';
import { getGlobalFollowUpDeskData } from '@/lib/services/lead-followup-service';
import { AppShell } from '@/components/layout/AppShell';
import { FollowUpDeskView } from '@/components/clients/FollowUpDeskView';

export default async function FollowUpsPage() {
  const { user } = await requirePageAuth();
  const isAdmin = user.role === 'ADMIN';

  const [counts, initialData] = await Promise.all([
    getShellCounts(user),
    getGlobalFollowUpDeskData(),
  ]);

  return (
    <AppShell user={user} {...counts}>
      <FollowUpDeskView
        initialData={initialData}
        currentUserId={user.id}
        baseClientsPath={isAdmin ? '/admin/clients' : '/workspace/clients'}
      />
    </AppShell>
  );
}
