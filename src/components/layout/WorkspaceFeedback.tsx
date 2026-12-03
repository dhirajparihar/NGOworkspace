'use client';

import React from 'react';
import Link from 'next/link';
import { AlertTriangle, RotateCcw } from 'lucide-react';
import { Button } from '@/components/ui/Button';

export function WorkspaceLoadingSkeleton() {
  return (
    <div className="flex-1 flex flex-col bg-background animate-pulse" aria-busy="true">
      <div className="h-[52px] px-gutter-lg lg:px-gutter-xl border-b border-outline-variant bg-surface flex items-center justify-between">
        <div className="h-5 w-44 rounded bg-surface-container-high" />
        <div className="h-8 w-28 rounded bg-surface-container" />
      </div>

      <div className="p-gutter-lg lg:p-gutter-xl space-y-gutter-lg">
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-gutter-md">
          {Array.from({ length: 4 }).map((_, idx) => (
            <div
              key={idx}
              className="h-20 rounded-lg border border-outline-variant bg-surface p-gutter-md space-y-3"
            >
              <div className="h-3 w-24 rounded bg-surface-container" />
              <div className="h-6 w-12 rounded bg-surface-container-high" />
            </div>
          ))}
        </div>

        <div className="rounded-lg border border-outline-variant bg-surface p-gutter-lg space-y-gutter-md">
          <div className="h-4 w-40 rounded bg-surface-container-high" />
          <div className="space-y-gutter-sm">
            {Array.from({ length: 5 }).map((_, idx) => (
              <div key={idx} className="h-10 rounded bg-surface-container" />
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}

export function RouteErrorFallback({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  return (
    <div className="flex-1 flex items-center justify-center p-gutter-lg bg-background min-h-[60vh]">
      <section className="w-full max-w-md rounded-lg border border-outline-variant bg-surface p-gutter-xl text-center space-y-gutter-md">
        <div className="w-11 h-11 mx-auto rounded-full bg-error-container text-on-error-container flex items-center justify-center">
          <AlertTriangle className="w-5 h-5" aria-hidden="true" />
        </div>
        <div className="space-y-1">
          <h2 className="font-headline text-headline-md text-on-surface">
            Unable to load workspace view
          </h2>
          <p className="font-body text-body-md text-on-surface-variant">
            {error.message || 'An unexpected error occurred while loading this page.'}
          </p>
        </div>
        <div className="flex items-center justify-center gap-gutter-sm pt-gutter-xs">
          <Button onClick={reset}>
            <RotateCcw className="w-4 h-4" />
            <span>Try Again</span>
          </Button>
          <Link
            href="/"
            className="inline-flex items-center px-gutter-md py-1.5 rounded border border-outline-variant bg-surface text-on-surface hover:bg-surface-container-low font-label text-label-lg"
          >
            Home
          </Link>
        </div>
      </section>
    </div>
  );
}
