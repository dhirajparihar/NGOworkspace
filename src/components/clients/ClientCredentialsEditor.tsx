'use client';

import React, { useId, useState } from 'react';
import { Eye, EyeOff, Lock, Plus, Trash2 } from 'lucide-react';
import { Input } from '@/components/ui/FormControls';
import { CREDENTIAL_PORTAL_PRESETS } from '@/models/constants';

export interface CredentialDraftItem {
  portal: string;
  credentialId: string;
  credentialPassword: string;
}

export function ClientCredentialsEditor({
  credentials,
  onChange,
}: {
  credentials: CredentialDraftItem[];
  onChange: (next: CredentialDraftItem[]) => void;
}) {
  const datalistId = useId();
  const [visibleRows, setVisibleRows] = useState<Record<number, boolean>>({});

  function updateRow(idx: number, patch: Partial<CredentialDraftItem>) {
    const next = credentials.map((item, i) => (i === idx ? { ...item, ...patch } : item));
    onChange(next);
  }

  function addRow() {
    onChange([
      ...credentials,
      {
        portal: credentials.length === 0 ? 'Primary Portal' : 'NGO Darpan',
        credentialId: '',
        credentialPassword: '',
      },
    ]);
  }

  function removeRow(idx: number) {
    if (credentials.length <= 1) {
      onChange([{ portal: 'Primary Portal', credentialId: '', credentialPassword: '' }]);
      return;
    }
    onChange(credentials.filter((_, i) => i !== idx));
  }

  return (
    <div className="rounded-md border border-outline-variant bg-surface-container-low p-gutter-md space-y-gutter-sm">
      <div className="flex items-center justify-between gap-gutter-sm">
        <div className="flex items-center gap-1.5 font-label text-label-md text-on-surface">
          <Lock className="w-3.5 h-3.5 text-on-surface-variant" aria-hidden="true" />
          <span>Client Credentials (Admin Only · Encrypted)</span>
        </div>
        <button
          type="button"
          onClick={addRow}
          className="inline-flex items-center gap-1 font-label text-label-sm text-primary hover:underline"
        >
          <Plus className="w-3.5 h-3.5" aria-hidden="true" />
          <span>Add Portal</span>
        </button>
      </div>

      <datalist id={datalistId}>
        {CREDENTIAL_PORTAL_PRESETS.map((preset) => (
          <option key={preset} value={preset} />
        ))}
      </datalist>

      <div className="space-y-gutter-sm">
        {credentials.map((row, idx) => {
          const isVisible = Boolean(visibleRows[idx]);
          return (
            <div
              key={idx}
              className="rounded border border-outline-variant bg-surface p-gutter-sm space-y-gutter-xs"
            >
              <div className="flex items-center justify-between gap-gutter-sm">
                <div className="flex-1 space-y-1">
                  <label className="block font-label text-label-sm text-on-surface-variant">
                    Portal / Label
                  </label>
                  <Input
                    type="text"
                    list={datalistId}
                    value={row.portal}
                    onChange={(e) => updateRow(idx, { portal: e.target.value })}
                    placeholder="e.g. NGO Darpan, Income Tax, FCRA"
                  />
                </div>
                <button
                  type="button"
                  onClick={() => removeRow(idx)}
                  aria-label={`Remove credential row ${idx + 1}`}
                  className="mt-5 p-1.5 rounded text-on-surface-variant hover:text-error hover:bg-error-container/30"
                >
                  <Trash2 className="w-4 h-4" aria-hidden="true" />
                </button>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-gutter-sm">
                <div className="space-y-1">
                  <label className="block font-label text-label-sm text-on-surface-variant">
                    Client ID
                  </label>
                  <Input
                    type="text"
                    mono
                    autoComplete="off"
                    value={row.credentialId}
                    onChange={(e) => updateRow(idx, { credentialId: e.target.value })}
                    placeholder="Login / Portal ID"
                  />
                </div>
                <div className="space-y-1">
                  <label className="block font-label text-label-sm text-on-surface-variant">
                    Client Password
                  </label>
                  <div className="relative">
                    <Input
                      type={isVisible ? 'text' : 'password'}
                      mono
                      autoComplete="new-password"
                      value={row.credentialPassword}
                      onChange={(e) => updateRow(idx, { credentialPassword: e.target.value })}
                      placeholder="Password"
                      className="pr-9"
                    />
                    <button
                      type="button"
                      onClick={() =>
                        setVisibleRows((prev) => ({ ...prev, [idx]: !prev[idx] }))
                      }
                      aria-label={
                        isVisible
                          ? `Hide client password ${idx + 1}`
                          : `Show client password ${idx + 1}`
                      }
                      className="absolute right-2 top-1/2 -translate-y-1/2 text-on-surface-variant hover:text-on-surface"
                    >
                      {isVisible ? (
                        <EyeOff className="w-4 h-4" aria-hidden="true" />
                      ) : (
                        <Eye className="w-4 h-4" aria-hidden="true" />
                      )}
                    </button>
                  </div>
                </div>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
