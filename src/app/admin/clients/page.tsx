import { requirePageAuth } from '@/lib/auth/session';
import { getShellCounts } from '@/lib/services/shell-counts';
import { connectDB } from '@/lib/db';
import { Client, Task } from '@/models';
import { AppShell } from '@/components/layout/AppShell';
import { AdminClientsView, ClientRowDTO } from '@/components/clients/AdminClientsView';

export default async function AdminClientsPage() {
  const { user } = await requirePageAuth({ role: 'ADMIN' });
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
      orgType: c.orgType,
      registrationNumber: c.registrationNumber,
      contactPerson: c.contactPerson,
      phone: c.phone,
      email: c.email,
      address: c.address,
      notes: c.notes,
      status: c.status,
      activeTasks: s.activeTasks,
      completedTasks: s.completedTasks,
      lastActivityAt: c.lastActivityAt ? c.lastActivityAt.toISOString() : null,
    };
  });

  return (
    <AppShell user={user} {...counts}>
      <AdminClientsView initialClients={initialClients} />
    </AppShell>
  );
}
