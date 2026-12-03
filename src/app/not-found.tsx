import { SearchX } from 'lucide-react';
import { ErrorStateView } from '@/components/layout/ErrorStateView';

export default function NotFoundPage() {
  return (
    <ErrorStateView
      code="ERROR 404"
      title="Resource Not Found"
      description="The page or deliverable you requested could not be found or has been archived by an administrator."
      icon={<SearchX className="w-6 h-6" aria-hidden="true" />}
      iconTone="neutral"
      primaryLabel="Return to Workspace"
      primaryHref="/"
    />
  );
}
