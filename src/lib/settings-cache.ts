import { connectDB } from '@/lib/db';
import { TaskPriority } from '@/models/constants';
import { WorkspaceSettings } from '@/models';

export interface CachedWorkspaceSettings {
  key: string;
  consultancyName: string;
  tagline?: string;
  website?: string;
  contactEmail: string;
  phone: string;
  secondaryPhone?: string;
  address: string;
  workingHours?: string;
  mapUrl?: string;
  timezone: string;
  defaultPriority: TaskPriority;
  allowEmployeePickup: boolean;
  requireHandoverNote: boolean;
  allowEmployeeTransfer: boolean;
  requireAdminApprovalForCompletion: boolean;
  deadlineReminderHours: 24 | 48 | 72;
  sessionTimeoutMinutes: 30 | 60 | 240 | 480;
  bankName: string;
  accountName: string;
  accountNumber: string;
  ifscCode: string;
  upiId: string;
  defaultQuoteNotes: string;
  defaultQuoteTerms: string;
  defaultInvoiceTerms: string;
}

const CACHE_TTL_MS = 60_000;

interface SettingsCacheEntry {
  value: CachedWorkspaceSettings | null;
  expiresAt: number;
}

declare global {
  var __workspaceSettingsCache: SettingsCacheEntry | undefined;
}

export function invalidateWorkspaceSettingsCache(): void {
  globalThis.__workspaceSettingsCache = undefined;
}

export async function getCachedWorkspaceSettings(): Promise<CachedWorkspaceSettings | null> {
  // Always read live during automated tests where fixtures mutate DB directly.
  if (process.env.VITEST || process.env.NODE_ENV === 'test') {
    await connectDB();
    return (await WorkspaceSettings.findOne({ key: 'default' }).lean()) as
      | CachedWorkspaceSettings
      | null;
  }

  const now = Date.now();
  const cached = globalThis.__workspaceSettingsCache;
  if (cached && cached.expiresAt > now) {
    return cached.value;
  }

  await connectDB();
  const doc = (await WorkspaceSettings.findOne({ key: 'default' }).lean()) as
    | CachedWorkspaceSettings
    | null;
  globalThis.__workspaceSettingsCache = {
    value: doc,
    expiresAt: now + CACHE_TTL_MS,
  };
  return doc;
}
