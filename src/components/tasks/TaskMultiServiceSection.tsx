'use client';

import React, { useMemo, useState } from 'react';
import Link from 'next/link';
import { Search } from 'lucide-react';
import { cn, formatInr } from '@/lib/utils';

export interface MultiServiceOptionDTO {
  id: string;
  name: string;
  price?: number | null;
  durationDays?: number | null;
  requiredDocuments?: string[];
  defaultChecklistSteps: string[];
}

export function TaskMultiServiceSection({
  services,
  selectedServiceIds,
  onToggleService,
  onClearAll,
}: {
  services: MultiServiceOptionDTO[];
  selectedServiceIds: string[];
  onToggleService: (serviceId: string) => void;
  onClearAll: () => void;
}) {
  const [query, setQuery] = useState('');

  const filteredServices = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return services;
    return services.filter((s) => s.name.toLowerCase().includes(q));
  }, [services, query]);

  const totalFee = useMemo(
    () =>
      selectedServiceIds.reduce((sum, id) => {
        const svc = services.find((s) => s.id === id);
        return sum + Number(svc?.price ?? 0);
      }, 0),
    [services, selectedServiceIds]
  );

  return (
    <div className="space-y-2.5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <span className="font-label text-label-md text-on-surface uppercase tracking-wider">
          2. Services <span className="text-error">*</span>
        </span>
        <div className="flex items-center gap-2">
          <div className="relative w-48 sm:w-56">
            <Search
              className="w-3.5 h-3.5 text-outline absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none"
              aria-hidden="true"
            />
            <input
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Filter services..."
              className="w-full pl-8 pr-2.5 py-1 rounded border border-outline-variant bg-surface text-on-surface font-body text-body-sm focus:border-primary focus:outline-none"
            />
          </div>
          <span className="px-2 py-0.5 rounded-full bg-surface-container font-label text-label-sm text-on-surface tabular-nums">
            {selectedServiceIds.length}
            {totalFee > 0 ? ` · ${formatInr(totalFee)}` : ''}
          </span>
          {selectedServiceIds.length > 0 && (
            <button
              type="button"
              onClick={onClearAll}
              className="font-label text-label-sm text-primary hover:underline"
            >
              Clear
            </button>
          )}
        </div>
      </div>

      {services.length === 0 ? (
        <p className="font-body text-body-sm text-error">
          No active services. Add one in the{' '}
          <Link href="/services" className="underline font-label">
            Services
          </Link>{' '}
          tab.
        </p>
      ) : filteredServices.length === 0 ? (
        <p className="font-body text-body-sm text-on-surface-variant py-2">
          No services match &ldquo;{query}&rdquo;.
        </p>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2 max-h-[216px] overflow-y-auto pr-1">
          {filteredServices.map((svc) => {
            const checked = selectedServiceIds.includes(svc.id);
            return (
              <label
                key={svc.id}
                className={cn(
                  'flex items-center gap-2 rounded-md border px-2.5 py-2 cursor-pointer transition-colors',
                  checked
                    ? 'border-primary bg-primary-container/20'
                    : 'border-outline-variant bg-surface hover:bg-surface-container-low'
                )}
              >
                <input
                  type="checkbox"
                  checked={checked}
                  onChange={() => onToggleService(svc.id)}
                  className="w-4 h-4 rounded border-outline bg-surface text-primary focus:ring-primary shrink-0"
                />
                <span className="font-label text-label-md text-on-surface truncate flex-1">
                  {svc.name}
                </span>
                {svc.price !== null && svc.price !== undefined && (
                  <span className="font-body text-body-sm text-outline tabular-nums shrink-0">
                    {formatInr(svc.price)}
                  </span>
                )}
              </label>
            );
          })}
        </div>
      )}
    </div>
  );
}
