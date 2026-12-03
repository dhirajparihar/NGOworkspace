import { ShieldAlert } from 'lucide-react';
import { ErrorStateView } from '@/components/layout/ErrorStateView';

export default function ForbiddenPage() {
  return (
    <ErrorStateView
      code="ERROR 403"
      title="Access Restricted"
      description="This page requires Admin permissions. Your account is signed in as an Employee, so workspace configuration and administrative views are restricted."
      icon={<ShieldAlert className="w-6 h-6" aria-hidden="true" />}
      iconTone="error"
      primaryLabel="Go to My Dashboard"
      primaryHref="/workspace"
      secondaryLabel="View My Tasks"
      secondaryHref="/workspace/tasks"
    />
  );
}
