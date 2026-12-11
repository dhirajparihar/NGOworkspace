'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { clearDraft, readDraft, writeDraft } from '@/lib/draft-storage';

export function useAutoSaveDraft<T>({
  enabled = true,
  draftKey,
  value,
  hasUnsavedInput,
  onRestore,
  delayMs = 350,
}: {
  enabled?: boolean;
  draftKey: string | null;
  value: T;
  hasUnsavedInput: (val: T) => boolean;
  onRestore: (data: T) => void;
  delayMs?: number;
}) {
  const [restoredFromDraft, setRestoredFromDraft] = useState(false);
  const [draftSavedAt, setDraftSavedAt] = useState<number | null>(null);

  const readyKeyRef = useRef<string | null>(null);
  const skipNextWriteRef = useRef(false);
  const onRestoreRef = useRef(onRestore);
  onRestoreRef.current = onRestore;
  const hasUnsavedRef = useRef(hasUnsavedInput);
  hasUnsavedRef.current = hasUnsavedInput;

  // Restore any existing draft when a form/drawer becomes active
  useEffect(() => {
    if (!enabled || !draftKey) {
      readyKeyRef.current = null;
      skipNextWriteRef.current = false;
      setRestoredFromDraft(false);
      setDraftSavedAt(null);
      return;
    }

    const saved = readDraft<T>(draftKey);
    if (saved) {
      onRestoreRef.current(saved.data);
      setRestoredFromDraft(true);
      setDraftSavedAt(saved.savedAt);
    } else {
      setRestoredFromDraft(false);
      setDraftSavedAt(null);
    }

    readyKeyRef.current = draftKey;
    skipNextWriteRef.current = true;
  }, [enabled, draftKey]);

  // Debounced auto-save only after the form is open and user edits input
  useEffect(() => {
    if (!enabled || !draftKey || readyKeyRef.current !== draftKey) return;
    if (skipNextWriteRef.current) {
      skipNextWriteRef.current = false;
      return;
    }
    if (!hasUnsavedRef.current(value)) return;

    const timer = window.setTimeout(() => {
      const savedAt = writeDraft(draftKey, value);
      if (savedAt) setDraftSavedAt(savedAt);
    }, delayMs);

    return () => window.clearTimeout(timer);
  }, [enabled, draftKey, value, delayMs]);

  const discardDraft = useCallback(
    (onReset?: () => void) => {
      if (draftKey) clearDraft(draftKey);
      onReset?.();
      setRestoredFromDraft(false);
      setDraftSavedAt(null);
      skipNextWriteRef.current = true;
    },
    [draftKey]
  );

  const clearSavedDraft = useCallback(() => {
    if (draftKey) clearDraft(draftKey);
    setRestoredFromDraft(false);
    setDraftSavedAt(null);
  }, [draftKey]);

  return {
    restoredFromDraft,
    draftSavedAt,
    discardDraft,
    clearSavedDraft,
  };
}
