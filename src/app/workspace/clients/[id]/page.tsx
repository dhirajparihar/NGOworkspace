import { notFound } from 'next/navigation';
import { requirePageAuth } from '@/lib/auth/session';
import { getShellCounts } from '@/lib/services/shell-counts';
import { getClientDetailPageData } from '@/lib/services/client-view-service';
import { AppShell } from '@/components/layout/AppShell';
import { ClientDetailsView } from '@/components/clients/ClientDetailsView';

export default async function WorkspaceClientDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { user } = await requirePageAuth();
  const { id } = await params;
  const isAdmin = user.role === 'ADMIN';

  const [counts, detail] = await Promise.all([
    getShellCounts(user),
    getClientDetailPageData(id, { isAdmin }),
  ]);

  if (!detail) notFound();

  return (
    <AppShell user={user} {...counts}>
      <ClientDetailsView
        initialClient={detail.client}
        tasks={detail.tasks}
        documents={detail.documents}
        activities={detail.activities}
        leadTodos={detail.leadTodos}
        followUpLogs={detail.followUpLogs}
        payments={detail.payments}
        quotations={detail.quotations}
        services={detail.services}
        employees={detail.employees}
        billingProfile={detail.billingProfile}
        isAdmin={isAdmin}
        backHref={isAdmin ? '/admin/clients' : '/workspace/clients'}
      />
    </AppShell>
  );
}
