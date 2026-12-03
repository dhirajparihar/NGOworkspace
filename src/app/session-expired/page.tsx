import { Clock } from 'lucide-react';
import { ErrorStateView } from '@/components/layout/ErrorStateView';

export default function SessionExpiredPage() {
  return (
    <ErrorStateView
      code="SESSION TIMEOUT"
      title="Session Expired"
      description="For your organization’s security, you were signed out after inactivity. Sign in again to resume your work."
      icon={<Clock className="w-6 h-6" aria-hidden="true" />}
      iconTone="warning"
      primaryLabel="Sign In Again"
      primaryHref="/login?state=session-expired"
    />
  );
}
