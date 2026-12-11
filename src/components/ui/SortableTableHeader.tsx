'use client';

import React from 'react';
import { ArrowDown, ArrowUp, ArrowUpDown } from 'lucide-react';
import { cn } from '@/lib/utils';

export type TableSortDirection = 'asc' | 'desc';

export function SortableTableHeader<K extends string>({
  label,
  sortKey,
  activeSortKey,
  sortDir,
  onSort,
  align = 'left',
  className,
}: {
  label: string;
  sortKey: K;
  activeSortKey: K | null;
  sortDir: TableSortDirection;
  onSort: (key: K) => void;
  align?: 'left' | 'center' | 'right';
  className?: string;
}) {
  const isActive = activeSortKey === sortKey;

  return (
    <th
      aria-sort={isActive ? (sortDir === 'asc' ? 'ascending' : 'descending') : 'none'}
      className={cn(
        'whitespace-nowrap select-none',
        align === 'right' && 'text-right',
        align === 'center' && 'text-center',
        className
      )}
    >
      <button
        type="button"
        onClick={() => onSort(sortKey)}
        className={cn(
          'group inline-flex items-center gap-1 transition-colors focus-visible:outline-none focus-visible:text-primary',
          align === 'right' && 'flex-row-reverse',
          isActive ? 'text-primary' : 'text-on-surface-variant hover:text-on-surface'
        )}
      >
        <span>{label}</span>
        {isActive ? (
          sortDir === 'asc' ? (
            <ArrowUp className="w-3.5 h-3.5 text-primary shrink-0" aria-hidden="true" />
          ) : (
            <ArrowDown className="w-3.5 h-3.5 text-primary shrink-0" aria-hidden="true" />
          )
        ) : (
          <ArrowUpDown
            className="w-3 h-3 opacity-35 group-hover:opacity-90 shrink-0 transition-opacity"
            aria-hidden="true"
          />
        )}
      </button>
    </th>
  );
}
