'use client';

import React from 'react';
import { History, RotateCcw } from 'lucide-react';
import { formatDraftSavedLabel } from '@/lib/draft-storage';

export function DraftBanner({
  restoredFromDraft,
  savedAt,
  onDiscard,
  securityNote,
}: {
  restoredFromDraft: boolean;
  savedAt: number | null;
  onDiscard: () => void;
  securityNote?: string;
}) {
  if (!restoredFromDraft && !savedAt) return null;

  const ageLabel = formatDraftSavedLabel(savedAt);

  return (
    <div className="rounded-md border border-outline-variant bg-surface-container-low px-gutter-md py-1.5 flex flex-wrap items-center justify-between gap-gutter-sm text-body-sm">
      <div className="flex items-center gap-gutter-xs text-on-surface-variant">
        <History className="w-3.5 h-3.5 text-primary shrink-0" />
        <span>
          {restoredFromDraft
            ? `Restored unsaved draft${ageLabel ? ` (${ageLabel})` : ''}`
            : `Draft auto-saved${ageLabel ? ` · ${ageLabel}` : ''}`}
          {securityNote ? ` · ${securityNote}` : ''}
        </span>
      </div>
      <button
        type="button"
        onClick={onDiscard}
        className="inline-flex items-center gap-1 font-label text-label-sm text-error hover:underline"
      >
        <RotateCcw className="w-3 h-3" />
        <span>Discard Draft</span>
      </button>
    </div>
  );
}
