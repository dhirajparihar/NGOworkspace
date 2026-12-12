import React from 'react';
import Link from 'next/link';
import { BrandLogo } from '@/components/ui/BrandLogo';
import { BrandSupportFooter } from '@/components/ui/BrandSupportFooter';
import { cn } from '@/lib/utils';

export function ErrorStateView({
  code,
  title,
  description,
  icon,
  iconTone = 'error',
  primaryLabel,
  primaryHref,
  secondaryLabel,
  secondaryHref,
}: {
  code: string;
  title: string;
  description: string;
  icon: React.ReactNode;
  iconTone?: 'error' | 'warning' | 'neutral';
  primaryLabel: string;
  primaryHref: string;
  secondaryLabel?: string;
  secondaryHref?: string;
}) {
  return (
    <div className="min-h-screen flex flex-col justify-between bg-background">
      <header className="h-[52px] px-gutter-lg lg:px-gutter-xl border-b border-outline-variant bg-surface flex items-center justify-between">
        <div className="flex items-center gap-gutter-sm">
          <BrandLogo size="compact" />
          <span className="font-headline text-headline-sm text-on-surface">NJI Manager</span>
        </div>
        <Link href="/" className="font-label text-label-md text-primary hover:underline">
          Return to Workspace
        </Link>
      </header>

      <main className="flex-1 flex items-center justify-center p-gutter-lg">
        <section className="w-full max-w-md rounded-lg border border-outline-variant bg-surface p-gutter-xl sm:p-section text-center space-y-gutter-lg">
          <div
            className={cn(
              'w-12 h-12 mx-auto rounded-full flex items-center justify-center',
              iconTone === 'error' && 'bg-error-container text-on-error-container',
              iconTone === 'warning' && 'bg-warning-container text-on-warning-container',
              iconTone === 'neutral' && 'bg-surface-container text-on-surface-variant'
            )}
          >
            {icon}
          </div>

          <div className="space-y-gutter-xs">
            <span className="inline-block font-mono text-mono-sm text-outline">{code}</span>
            <h1 className="font-headline text-headline-lg text-on-surface">{title}</h1>
            <p className="font-body text-body-md text-on-surface-variant">{description}</p>
          </div>

          <div className="flex flex-col sm:flex-row items-center justify-center gap-gutter-sm pt-gutter-xs">
            <Link
              href={primaryHref}
              className="w-full sm:w-auto inline-flex items-center justify-center px-gutter-md py-gutter-sm rounded bg-primary text-on-primary font-label text-label-lg hover:opacity-90"
            >
              {primaryLabel}
            </Link>
            {secondaryLabel && secondaryHref && (
              <Link
                href={secondaryHref}
                className="w-full sm:w-auto inline-flex items-center justify-center px-gutter-md py-gutter-sm rounded border border-outline-variant bg-surface text-on-surface hover:bg-surface-container-low font-label text-label-lg"
              >
                {secondaryLabel}
              </Link>
            )}
          </div>
        </section>
      </main>

      <div className="px-gutter-lg py-gutter-md">
        <BrandSupportFooter />
      </div>
    </div>
  );
}
