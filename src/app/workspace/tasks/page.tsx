import { requirePageAuth } from '@/lib/auth/session';
import { getShellCounts } from '@/lib/services/shell-counts';
import { getTasksWorkspaceData } from '@/lib/services/task-view-service';
import { AppShell } from '@/components/layout/AppShell';
import { TaskWorkspaceView } from '@/components/tasks/TaskWorkspaceView';
import type { TaskWorkspaceInitialFilters } from '@/lib/tasks/task-workspace-helpers';

export default async function EmployeeTasksPage({
  searchParams,
}: {
  searchParams: Promise<TaskWorkspaceInitialFilters>;
}) {
  const { user } = await requirePageAuth();
  const sp = await searchParams;

  const [counts, data] = await Promise.all([
    getShellCounts(user),
    getTasksWorkspaceData({ includeOlderCompleted: sp.completed === 'all' }),
  ]);

  return (
    <AppShell user={user} {...counts}>
      <TaskWorkspaceView
        mode={user.role === 'ADMIN' ? 'admin' : 'employee'}
        initialTasks={data.initialTasks}
        clients={data.clients}
        services={data.services}
        teammates={data.teammates}
        currentUser={{ id: user.id, name: user.name }}
        requireHandoverNote={data.requireHandoverNote}
        initialScope={sp.scope}
        initialFilters={sp}
        hiddenCompletedCount={data.hiddenCompletedCount}
        includeOlderCompleted={data.includeOlderCompleted}
      />
    </AppShell>
  );
}
