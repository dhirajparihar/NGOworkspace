'use client';

import React, { useMemo, useState } from 'react';
import Link from 'next/link';
import { Search, X } from 'lucide-react';
import { computeServiceFeeTotals, ServiceFeeItemDTO } from '@/lib/services/service-fees';
import { cn, formatInr } from '@/lib/utils';

export interface MultiServiceOptionDTO {
  id: string;
  name: string;
  price?: number | null;
  feeStructure?: ServiceFeeItemDTO[];
  durationDays?: number | null;
  requiredDocuments?: string[];
  defaultChecklistSteps: string[];
}

export function TaskMultiServiceSection({
  services,
  selectedServiceIds,
  activeTaskCodesByService,
  onToggleService,
  onClearAll,
}: {
  services: MultiServiceOptionDTO[];
  selectedServiceIds: string[];
  activeTaskCodesByService?: Record<string, string[]>;
  onToggleService: (serviceId: string) => void;
  onClearAll: () => void;
}) {
  const [query, setQuery] = useState('');

  const filteredServices = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return services;
    return services.filter((s) => s.name.toLowerCase().includes(q));
  }, [services, query]);

  const selectedServices = useMemo(
    () =>
      selectedServiceIds
        .map((id) => services.find((s) => s.id === id))
        .filter((s): s is MultiServiceOptionDTO => Boolean(s)),
    [services, selectedServiceIds]
  );

  const selectedFeeTotals = useMemo(() => {
    let prof = 0;
    let stat = 0;
    for (const svc of selectedServices) {
      const t = computeServiceFeeTotals(svc);
      prof += t.professionalTotal;
      stat += t.statutoryTotal;
    }
    return { prof, stat, total: prof + stat };
  }, [selectedServices]);

  return (
    <div className="space-y-2.5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <span className="font-label text-label-md text-on-surface uppercase tracking-wider">
          2. Services <span className="text-error">*</span>
        </span>
        <div className="flex items-center gap-2">
          <span className="px-2.5 py-0.5 rounded-full bg-surface-container font-label text-label-sm text-on-surface tabular-nums">
            {selectedServices.length} selected
            {selectedFeeTotals.total > 0
              ? selectedFeeTotals.stat > 0
                ? ` · ${formatInr(selectedFeeTotals.total)} (Prof ${formatInr(selectedFeeTotals.prof)} + Govt ${formatInr(selectedFeeTotals.stat)})`
                : ` · ${formatInr(selectedFeeTotals.total)}`
              : ''}
          </span>
          {selectedServices.length > 0 && (
            <button
              type="button"
              onClick={onClearAll}
              className="font-label text-label-sm text-primary hover:underline"
            >
              Clear all
            </button>
          )}
        </div>
      </div>

      {/* Full-width Search Bar */}
      <div className="relative">
        <Search
          className="w-4 h-4 text-outline absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none"
          aria-hidden="true"
        />
        <input
          type="text"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="Search services by name (e.g. 12A, 80G, FCRA, CSR-1)..."
          className="w-full pl-9 pr-9 py-2 rounded-md border border-outline-variant bg-surface text-on-surface font-body text-body-md focus:border-primary focus:ring-1 focus:ring-primary focus:outline-none"
        />
        {query && (
          <button
            type="button"
            onClick={() => setQuery('')}
            aria-label="Clear service search"
            className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 rounded text-outline hover:text-on-surface"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        )}
      </div>

      {/* Selected Services Strip (Always Visible) */}
      {selectedServices.length > 0 && (
        <div className="rounded-md border border-primary/25 bg-primary-container/15 px-2.5 py-2 flex flex-wrap items-center gap-1.5">
          <span className="font-label text-label-sm text-on-surface-variant mr-1">Selected:</span>
          {selectedServices.map((svc) => (
            <button
              key={svc.id}
              type="button"
              onClick={() => onToggleService(svc.id)}
              title={`Remove ${svc.name}`}
              className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full border border-primary/35 bg-surface text-on-surface font-label text-label-sm hover:border-error/60 hover:text-error transition-colors"
            >
              <span>{svc.name}</span>
              {svc.price !== null && svc.price !== undefined && (
                <span className="text-outline tabular-nums">({formatInr(svc.price)})</span>
              )}
              <X className="w-3 h-3 text-outline" />
            </button>
          ))}
        </div>
      )}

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
            const activeCodes = activeTaskCodesByService?.[svc.id] || [];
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
                <div className="min-w-0 flex-1">
                  <span className="font-label text-label-md text-on-surface truncate block">
                    {svc.name}
                  </span>
                  {activeCodes.length > 0 && (
                    <span
                      title={`Client already has active task(s): ${activeCodes.join(', ')}`}
                      className="inline-block mt-0.5 px-1.5 py-0.5 rounded bg-warning-container text-on-warning-container font-mono text-[10px] leading-tight"
                    >
                      Active: {activeCodes[0]}
                      {activeCodes.length > 1 ? ` +${activeCodes.length - 1}` : ''}
                    </span>
                  )}
                </div>
                {svc.price !== null && svc.price !== undefined && (
                  <div className="text-right shrink-0">
                    <span className="font-body text-body-sm text-outline tabular-nums block">
                      {formatInr(svc.price)}
                    </span>
                    {svc.feeStructure && svc.feeStructure.length > 1 && (
                      <span className="font-label text-[10px] text-outline block">
                        {svc.feeStructure.length} fees
                      </span>
                    )}
                  </div>
                )}
              </label>
            );
          })}
        </div>
      )}
    </div>
  );
}
