import { describe, expect, it } from 'vitest';
import {
  extractClientContacts,
  formatContactsCsvSummary,
  getAllNormalizedClientPhones,
  getCallNumbers,
  getWhatsAppRecipients,
  syncLegacyContactFields,
} from '../contact-helpers';

describe('client contact-helpers', () => {
  it('syncs structured multi-contacts into legacy contactPerson and phone strings', () => {
    const contacts = [
      {
        name: 'Ramesh Sharma',
        role: 'President',
        phones: [
          { number: '9826011111', isCall: true, isWhatsApp: true },
          { number: '9826022222', isCall: true, isWhatsApp: false },
        ],
      },
      {
        name: 'Priya Patel',
        role: 'Accountant',
        phones: [{ number: '+91 98930 33333', isCall: false, isWhatsApp: true }],
      },
    ];

    expect(syncLegacyContactFields(contacts)).toEqual({
      contactPerson: 'Ramesh Sharma, Priya Patel',
      phone: '9826011111, 9826022222, +91 98930 33333',
    });

    const waRecipients = getWhatsAppRecipients({ name: 'Seva Trust', contacts });
    expect(waRecipients).toHaveLength(2);
    expect(waRecipients.map((r) => [r.name, r.role, r.normalizedWaPhone])).toEqual([
      ['Ramesh Sharma', 'President', '919826011111'],
      ['Priya Patel', 'Accountant', '919893033333'],
    ]);

    const callNumbers = getCallNumbers({ name: 'Seva Trust', contacts });
    expect(callNumbers.map((c) => c.number)).toEqual(['9826011111', '9826022222']);

    expect(getAllNormalizedClientPhones({ contacts })).toEqual([
      '9826011111',
      '9826022222',
      '9893033333',
    ]);

    const summary = formatContactsCsvSummary({ contacts });
    expect(summary).toContain('Ramesh Sharma (President): 9826011111 [Call/WA], 9826022222 [Call]');
    expect(summary).toContain('Priya Patel (Accountant): +91 98930 33333 [WA]');
  });

  it('extracts and splits legacy comma-separated contacts and phones cleanly', () => {
    const extracted = extractClientContacts({
      contactPerson: 'Ajay, Vijay',
      phone: '9826012345, 09876543210',
    });
    expect(extracted).toHaveLength(2);
    expect(extracted[0].name).toBe('Ajay');
    expect(extracted[0].phones[0].number).toBe('9826012345');
    expect(extracted[1].name).toBe('Vijay');
    expect(extracted[1].phones[0].number).toBe('09876543210');

    const wa = getWhatsAppRecipients({
      name: 'Legacy Trust',
      contactPerson: 'Ajay',
      phone: '9826012345, 09876543210',
    });
    expect(wa.map((w) => w.normalizedWaPhone)).toEqual(['919826012345', '919876543210']);
  });
});
