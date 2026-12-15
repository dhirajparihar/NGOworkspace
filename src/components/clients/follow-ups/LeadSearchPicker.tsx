'use client';

import React, { useEffect, useRef, useState } from 'react';
import { Loader2, Search, X } from 'lucide-react';
import { ClientType } from '@/models/constants';

export interface SelectedLeadOption {
  id: string;
  label: string;
  clientType: ClientType;
}

interface SearchHit {
  id: string;
  title: string;
  subtitle: string;
  clientType: ClientType;
}

export function LeadSearchPicker({
  value,
  onChange,
  localFallbackOptions = [],
  placeholder = 'Search lead or NGO by name / mobile...',
}: {
  value: SelectedLeadOption | null;
  onChange: (next: SelectedLeadOption | null) => void;
  localFallbackOptions?: SelectedLeadOption[];
  placeholder?: string;
}) {
  const [query, setQuery] = useState('');
  const [open, setOpen] = useState(false);
  const [loading, setLoading] = useState(false);
  const [results, setResults] = useState<SearchHit[]>([]);
  const rootRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    function handleOutside(e: MouseEvent) {
      if (rootRef.current && !rootRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    }
    document.addEventListener('mousedown', handleOutside);
    return () => document.removeEventListener('mousedown', handleOutside);
  }, []);

  useEffect(() => {
    const trimmed = query.trim();
    if (trimmed.length < 2) {
      setResults(
        localFallbackOptions.slice(0, 6).map((opt) => ({
          id: opt.id,
          title: opt.label,
          subtitle: '',
          clientType: opt.clientType,
        }))
      );
      setLoading(false);
      return;
    }

    const controller = new AbortController();
    const timer = setTimeout(async () => {
      setLoading(true);
      try {
        const res = await fetch(`/api/search?q=${encodeURIComponent(trimmed)}`, {
          signal: controller.signal,
        });
        if (!res.ok) return;
        const data = await res.json();
        setResults(Array.isArray(data.clients) ? data.clients : []);
      } catch (err) {
        if ((err as Error).name !== 'AbortError') {
          setResults([]);
        }
      } finally {
        setLoading(false);
      }
    }, 200);

    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [query, localFallbackOptions]);

  if (value) {
    return (
      <div className="flex items-center justify-between gap-2 px-2.5 py-1.5 rounded border border-primary/40 bg-primary-container/20">
        <span className="font-label text-label-md text-on-surface truncate">{value.label}</span>
        <button
          type="button"
          onClick={() => {
            onChange(null);
            setQuery('');
          }}
          aria-label="Clear selected lead"
          className="text-outline hover:text-on-surface shrink-0"
        >
          <X className="w-3.5 h-3.5" aria-hidden="true" />
        </button>
      </div>
    );
  }

  return (
    <div ref={rootRef} className="relative">
      <Search
        className="w-3.5 h-3.5 text-outline absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none"
        aria-hidden="true"
      />
      <input
        type="text"
        value={query}
        onFocus={() => setOpen(true)}
        onChange={(e) => {
          setQuery(e.target.value);
          setOpen(true);
        }}
        placeholder={placeholder}
        className="w-full pl-8 pr-7 py-1.5 rounded border border-outline-variant bg-surface font-body text-body-sm text-on-surface focus:border-primary focus:outline-none"
      />
      {loading && (
        <Loader2
          className="w-3.5 h-3.5 text-outline animate-spin absolute right-2.5 top-1/2 -translate-y-1/2"
          aria-hidden="true"
        />
      )}

      {open && (
        <div className="absolute left-0 right-0 top-full mt-1 rounded-md border border-outline-variant bg-surface shadow-overlay max-h-56 overflow-y-auto divide-y divide-outline-variant z-30">
          {results.length === 0 ? (
            <p className="px-3 py-2 font-body text-body-sm text-outline">
              {query.trim().length < 2 ? 'Type at least 2 characters...' : 'No leads found.'}
            </p>
          ) : (
            results.map((hit) => (
              <button
                key={hit.id}
                type="button"
                onClick={() => {
                  onChange({
                    id: hit.id,
                    label: hit.title,
                    clientType: hit.clientType,
                  });
                  setOpen(false);
                }}
                className="w-full text-left px-3 py-1.5 hover:bg-surface-container-low transition-colors"
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="font-label text-label-md text-on-surface truncate">
                    {hit.title}
                  </span>
                  <span className="font-label text-[10px] text-outline shrink-0">
                    {hit.clientType === 'LEAD' ? 'Lead' : 'Client'}
                  </span>
                </div>
                {hit.subtitle && (
                  <p className="font-body text-body-sm text-outline truncate">{hit.subtitle}</p>
                )}
              </button>
            ))
          )}
        </div>
      )}
    </div>
  );
}

