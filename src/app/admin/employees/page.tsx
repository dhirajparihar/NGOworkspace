import { requirePageAuth } from '@/lib/auth/session';
import { getShellCounts } from '@/lib/services/shell-counts';
import { connectDB } from '@/lib/db';
import { Task, User } from '@/models';
import { AppShell } from '@/components/layout/AppShell';
import { AdminEmployeesView, EmployeeRowDTO } from '@/components/employees/AdminEmployeesView';

export default async function AdminEmployeesPage() {
  const { user } = await requirePageAuth({ role: 'ADMIN' });
  await connectDB();

  const [counts, users, taskFacetArr] = await Promise.all([
    getShellCounts(user),
    User.find()
      .select('name email phone title role status lastActivityAt')
      .sort({ role: 1, name: 1 })
      .lean(),
    Task.aggregate<{
      active: Array<{ _id: unknown; count: number }>;
      worked: Array<{ _id: unknown; count: number }>;
      completed: Array<{ _id: unknown; count: number }>;
    }>([
      { $match: { status: { $ne: 'ARCHIVED' } } },
      {
        $facet: {
          active: [
            {
              $match: {
                currentOwnerId: { $ne: null },
                status: { $ne: 'COMPLETED' },
              },
            },
            { $group: { _id: '$currentOwnerId', count: { $sum: 1 } } },
          ],
          worked: [
            { $unwind: '$contributorIds' },
            { $group: { _id: '$contributorIds', count: { $sum: 1 } } },
          ],
          completed: [
            { $match: { status: 'COMPLETED', currentOwnerId: { $ne: null } } },
            { $group: { _id: '$currentOwnerId', count: { $sum: 1 } } },
          ],
        },
      },
    ]),
  ]);

  const facet = taskFacetArr[0] || { active: [], worked: [], completed: [] };
  const activeMap = new Map(facet.active.map((a) => [String(a._id), a.count]));
  const workedMap = new Map(facet.worked.map((a) => [String(a._id), a.count]));
  const completedMap = new Map(facet.completed.map((a) => [String(a._id), a.count]));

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
