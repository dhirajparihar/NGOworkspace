import { requirePageAuth } from '@/lib/auth/session';
import { getShellCounts } from '@/lib/services/shell-counts';
import { getEmployeeWorkloadMap } from '@/lib/services/employee-service';
import { connectDB } from '@/lib/db';
import { User } from '@/models';
import { AppShell } from '@/components/layout/AppShell';
import { AdminEmployeesView, EmployeeRowDTO } from '@/components/employees/AdminEmployeesView';

export default async function AdminEmployeesPage() {
  const { user } = await requirePageAuth({ role: 'ADMIN' });
  await connectDB();

  const [counts, users, workloadMap] = await Promise.all([
    getShellCounts(user),
    User.find()
      .select('name email phone title role status mustChangePassword lastActivityAt')
      .sort({ role: 1, name: 1 })
      .lean(),
    getEmployeeWorkloadMap(),
  ]);

  const initialEmployees: EmployeeRowDTO[] = users.map((u) => {
    const w = workloadMap.get(String(u._id)) ?? {
      activeTasks: 0,
      overdueTasks: 0,
      tasksWorkedOn: 0,
      completedTasks: 0,
    };
    return {
      id: String(u._id),
      name: u.name,
      email: u.email,
      phone: u.phone || '',
      title: u.title,
      role: u.role,
      status: u.status,
      mustChangePassword: Boolean(u.mustChangePassword),
      activeTasks: w.activeTasks,
      overdueTasks: w.overdueTasks,
      tasksWorkedOn: w.tasksWorkedOn,
      completedTasks: w.completedTasks,
      lastActivityAt: u.lastActivityAt ? u.lastActivityAt.toISOString() : null,
    };
  });

  return (
    <AppShell user={user} {...counts}>
      <AdminEmployeesView initialEmployees={initialEmployees} currentUserId={user.id} />
    </AppShell>
  );
}
