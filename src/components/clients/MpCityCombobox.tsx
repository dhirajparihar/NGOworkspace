'use client';

import React, { useEffect, useId, useMemo, useRef, useState } from 'react';
import { Check, ChevronDown, Search, X } from 'lucide-react';
import { cn } from '@/lib/utils';
import { INDIA_CITIES } from '@/models/constants';

export function MpCityCombobox({
  value,
  onChange,
  placeholder = 'Search & select city...',
  ariaLabel = 'City',
  size = 'md',
}: {
  value: string;
  onChange: (city: string) => void;
  placeholder?: string;
  ariaLabel?: string;
  size?: 'sm' | 'md';
}) {
  const listboxId = useId();
  const rootRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState(value);
  const [activeIndex, setActiveIndex] = useState(0);

  useEffect(() => {
    setQuery(value);
  }, [value]);

  useEffect(() => {
    function handleOutside(e: MouseEvent) {
      if (rootRef.current && !rootRef.current.contains(e.target as Node)) {
        setOpen(false);
        setQuery(value);
      }
    }
    document.addEventListener('mousedown', handleOutside);
    return () => document.removeEventListener('mousedown', handleOutside);
  }, [value]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q || (value && q === value.toLowerCase())) {
      return [...INDIA_CITIES];
    }
    return INDIA_CITIES.filter((c) => c.toLowerCase().includes(q));
  }, [query, value]);

  function selectCity(city: string) {
    onChange(city);
    setQuery(city);
    setOpen(false);
  }

  function handleKeyDown(e: React.KeyboardEvent<HTMLInputElement>) {
    if (!open && (e.key === 'ArrowDown' || e.key === 'Enter')) {
      e.preventDefault();
      setOpen(true);
      setActiveIndex(0);
      return;
    }
    if (!open) return;

    if (e.key === 'ArrowDown') {
      e.preventDefault();
      setActiveIndex((prev) => Math.min(filtered.length - 1, prev + 1));
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      setActiveIndex((prev) => Math.max(0, prev - 1));
    } else if (e.key === 'Enter') {
      e.preventDefault();
      const target = filtered[activeIndex];
      if (target) selectCity(target);
    } else if (e.key === 'Escape') {
      e.preventDefault();
      setOpen(false);
      setQuery(value);
    }
  }

  return (
    <div ref={rootRef} className="relative">
      <div className="relative">
        <Search
          className="w-3.5 h-3.5 text-outline absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none"
          aria-hidden="true"
        />
        <input
          ref={inputRef}
          type="text"
          role="combobox"
          aria-label={ariaLabel}
          aria-expanded={open}
          aria-controls={listboxId}
          aria-autocomplete="list"
          value={query}
          placeholder={placeholder}
          onFocus={() => {
            setOpen(true);
            setActiveIndex(0);
          }}
          onBlur={() => {
            // Strict selection: discard any unticked free-text input when focus leaves
            setOpen(false);
            setQuery(value);
          }}
          onChange={(e) => {
            const next = e.target.value;
            setQuery(next);
            setOpen(true);
            setActiveIndex(0);
            if (next === '') {
              onChange('');
            }
          }}
          onKeyDown={handleKeyDown}
          className={cn(
            'w-full rounded border border-outline-variant bg-surface pl-8 pr-12 font-body text-on-surface placeholder:text-outline focus:border-primary focus:ring-1 focus:ring-primary focus:outline-none',
            size === 'sm' ? 'py-1.5 text-body-md' : 'py-1.5 text-body-md'
          )}
        />
        <div className="absolute right-2 top-1/2 -translate-y-1/2 flex items-center gap-1">
          {value && (
            <button
              type="button"
              onMouseDown={(e) => e.preventDefault()}
              onClick={() => {
                onChange('');
                setQuery('');
                inputRef.current?.focus();
              }}
              aria-label="Clear city"
              className="p-0.5 text-on-surface-variant hover:text-on-surface rounded"
            >
              <X className="w-3.5 h-3.5" aria-hidden="true" />
            </button>
          )}
          <button
            type="button"
            onMouseDown={(e) => e.preventDefault()}
            onClick={() => setOpen((prev) => !prev)}
            aria-label="Toggle cities list"
            className="p-0.5 text-on-surface-variant hover:text-on-surface rounded"
          >
            <ChevronDown className="w-3.5 h-3.5" aria-hidden="true" />
          </button>
        </div>
      </div>

      {open && (
        <ul
          id={listboxId}
          role="listbox"
          className="absolute z-50 mt-1 max-h-56 w-full overflow-y-auto rounded-md border border-outline-variant bg-surface shadow-overlay py-1"
        >
          {filtered.length === 0 ? (
            <li className="px-gutter-md py-2 font-body text-body-sm text-on-surface-variant">
              No listed cities match &ldquo;{query}&rdquo;. Select a city from the list.
            </li>
          ) : (
            filtered.map((city, idx) => {
              const selected = city === value;
              const active = idx === activeIndex;
              return (
                <li
                  key={city}
                  role="option"
                  aria-selected={selected}
                  onMouseDown={(e) => {
                    e.preventDefault();
                    selectCity(city);
                  }}
                  onMouseEnter={() => setActiveIndex(idx)}
                  className={cn(
                    'flex items-center justify-between px-gutter-md py-1.5 font-body text-body-md cursor-pointer',
                    active ? 'bg-surface-container-low text-on-surface' : 'text-on-surface',
                    selected && 'font-label text-primary'
                  )}
                >
                  <span>{city}</span>
                  {selected && <Check className="w-3.5 h-3.5 text-primary" aria-hidden="true" />}
                </li>
              );
            })
          )}
        </ul>
      )}
    </div>
  );
}

export { MpCityCombobox as CityCombobox };
