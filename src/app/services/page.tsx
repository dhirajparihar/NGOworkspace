import { requirePageAuth } from '@/lib/auth/session';
import { getShellCounts } from '@/lib/services/shell-counts';
import { getEffectiveServiceFees } from '@/lib/services/service-fees';
import { connectDB } from '@/lib/db';
import { ServiceCategory, Task } from '@/models';
import { AppShell } from '@/components/layout/AppShell';
import {
  ServiceItemDTO,
  ServicesWorkspaceView,
} from '@/components/services/ServicesWorkspaceView';

export const dynamic = 'force-dynamic';

export default async function ServicesPage() {
  const { user } = await requirePageAuth();
  await connectDB();

  const [counts, services, taskStats] = await Promise.all([
    getShellCounts(user),
    ServiceCategory.find().sort({ sortOrder: 1, name: 1 }).lean(),
    Task.aggregate([
      { $match: { status: { $ne: 'ARCHIVED' } } },
      {
        $group: {
          _id: '$serviceCategoryId',
          activeTasks: { $sum: { $cond: [{ $ne: ['$status', 'COMPLETED'] }, 1, 0] } },
          totalTasks: { $sum: 1 },
        },
      },
    ]),
  ]);

  const statMap = new Map(
    taskStats.map((s) => [
      String(s._id),
      { activeTasks: s.activeTasks as number, totalTasks: s.totalTasks as number },
    ])
  );

  const initialServices: ServiceItemDTO[] = services.map((s) => {
    const st = statMap.get(String(s._id)) ?? { activeTasks: 0, totalTasks: 0 };
    return {
      id: String(s._id),
      name: s.name,
      price: s.price ?? null,
      feeStructure: getEffectiveServiceFees(s),
      durationDays: s.durationDays ?? null,
      requiredDocuments: s.requiredDocuments || [],
      defaultChecklistSteps: s.defaultChecklistSteps || [],
      sortOrder: s.sortOrder,
      isActive: s.isActive,
      activeTasks: st.activeTasks,
      totalTasks: st.totalTasks,
    };
  });

  return (
    <AppShell user={user} {...counts}>
      <ServicesWorkspaceView
        initialServices={initialServices}
        isAdmin={user.role === 'ADMIN'}
      />
    </AppShell>
  );
}
