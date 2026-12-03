'use client';

import { RouteErrorFallback } from '@/components/layout/WorkspaceFeedback';

export default function ErrorBoundary({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  return <RouteErrorFallback error={error} reset={reset} />;
}
