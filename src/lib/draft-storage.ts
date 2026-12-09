export const DRAFT_TTL_MS = 7 * 86_400_000; // 7 days

export interface StoredDraft<T> {
  version: 1;
  savedAt: number;
  data: T;
}

function getSafeStorage(storage?: Storage | null): Storage | null {
  if (storage !== undefined) return storage;
  if (typeof window === 'undefined') return null;
  try {
    return window.localStorage;
  } catch {
    return null;
  }
}

export function readDraft<T>(
  key: string,
  opts?: { maxAgeMs?: number; nowMs?: number; storage?: Storage | null }
): { data: T; savedAt: number } | null {
  const store = getSafeStorage(opts?.storage);
  if (!store) return null;

  try {
    const raw = store.getItem(key);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<StoredDraft<T>>;
    if (
      !parsed ||
      parsed.version !== 1 ||
      typeof parsed.savedAt !== 'number' ||
      parsed.data === undefined
    ) {
      store.removeItem(key);
      return null;
    }

    const nowMs = opts?.nowMs ?? Date.now();
    const maxAgeMs = opts?.maxAgeMs ?? DRAFT_TTL_MS;
    if (nowMs - parsed.savedAt > maxAgeMs) {
      store.removeItem(key);
      return null;
    }

    return { data: parsed.data as T, savedAt: parsed.savedAt };
  } catch {
    return null;
  }
}

export function writeDraft<T>(
  key: string,
  data: T,
  opts?: { nowMs?: number; storage?: Storage | null }
): number | null {
  const store = getSafeStorage(opts?.storage);
  if (!store) return null;

  const savedAt = opts?.nowMs ?? Date.now();
  const payload: StoredDraft<T> = {
    version: 1,
    savedAt,
    data,
  };

  try {
    store.setItem(key, JSON.stringify(payload));
    return savedAt;
  } catch {
    return null;
  }
}

export function clearDraft(key: string, opts?: { storage?: Storage | null }): void {
  const store = getSafeStorage(opts?.storage);
  if (!store) return;
  try {
    store.removeItem(key);
  } catch {
    // Ignore restricted storage environments.
  }
}

export function formatDraftSavedLabel(savedAt: number | null, nowMs: number = Date.now()): string {
  if (!savedAt) return '';
  const diffSec = Math.max(0, Math.floor((nowMs - savedAt) / 1000));
  if (diffSec < 15) return 'just now';
  if (diffSec < 60) return `${diffSec}s ago`;
  const mins = Math.floor(diffSec / 60);
  if (mins < 60) return `${mins}m ago`;
  const hrs = Math.floor(mins / 60);
  if (hrs < 24) return `${hrs}h ago`;
  const days = Math.floor(hrs / 24);
  return `${days}d ago`;
}
