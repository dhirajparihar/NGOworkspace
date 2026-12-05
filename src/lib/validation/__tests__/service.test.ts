import { describe, expect, it } from 'vitest';
import { formatInr, formatRequiredDocsMessage } from '@/lib/utils';
import { createServiceSchema, updateServiceSchema } from '../service';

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
});
