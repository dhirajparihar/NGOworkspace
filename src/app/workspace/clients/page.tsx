import { connectDB } from '@/lib/db';
import { User } from '@/models';
import { requirePageAuth } from '@/lib/auth/session';
import { getShellCounts } from '@/lib/services/shell-counts';
import { getClientDirectoryRows } from '@/lib/services/client-view-service';
import { ClientTabScope } from '@/lib/clients/client-directory-helpers';
import { AppShell } from '@/components/layout/AppShell';
import { AdminClientsView } from '@/components/clients/AdminClientsView';

export default async function WorkspaceClientsPage({
  searchParams,
}: {
  searchParams?: Promise<{ regMonth?: string; city?: string; clientType?: string }>;
}) {
  const { user } = await requirePageAuth();
  const sp = searchParams ? await searchParams : {};

  await connectDB();

  const [counts, initialClients, employeeDocs] = await Promise.all([
    getShellCounts(user),
    getClientDirectoryRows(),
    User.find({ status: 'ACTIVE' }).select('name').sort({ name: 1 }).lean(),
  ]);

  const initialRegMonth =
    sp.regMonth && Number(sp.regMonth) >= 1 && Number(sp.regMonth) <= 12
      ? String(Number(sp.regMonth))
      : 'all';
  const initialClientType: ClientTabScope =
    sp.clientType === 'LEAD' || sp.clientType === 'all' ? sp.clientType : 'CLIENT';
  const initialCity = sp.city || 'all';
  const isAdmin = user.role === 'ADMIN';

  return (
    <AppShell user={user} {...counts}>
      <AdminClientsView
        initialClients={initialClients}
        employees={employeeDocs.map((u) => ({ id: String(u._id), name: u.name }))}
        initialRegMonth={initialRegMonth}
        initialCity={initialCity}
        initialClientType={initialClientType}
        isAdmin={isAdmin}
        basePath={isAdmin ? '/admin/clients' : '/workspace/clients'}
      />
    </AppShell>
  );
}
