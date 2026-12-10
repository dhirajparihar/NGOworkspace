'use client';

import React, { useMemo, useState } from 'react';
import Link from 'next/link';
import { Clock, FileText, Search, X } from 'lucide-react';
import { calculateDueDateFromDuration, cn, formatDate, formatInr } from '@/lib/utils';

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

  const selectedServices = useMemo(
    () =>
      selectedServiceIds
        .map((id) => services.find((s) => s.id === id))
        .filter((s): s is MultiServiceOptionDTO => Boolean(s)),
    [services, selectedServiceIds]
  );

  const totalFee = useMemo(
    () => selectedServices.reduce((sum, s) => sum + Number(s.price ?? 0), 0),
    [selectedServices]
  );

  return (
    <div className="space-y-gutter-md">
      <div className="flex flex-wrap items-center justify-between gap-gutter-sm">
        <label className="block font-label text-label-lg text-on-surface">
          Services (Select One or More) <span className="text-error">*</span>
        </label>
        <div className="flex items-center gap-2">
          <span className="px-2 py-0.5 rounded-full bg-surface-container font-label text-label-sm text-on-surface tabular-nums">
            {selectedServices.length} selected
            {totalFee > 0 ? ` · ${formatInr(totalFee)}` : ''}
          </span>
          {selectedServices.length > 0 && (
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

      {/* Selected Service Chips */}
      {selectedServices.length > 0 && (
        <div className="flex flex-wrap gap-1.5">
          {selectedServices.map((svc) => (
            <button
              key={svc.id}
              type="button"
              onClick={() => onToggleService(svc.id)}
              className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full border border-primary/30 bg-primary-container/35 text-on-surface font-label text-label-sm hover:bg-primary-container/60"
            >
              <span>{svc.name}</span>
              <X className="w-3 h-3 text-outline" />
            </button>
          ))}
        </div>
      )}

      {/* Search Services */}
      <div className="relative">
        <Search
          className="w-4 h-4 text-outline absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none"
          aria-hidden="true"
        />
        <input
          type="text"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="Search services..."
          className="w-full pl-9 pr-gutter-md py-1.5 rounded border border-outline-variant bg-surface text-on-surface font-body text-body-md focus:border-primary focus:ring-1 focus:ring-primary"
        />
      </div>

      {/* 2-Column Checkbox Grid */}
      {services.length === 0 ? (
        <p className="font-body text-body-sm text-error">
          No active services. Add or activate one in the{' '}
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
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-gutter-sm max-h-[260px] overflow-y-auto pr-1">
          {filteredServices.map((svc) => {
            const checked = selectedServiceIds.includes(svc.id);
            return (
              <label
                key={svc.id}
                className={cn(
                  'flex items-start gap-2.5 rounded-md border p-gutter-sm cursor-pointer transition-colors',
                  checked
                    ? 'border-primary bg-primary-container/20'
                    : 'border-outline-variant bg-surface hover:bg-surface-container-low'
                )}
              >
                <input
                  type="checkbox"
                  checked={checked}
                  onChange={() => onToggleService(svc.id)}
                  className="mt-0.5 w-4 h-4 rounded border-outline bg-surface text-primary focus:ring-primary shrink-0"
                />
                <div className="min-w-0 flex-1 space-y-0.5">
                  <div className="font-label text-label-md text-on-surface leading-snug">
                    {svc.name}
                  </div>
                  <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 font-body text-body-sm text-on-surface-variant tabular-nums">
                    {svc.price !== null && svc.price !== undefined && (
                      <span>{formatInr(svc.price)}</span>
                    )}
                    {svc.durationDays ? (
                      <span className="inline-flex items-center gap-0.5">
                        <Clock className="w-3 h-3 text-outline" />+{svc.durationDays}d
                      </span>
                    ) : null}
                    {svc.defaultChecklistSteps.length > 0 && (
                      <span>{svc.defaultChecklistSteps.length} steps</span>
                    )}
                  </div>
                </div>
              </label>
            );
          })}
        </div>
      )}

      {/* Breakdown when 1+ services selected */}
      {selectedServices.length === 1 && (
        <div className="rounded-md border border-outline-variant bg-surface-container-low p-gutter-md space-y-gutter-xs">
          <div className="flex flex-wrap items-center gap-gutter-md font-label text-label-sm text-on-surface">
            <span>{selectedServices[0].name}</span>
            {selectedServices[0].price !== null && selectedServices[0].price !== undefined && (
              <span className="px-2 py-0.5 rounded bg-surface border border-outline-variant tabular-nums">
                Fee: {formatInr(selectedServices[0].price)}
              </span>
            )}
            {selectedServices[0].durationDays && (
              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-surface border border-outline-variant tabular-nums">
                <Clock className="w-3 h-3 text-outline" aria-hidden="true" />
                <span>
                  Est. {selectedServices[0].durationDays} day
                  {selectedServices[0].durationDays === 1 ? '' : 's'}
                </span>
              </span>
            )}
          </div>
          {selectedServices[0].requiredDocuments &&
            selectedServices[0].requiredDocuments.length > 0 && (
              <div className="flex items-start gap-1.5 font-body text-body-sm text-on-surface-variant">
                <FileText className="w-3.5 h-3.5 text-primary shrink-0 mt-0.5" aria-hidden="true" />
                <span>
                  <strong>Required Docs:</strong>{' '}
                  {selectedServices[0].requiredDocuments.join(', ')}
                </span>
              </div>
            )}
        </div>
      )}

      {selectedServices.length > 1 && (
        <div className="rounded-md border border-outline-variant bg-surface-container-low p-gutter-md space-y-1.5">
          <div className="font-label text-label-sm text-on-surface">
            {selectedServices.length} separate tasks will be created (each loads its own checklist):
          </div>
          <ul className="space-y-1 font-body text-body-sm text-on-surface-variant">
            {selectedServices.map((s, idx) => (
              <li key={s.id} className="flex items-center justify-between gap-2 tabular-nums">
                <span className="truncate">
                  {idx + 1}. {s.name} ({s.defaultChecklistSteps.length} steps)
                </span>
                <span className="shrink-0 text-outline">
                  Default due {formatDate(`${calculateDueDateFromDuration(s.durationDays)}T00:00:00.000Z`)}
                </span>
              </li>
            ))}
          </ul>
        </div>
      )}
    </div>
  );
}
