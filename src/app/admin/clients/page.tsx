import { requirePageAuth } from '@/lib/auth/session';
import { getShellCounts } from '@/lib/services/shell-counts';
import { connectDB } from '@/lib/db';
import { Client, Task } from '@/models';
import { ClientType } from '@/models/constants';
import { AppShell } from '@/components/layout/AppShell';
import { AdminClientsView, ClientRowDTO } from '@/components/clients/AdminClientsView';

export default async function AdminClientsPage({
  searchParams,
}: {
  searchParams?: Promise<{ regMonth?: string; city?: string; clientType?: string }>;
}) {
  const { user } = await requirePageAuth({ role: 'ADMIN' });
  const sp = searchParams ? await searchParams : {};
  await connectDB();

  const [counts, clients] = await Promise.all([
    getShellCounts(user),
    Client.find().sort({ name: 1 }).lean(),
  ]);

  const taskAgg = await Task.aggregate([
    { $match: { status: { $ne: 'ARCHIVED' } } },
    {
      $group: {
        _id: '$clientId',
        activeTasks: { $sum: { $cond: [{ $ne: ['$status', 'COMPLETED'] }, 1, 0] } },
        completedTasks: { $sum: { $cond: [{ $eq: ['$status', 'COMPLETED'] }, 1, 0] } },
      },
    },
  ]);

  const map = new Map(
    taskAgg.map((t) => [
      String(t._id),
      { activeTasks: t.activeTasks as number, completedTasks: t.completedTasks as number },
    ])
  );

  const initialClients: ClientRowDTO[] = clients.map((c) => {
    const s = map.get(String(c._id)) ?? { activeTasks: 0, completedTasks: 0 };
    return {
      id: String(c._id),
      name: c.name,
      clientType: c.clientType || 'CLIENT',
      orgType: c.orgType,
      registrationNumber: c.registrationNumber,
      organizationRegDate: c.organizationRegDate
        ? new Date(c.organizationRegDate).toISOString()
        : null,
      leadFollowUpDate: c.leadFollowUpDate ? new Date(c.leadFollowUpDate).toISOString() : null,
      contactPerson: c.contactPerson,
      phone: c.phone,
      email: c.email,
      city: c.city || '',
      notes: c.notes,
      status: c.status,
      activeTasks: s.activeTasks,
      completedTasks: s.completedTasks,
      lastActivityAt: c.lastActivityAt ? c.lastActivityAt.toISOString() : null,
    };
  });

  const initialRegMonth =
    sp.regMonth && Number(sp.regMonth) >= 1 && Number(sp.regMonth) <= 12
      ? String(Number(sp.regMonth))
      : 'all';
  const initialClientType: 'all' | ClientType =
    sp.clientType === 'CLIENT' || sp.clientType === 'LEAD' ? sp.clientType : 'all';
  const initialCity = sp.city || 'all';

  return (
    <AppShell user={user} {...counts}>
      <AdminClientsView
        initialClients={initialClients}
        initialRegMonth={initialRegMonth}
        initialCity={initialCity}
        initialClientType={initialClientType}
      />
    </AppShell>
  );
}
