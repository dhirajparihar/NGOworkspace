import { requirePageAuth } from '@/lib/auth/session';
import { getShellCounts } from '@/lib/services/shell-counts';
import { getQuotationsWorkspaceData } from '@/lib/services/quotation-service';
import { AppShell } from '@/components/layout/AppShell';
import { QuotationsWorkspaceView } from '@/components/quotations/QuotationsWorkspaceView';

export default async function WorkspaceQuotationsPage({
  searchParams,
}: {
  searchParams: Promise<{ open?: string }>;
}) {
  const { user } = await requirePageAuth();
  const sp = await searchParams;

  const [counts, workspaceData] = await Promise.all([
    getShellCounts(user),
    getQuotationsWorkspaceData(),
  ]);

  return (
    <AppShell user={user} {...counts}>
      <QuotationsWorkspaceView
        initialQuotations={workspaceData.quotations}
        initialKpis={workspaceData.kpis}
        initialPagination={workspaceData.pagination}
        initialOpenId={sp.open || null}
        clients={workspaceData.clients}
        services={workspaceData.services}
        employees={workspaceData.employees}
        billingProfile={workspaceData.billingProfile}
        isAdmin={user.role === 'ADMIN'}
      />
    </AppShell>
  );
}
