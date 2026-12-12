import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { connectDB } from '@/lib/db';
import { WorkspaceSettings } from '@/models';
import { TASK_PRIORITIES } from '@/models/constants';
import { requireApiAuth, handleApiError, ApiError } from '@/lib/auth/api-guard';
import { invalidateWorkspaceSettingsCache } from '@/lib/settings-cache';

const updateSettingsSchema = z.object({
  consultancyName: z.string().trim().min(2).optional(),
  tagline: z.string().trim().max(180).optional(),
  website: z.string().trim().max(240).optional(),
  contactEmail: z.string().trim().email().optional(),
  phone: z.string().trim().max(40).optional(),
  secondaryPhone: z.string().trim().max(40).optional(),
  address: z.string().trim().max(300).optional(),
  workingHours: z.string().trim().max(140).optional(),
  mapUrl: z.string().trim().max(400).optional(),
  timezone: z.string().trim().optional(),
  defaultPriority: z.enum(TASK_PRIORITIES).optional(),
  allowEmployeePickup: z.boolean().optional(),
  requireHandoverNote: z.boolean().optional(),
  allowEmployeeTransfer: z.boolean().optional(),
  requireAdminApprovalForCompletion: z.boolean().optional(),
  deadlineReminderHours: z.union([z.literal(24), z.literal(48), z.literal(72)]).optional(),
  sessionTimeoutMinutes: z
    .union([z.literal(30), z.literal(60), z.literal(240), z.literal(480)])
    .optional(),
  bankName: z.string().trim().max(120).optional(),
  accountName: z.string().trim().max(120).optional(),
  accountNumber: z.string().trim().max(60).optional(),
  ifscCode: z.string().trim().max(30).optional(),
  upiId: z.string().trim().max(100).optional(),
  defaultQuoteNotes: z.string().trim().max(1000).optional(),
  defaultQuoteTerms: z.string().trim().max(1500).optional(),
  defaultInvoiceTerms: z.string().trim().max(1500).optional(),
});

export async function PATCH(req: NextRequest) {
  try {
    await requireApiAuth({ role: 'ADMIN' });
    const body = await req.json();
    const parsed = updateSettingsSchema.safeParse(body);
    if (!parsed.success) {
      throw new ApiError(400, 'VALIDATION_ERROR', 'Invalid settings payload.');
    }

    await connectDB();
    const updated = await WorkspaceSettings.findOneAndUpdate(
      { key: 'default' },
      { $set: parsed.data },
      { upsert: true, new: true }
    ).lean();

    invalidateWorkspaceSettingsCache();

    return NextResponse.json({ settings: updated });
  } catch (err) {
    return handleApiError(err);
  }
}
