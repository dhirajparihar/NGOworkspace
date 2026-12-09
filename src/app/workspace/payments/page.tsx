import { requirePageAuth } from '@/lib/auth/session';
import { getShellCounts } from '@/lib/services/shell-counts';
import { getAdminPaymentsWorkspaceData } from '@/lib/services/payment-service';
import { AppShell } from '@/components/layout/AppShell';
import { AdminPaymentsView } from '@/components/payments/AdminPaymentsView';

export default async function WorkspacePaymentsPage() {
  const { user } = await requirePageAuth();

  const [counts, workspaceData] = await Promise.all([
    getShellCounts(user),
    getAdminPaymentsWorkspaceData(),
  ]);

  return (
    <AppShell user={user} {...counts}>
      <AdminPaymentsView
        initialPayments={workspaceData.payments}
        initialKpis={workspaceData.kpis}
        initialPagination={workspaceData.pagination}
        clients={workspaceData.clients}
        tasks={workspaceData.tasks}
        billingProfile={workspaceData.billingProfile}
        isAdmin={user.role === 'ADMIN'}
      />
    </AppShell>
  );
}
