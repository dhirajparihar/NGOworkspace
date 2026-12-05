import { requirePageAuth } from '@/lib/auth/session';
import { getShellCounts } from '@/lib/services/shell-counts';
import { getClientDirectoryRows } from '@/lib/services/client-view-service';
import { ClientType } from '@/models/constants';
import { AppShell } from '@/components/layout/AppShell';
import { AdminClientsView } from '@/components/clients/AdminClientsView';

export default async function WorkspaceClientsPage({
  searchParams,
}: {
  searchParams?: Promise<{ regMonth?: string; city?: string; clientType?: string }>;
}) {
  const { user } = await requirePageAuth();
  const sp = searchParams ? await searchParams : {};

  const [counts, initialClients] = await Promise.all([
    getShellCounts(user),
    getClientDirectoryRows(),
  ]);

  const initialRegMonth =
    sp.regMonth && Number(sp.regMonth) >= 1 && Number(sp.regMonth) <= 12
      ? String(Number(sp.regMonth))
      : 'all';
  const initialClientType: 'all' | ClientType =
    sp.clientType === 'CLIENT' || sp.clientType === 'LEAD' ? sp.clientType : 'all';
  const initialCity = sp.city || 'all';
  const isAdmin = user.role === 'ADMIN';

  return (
    <AppShell user={user} {...counts}>
      <AdminClientsView
        initialClients={initialClients}
        initialRegMonth={initialRegMonth}
        initialCity={initialCity}
        initialClientType={initialClientType}
        isAdmin={isAdmin}
        basePath={isAdmin ? '/admin/clients' : '/workspace/clients'}
      />
    </AppShell>
  );
}
