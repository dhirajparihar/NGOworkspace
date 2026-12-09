import { describe, expect, it } from 'vitest';
import mongoose from 'mongoose';
import {
  NGO_COMPLIANCE_PRESETS,
  addCalendarDaysIso,
  suggestSpawnDateFromAnnualDue,
} from '@/lib/calendar/compliance-presets';
import { createRuleSchema, patchRuleSchema } from '@/lib/validation/recurring';

describe('Compliance Calendar Presets & Validation', () => {
  it('computes calendar day additions and upcoming annual statutory spawn dates accurately', () => {
    expect(addCalendarDaysIso('2026-10-01', 30)).toBe('2026-10-31');

    const refNow = new Date('2026-12-10T00:00:00.000Z');
    // Oct 31 2026 - 30d already passed -> shifts to 2027-10-01
    expect(suggestSpawnDateFromAnnualDue(10, 31, 30, refNow)).toBe('2027-10-01');
    // May 31 2027 - 21d is upcoming in 2027 -> 2027-05-10
    expect(suggestSpawnDateFromAnnualDue(5, 31, 21, refNow)).toBe('2027-05-10');
    expect(NGO_COMPLIANCE_PRESETS.length).toBeGreaterThanOrEqual(5);
  });

  it('validates create and partial edit payloads including null clientId bulk rules and checklists', () => {
    const svcId = new mongoose.Types.ObjectId().toString();
    const created = createRuleSchema.safeParse({
      name: 'Annual ITR-7 & 10B',
      clientId: null,
      serviceCategoryId: svcId,
      cadence: 'ANNUAL',
      leadTimeDays: 30,
      priority: 'URGENT',
      checklistTemplate: ['Collect Trial Balance', 'File Form 10B'],
      nextSpawnAt: '2027-10-01',
    });
    expect(created.success).toBe(true);

    const toggleOnly = patchRuleSchema.safeParse({ isActive: false });
    expect(toggleOnly.success).toBe(true);

    const editFields = patchRuleSchema.safeParse({
      name: 'Updated FCRA Rule',
      leadTimeDays: 21,
      priority: 'MEDIUM',
      checklistTemplate: ['Verify bank statement'],
    });
    expect(editFields.success).toBe(true);

    const emptyPatch = patchRuleSchema.safeParse({});
    expect(emptyPatch.success).toBe(false);
  });
});
