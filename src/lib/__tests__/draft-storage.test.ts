import { describe, expect, it } from 'vitest';
import {
  clearDraft,
  DRAFT_TTL_MS,
  formatDraftSavedLabel,
  readDraft,
  writeDraft,
} from '@/lib/draft-storage';

function createMemoryStorage(): Storage {
  const store = new Map<string, string>();
  return {
    get length() {
      return store.size;
    },
    clear() {
      store.clear();
    },
    getItem(key: string) {
      return store.get(key) ?? null;
    },
    key(index: number) {
      return Array.from(store.keys())[index] ?? null;
    },
    removeItem(key: string) {
      store.delete(key);
    },
    setItem(key: string, value: string) {
      store.set(key, value);
    },
  };
}

describe('Auto-Save Form Draft Storage', () => {
  it('writes, reads, expires, and clears versioned drafts safely', () => {
    const storage = createMemoryStorage();
    const now = 1_700_000_000_000;

    const savedAt = writeDraft(
      'ngo_draft:quotation:create:global',
      { title: '12A Registration Proposal', discount: '500' },
      { nowMs: now, storage }
    );
    expect(savedAt).toBe(now);

    const restored = readDraft<{ title: string; discount: string }>(
      'ngo_draft:quotation:create:global',
      { nowMs: now + 60_000, storage }
    );
    expect(restored).toEqual({
      data: { title: '12A Registration Proposal', discount: '500' },
      savedAt: now,
    });

    // Expired drafts auto-purge
    const expired = readDraft('ngo_draft:quotation:create:global', {
      nowMs: now + DRAFT_TTL_MS + 1000,
      storage,
    });
    expect(expired).toBeNull();
    expect(storage.getItem('ngo_draft:quotation:create:global')).toBeNull();

    // Corrupt JSON is ignored safely
    storage.setItem('bad_key', '{not-json');
    expect(readDraft('bad_key', { storage })).toBeNull();

    // Clear removes draft explicitly
    writeDraft('ngo_draft:task:create', { title: 'Draft Task' }, { nowMs: now, storage });
    clearDraft('ngo_draft:task:create', { storage });
    expect(readDraft('ngo_draft:task:create', { storage })).toBeNull();
  });

  it('formats relative draft timestamps clearly', () => {
    const now = 1_700_000_100_000;
    expect(formatDraftSavedLabel(now - 5_000, now)).toBe('just now');
    expect(formatDraftSavedLabel(now - 45_000, now)).toBe('45s ago');
    expect(formatDraftSavedLabel(now - 5 * 60_000, now)).toBe('5m ago');
    expect(formatDraftSavedLabel(now - 3 * 3600_000, now)).toBe('3h ago');
  });
});
