import { describe, expect, it } from 'vitest';
import {
  ClientDirectoryItem,
  filterAndSortClients,
  getClientDirectoryCounts,
  getClientDisplayTitle,
  getFollowUpState,
  matchesClientSearch,
} from '../client-directory-helpers';

const SAMPLE_ITEMS: ClientDirectoryItem[] = [
  {
    id: 'c1',
    name: 'Narmada Seva Trust',
    clientType: 'CLIENT',
    orgType: 'TRUST',
    registrationNumber: 'MP/2020/101',
    organizationRegDate: '2020-05-10T00:00:00.000Z',
    leadFollowUpDate: null,
    contactPerson: 'Zoya Khan',
    phone: '+91 98260 11111',
    email: 'zoya@narmada.org',
    city: 'Indore',
    status: 'ACTIVE',
    activeTasks: 3,
    completedTasks: 2,
    lastActivityAt: '2026-12-09T10:00:00.000Z',
  },
  {
    id: 'c2',
    name: 'Ananya Welfare Society',
    clientType: 'CLIENT',
    orgType: 'SOCIETY',
    registrationNumber: 'MP/2023/202',
    organizationRegDate: '2023-08-15T00:00:00.000Z',
    leadFollowUpDate: null,
    contactPerson: 'Aarav Verma',
    phone: '9826022222',
    email: 'aarav@ananya.org',
    city: 'Bhopal',
    status: 'ACTIVE',
    activeTasks: 1,
    completedTasks: 5,
    lastActivityAt: '2026-12-11T09:00:00.000Z',
  },
  {
    id: 'l1',
    name: '',
    clientType: 'LEAD',
    orgType: null,
    registrationNumber: '',
    organizationRegDate: null,
    leadFollowUpDate: '2026-12-08T00:00:00.000Z',
    contactPerson: 'Rohit Singh',
    phone: '9876543210',
    email: '',
    city: 'Lucknow',
    status: 'ACTIVE',
    activeTasks: 1,
    completedTasks: 0,
    lastActivityAt: '2026-12-10T10:00:00.000Z',
  },
  {
    id: 'l2',
    name: 'Gramin Vikas Samiti',
    clientType: 'LEAD',
    orgType: 'SOCIETY',
    registrationNumber: '',
    organizationRegDate: null,
    leadFollowUpDate: '2026-12-11T00:00:00.000Z',
    contactPerson: 'Meena Patel',
    phone: '9988776655',
    email: 'meena@gramin.org',
    city: 'Raipur',
    status: 'ACTIVE',
    activeTasks: 0,
    completedTasks: 0,
    lastActivityAt: '2026-12-11T08:00:00.000Z',
  },
];

describe('client-directory-helpers', () => {
  it('computes accurate Client, Lead, and All counts', () => {
    expect(getClientDirectoryCounts(SAMPLE_ITEMS)).toEqual({
      clientCount: 2,
      leadCount: 2,
      allCount: 4,
    });
  });

  it('matches search queries across phone numbers (with or without spaces), NGO name, and person', () => {
    expect(matchesClientSearch(SAMPLE_ITEMS[0], '9826011111')).toBe(true);
    expect(matchesClientSearch(SAMPLE_ITEMS[2], '9876543210')).toBe(true);
    expect(matchesClientSearch(SAMPLE_ITEMS[2], 'rohit')).toBe(true);
    expect(matchesClientSearch(SAMPLE_ITEMS[3], 'Gramin')).toBe(true);
    expect(matchesClientSearch(SAMPLE_ITEMS[2], 'Mumbai')).toBe(false);
    expect(
      matchesClientSearch(
        {
          ...SAMPLE_ITEMS[0],
          contacts: [
            {
              name: 'Anita Joshi',
              role: 'Treasurer',
              phones: [{ number: '+91 98930-55555', isCall: true, isWhatsApp: true }],
            },
          ],
        },
        '9893055555'
      )
    ).toBe(true);
    expect(
      matchesClientSearch(
        {
          ...SAMPLE_ITEMS[0],
          contacts: [
            {
              name: 'Anita Joshi',
              role: 'Treasurer',
              phones: [{ number: '+91 98930-55555', isCall: true, isWhatsApp: true }],
            },
          ],
        },
        'Treasurer'
      )
    ).toBe(true);
  });

  it('classifies follow-up states relative to today IST date', () => {
    expect(getFollowUpState('2026-12-08T00:00:00.000Z', '2026-12-11')).toBe('overdue');
    expect(getFollowUpState('2026-12-11T00:00:00.000Z', '2026-12-11')).toBe('today');
    expect(getFollowUpState('2026-12-15T00:00:00.000Z', '2026-12-11')).toBe('upcoming');
    expect(getFollowUpState(null, '2026-12-11')).toBe('none');
  });

  it('prefers contact person title for nameless Leads and filters/sorts per column with asc/desc', () => {
    expect(getClientDisplayTitle(SAMPLE_ITEMS[2])).toBe('Rohit Singh');
    expect(getClientDisplayTitle(SAMPLE_ITEMS[0])).toBe('Narmada Seva Trust');

    const baseClientFilter = {
      tab: 'CLIENT' as const,
      search: '',
      orgType: 'all' as const,
      city: 'all',
      regMonth: 'all',
      followUp: 'all' as const,
      status: 'all' as const,
    };

    expect(
      filterAndSortClients(SAMPLE_ITEMS, { ...baseClientFilter, sortBy: 'city', sortDir: 'asc' }).map(
        (c) => c.city
      )
    ).toEqual(['Bhopal', 'Indore']);

    expect(
      filterAndSortClients(SAMPLE_ITEMS, { ...baseClientFilter, sortBy: 'city', sortDir: 'desc' }).map(
        (c) => c.city
      )
    ).toEqual(['Indore', 'Bhopal']);

    expect(
      filterAndSortClients(SAMPLE_ITEMS, {
        ...baseClientFilter,
        sortBy: 'regDate',
        sortDir: 'desc',
      }).map((c) => c.id)
    ).toEqual(['c2', 'c1']);

    expect(
      filterAndSortClients(SAMPLE_ITEMS, {
        ...baseClientFilter,
        sortBy: 'contact',
        sortDir: 'asc',
      }).map((c) => c.contactPerson)
    ).toEqual(['Aarav Verma', 'Zoya Khan']);

    expect(
      filterAndSortClients(SAMPLE_ITEMS, {
        ...baseClientFilter,
        sortBy: 'active',
        sortDir: 'desc',
      }).map((c) => c.id)
    ).toEqual(['c1', 'c2']);

    expect(
      filterAndSortClients(SAMPLE_ITEMS, {
        ...baseClientFilter,
        sortBy: 'activity',
        sortDir: 'desc',
      }).map((c) => c.id)
    ).toEqual(['c2', 'c1']);

    const overdueLeads = filterAndSortClients(
      SAMPLE_ITEMS,
      {
        tab: 'LEAD',
        search: '',
        orgType: 'all',
        city: 'all',
        regMonth: 'all',
        followUp: 'overdue',
        status: 'all',
        sortBy: 'followUp',
      },
      '2026-12-11'
    );
    expect(overdueLeads.map((i) => i.id)).toEqual(['l1']);
  });
});
