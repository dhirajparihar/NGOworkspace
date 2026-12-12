import { describe, expect, it } from 'vitest';
import {
  calculateDueDateFromDuration,
  formatInr,
  formatRequiredDocsMessage,
} from '@/lib/utils';
import {
  computeServiceFeeTotals,
  expandServiceToLineItems,
  resolveServiceFeePayload,
} from '@/lib/services/service-fees';
import { createServiceSchema, reorderServicesSchema, updateServiceSchema } from '../service';

describe('Service validation & INR formatting', () => {
  it('accepts full service payload with INR price, duration, required docs, and checklist', () => {
    const parsed = createServiceSchema.safeParse({
      name: '12A & 80G Registration',
      price: 15000,
      durationDays: 21,
      requiredDocuments: ['Trust Deed', 'PAN Card', 'Bank Statement'],
      defaultChecklistSteps: ['Verify Trust Deed', 'Upload Form 10A'],
    });

    expect(parsed.success).toBe(true);
    if (parsed.success) {
      expect(parsed.data.price).toBe(15000);
      expect(parsed.data.durationDays).toBe(21);
      expect(parsed.data.requiredDocuments).toHaveLength(3);
      expect(parsed.data.defaultChecklistSteps).toHaveLength(2);
    }
  });

  it('rejects negative INR prices and non-positive or fractional duration days', () => {
    expect(
      createServiceSchema.safeParse({
        name: 'Bad Price Service',
        price: -100,
      }).success
    ).toBe(false);

    expect(
      createServiceSchema.safeParse({
        name: 'Zero Duration',
        durationDays: 0,
      }).success
    ).toBe(false);

    expect(
      createServiceSchema.safeParse({
        name: 'Fractional Duration',
        durationDays: 2.5,
      }).success
    ).toBe(false);
  });

  it('allows updating fields or clearing optional price/duration to null and formats INR', () => {
    const updated = updateServiceSchema.safeParse({
      price: null,
      durationDays: 10,
      requiredDocuments: ['Audit Report'],
    });
    expect(updated.success).toBe(true);
    expect(formatInr(150000)).toBe('₹1,50,000');
    expect(formatInr(null)).toBe('—');
  });

  it('formats numbered required document share messages and handles empty lists', () => {
    expect(
      formatRequiredDocsMessage('12A Registration', ['Trust Deed', 'PAN Card', '  '])
    ).toBe('Required documents for 12A Registration:\n1. Trust Deed\n2. PAN Card');

    expect(formatRequiredDocsMessage('General Consultation', [])).toBe(
      'Required documents for General Consultation: None specified'
    );
  });

  it('calculates IST due dates from service duration days with a 7-day fallback', () => {
    // 2026-12-05T19:30:00Z is 2026-12-06 01:00 IST (+05:30)
    const lateUtcMorningIst = new Date('2026-12-05T19:30:00.000Z');
    expect(calculateDueDateFromDuration(21, 7, lateUtcMorningIst)).toBe('2026-12-27');
    expect(calculateDueDateFromDuration(null, 7, lateUtcMorningIst)).toBe('2026-12-13');
    expect(calculateDueDateFromDuration(0, 7, lateUtcMorningIst)).toBe('2026-12-13');
  });

  it('computes total fee from multiple feeStructure components and expands into line items cleanly', () => {
    const parsed = createServiceSchema.safeParse({
      name: 'NGO Trust Registration',
      feeStructure: [
        { label: 'Consultancy Fee', feeType: 'PROFESSIONAL', amount: 8000 },
        { label: 'Stamp Duty & Sub-Registrar', feeType: 'STATUTORY', amount: 2500 },
      ],
      durationDays: 14,
    });
    expect(parsed.success).toBe(true);

    const resolved = resolveServiceFeePayload({
      feeStructure: parsed.success ? parsed.data.feeStructure : [],
    });
    expect(resolved.price).toBe(10500);
    expect(resolved.feeStructure).toHaveLength(2);

    const totals = computeServiceFeeTotals({
      price: resolved.price,
      feeStructure: resolved.feeStructure,
    });
    expect(totals.professionalTotal).toBe(8000);
    expect(totals.statutoryTotal).toBe(2500);
    expect(totals.total).toBe(10500);

    const expanded = expandServiceToLineItems({
      id: 'svc-1',
      name: 'NGO Trust Registration',
      price: resolved.price,
      feeStructure: resolved.feeStructure,
      requiredDocuments: ['PAN Card'],
    });
    expect(expanded).toHaveLength(2);
    expect(expanded[0]).toMatchObject({
      title: 'NGO Trust Registration — Consultancy Fee',
      description: '',
      feeType: 'PROFESSIONAL',
      rate: 8000,
    });
    expect(expanded[1]).toMatchObject({
      title: 'NGO Trust Registration — Stamp Duty & Sub-Registrar',
      feeType: 'STATUTORY',
      rate: 2500,
    });

    // Legacy single-price fallback
    const legacy = computeServiceFeeTotals({ price: 5000, feeStructure: [] });
    expect(legacy.professionalTotal).toBe(5000);
    expect(legacy.statutoryTotal).toBe(0);
    expect(legacy.total).toBe(5000);
  });

  it('validates drag-and-drop service reorder payloads and rejects empty or duplicate IDs', () => {
    expect(reorderServicesSchema.safeParse({ orderedIds: ['a', 'b', 'c'] }).success).toBe(true);
    expect(reorderServicesSchema.safeParse({ orderedIds: [] }).success).toBe(false);
    expect(reorderServicesSchema.safeParse({ orderedIds: ['a', 'a'] }).success).toBe(false);
  });
});
