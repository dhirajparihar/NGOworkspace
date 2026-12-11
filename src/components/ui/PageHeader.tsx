import React from 'react';
import { cn } from '@/lib/utils';

interface PageHeaderProps {
  title?: React.ReactNode;
  subtitle?: React.ReactNode;
  badge?: React.ReactNode;
  tabs?: React.ReactNode;
  breadcrumb?: React.ReactNode;
  actions?: React.ReactNode;
  className?: string;
}

export function PageHeader({
  title,
  subtitle,
  badge,
  tabs,
  breadcrumb,
  actions,
  className,
}: PageHeaderProps) {
  return (
    <header
      className={cn(
        'sticky top-0 z-20 min-h-[52px] px-gutter-lg lg:px-gutter-xl py-gutter-sm border-b border-outline-variant bg-surface flex flex-wrap items-center justify-between gap-gutter-sm shrink-0',
        className
      )}
    >
      <div className="min-w-0">
        {breadcrumb && <div className="mb-0.5">{breadcrumb}</div>}
        <div className="flex flex-wrap items-center gap-gutter-sm min-w-0">
          {title && <h1 className="font-headline text-headline-md text-on-surface truncate">{title}</h1>}
          {badge}
          {tabs}
          {subtitle && (
            <>
              <span className="hidden xl:inline-block h-4 w-px bg-outline-variant" aria-hidden="true" />
              <span className="hidden xl:inline-block font-body text-body-md text-on-surface-variant truncate">
                {subtitle}
              </span>
            </>
          )}
        </div>
      </div>

      {actions && <div className="flex flex-wrap items-center gap-gutter-sm shrink-0">{actions}</div>}
    </header>
  );
}
