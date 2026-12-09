'use client';

import React from 'react';
import { ChevronLeft, ChevronRight } from 'lucide-react';
import { Button } from './Button';

export interface PaginationMeta {
  page: number;
  limit: number;
  totalItems: number;
  totalPages: number;
}

export function PaginationControls({
  pagination,
  loading = false,
  itemLabel = 'records',
  onPageChange,
}: {
  pagination: PaginationMeta;
  loading?: boolean;
  itemLabel?: string;
  onPageChange: (nextPage: number) => void;
}) {
  const { page, limit, totalItems, totalPages } = pagination;
  if (totalItems === 0) return null;

  const start = (page - 1) * limit + 1;
  const end = Math.min(totalItems, page * limit);

  return (
    <div className="px-gutter-lg py-gutter-sm border-t border-outline-variant bg-surface-container-low flex flex-wrap items-center justify-between gap-gutter-sm shrink-0">
      <p className="font-body text-body-sm text-on-surface-variant tabular-nums">
        Showing <span className="font-label text-on-surface">{start}</span>–
        <span className="font-label text-on-surface">{end}</span> of{' '}
        <span className="font-label text-on-surface">{totalItems}</span> {itemLabel}
      </p>

      {totalPages > 1 && (
        <div className="flex items-center gap-gutter-xs">
          <Button
            type="button"
            size="sm"
            variant="secondary"
            disabled={loading || page <= 1}
            onClick={() => onPageChange(page - 1)}
            aria-label="Previous page"
          >
            <ChevronLeft className="w-4 h-4" />
            <span>Prev</span>
          </Button>
          <span className="px-gutter-sm font-label text-label-md text-on-surface tabular-nums">
            Page {page} of {totalPages}
          </span>
          <Button
            type="button"
            size="sm"
            variant="secondary"
            disabled={loading || page >= totalPages}
            onClick={() => onPageChange(page + 1)}
            aria-label="Next page"
          >
            <span>Next</span>
            <ChevronRight className="w-4 h-4" />
          </Button>
        </div>
      )}
    </div>
  );
}
