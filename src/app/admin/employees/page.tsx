import { requirePageAuth } from '@/lib/auth/session';
import { getShellCounts } from '@/lib/services/shell-counts';
import { connectDB } from '@/lib/db';
import { Task, User } from '@/models';
import { AppShell } from '@/components/layout/AppShell';
import { AdminEmployeesView, EmployeeRowDTO } from '@/components/employees/AdminEmployeesView';

export default async function AdminEmployeesPage() {
  const { user } = await requirePageAuth({ role: 'ADMIN' });
  await connectDB();

  const [counts, users, activeAgg, workedAgg, completedAgg] = await Promise.all([
    getShellCounts(user),
    User.find().sort({ role: 1, name: 1 }).lean(),
    Task.aggregate([
      { $match: { currentOwnerId: { $ne: null }, status: { $nin: ['COMPLETED', 'ARCHIVED'] } } },
      { $group: { _id: '$currentOwnerId', count: { $sum: 1 } } },
    ]),
    Task.aggregate([
      { $match: { status: { $ne: 'ARCHIVED' } } },
      { $unwind: '$contributorIds' },
      { $group: { _id: '$contributorIds', count: { $sum: 1 } } },
    ]),
    Task.aggregate([
      { $match: { status: 'COMPLETED', currentOwnerId: { $ne: null } } },
      { $group: { _id: '$currentOwnerId', count: { $sum: 1 } } },
    ]),
  ]);

  const activeMap = new Map(activeAgg.map((a) => [String(a._id), a.count as number]));
  const workedMap = new Map(workedAgg.map((a) => [String(a._id), a.count as number]));
  const completedMap = new Map(completedAgg.map((a) => [String(a._id), a.count as number]));

  const initialEmployees: EmployeeRowDTO[] = users.map((u) => ({
    id: String(u._id),
    name: u.name,
    email: u.email,
    phone: u.phone || '',
    title: u.title,
    role: u.role,
    status: u.status,
    activeTasks: activeMap.get(String(u._id)) ?? 0,
    tasksWorkedOn: workedMap.get(String(u._id)) ?? 0,
    completedTasks: completedMap.get(String(u._id)) ?? 0,
    lastActivityAt: u.lastActivityAt ? u.lastActivityAt.toISOString() : null,
  }));

  return (
    <AppShell user={user} {...counts}>
      <AdminEmployeesView initialEmployees={initialEmployees} currentUserId={user.id} />
    </AppShell>
  );
}
