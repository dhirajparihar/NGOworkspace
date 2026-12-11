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
    contactPerson: 'Aarav Sharma',
    phone: '+91 98260 11111',
    email: 'aarav@narmada.org',
    city: 'Indore',
    status: 'ACTIVE',
    activeTasks: 3,
    completedTasks: 2,
    lastActivityAt: '2026-12-09T10:00:00.000Z',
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
      clientCount: 1,
      leadCount: 2,
      allCount: 3,
    });
  });

  it('matches search queries across phone numbers (with or without spaces), NGO name, and person', () => {
    expect(matchesClientSearch(SAMPLE_ITEMS[0], '9826011111')).toBe(true);
    expect(matchesClientSearch(SAMPLE_ITEMS[1], '9876543210')).toBe(true);
    expect(matchesClientSearch(SAMPLE_ITEMS[1], 'rohit')).toBe(true);
    expect(matchesClientSearch(SAMPLE_ITEMS[2], 'Gramin')).toBe(true);
    expect(matchesClientSearch(SAMPLE_ITEMS[1], 'Mumbai')).toBe(false);
  });

  it('classifies follow-up states relative to today IST date', () => {
    expect(getFollowUpState('2026-12-08T00:00:00.000Z', '2026-12-11')).toBe('overdue');
    expect(getFollowUpState('2026-12-11T00:00:00.000Z', '2026-12-11')).toBe('today');
    expect(getFollowUpState('2026-12-15T00:00:00.000Z', '2026-12-11')).toBe('upcoming');
    expect(getFollowUpState(null, '2026-12-11')).toBe('none');
  });

  it('prefers contact person title for nameless Leads and filters/sorts per tab', () => {
    expect(getClientDisplayTitle(SAMPLE_ITEMS[1])).toBe('Rohit Singh');
    expect(getClientDisplayTitle(SAMPLE_ITEMS[0])).toBe('Narmada Seva Trust');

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

    const allSortedByName = filterAndSortClients(
      SAMPLE_ITEMS,
      {
        tab: 'all',
        search: '',
        orgType: 'all',
        city: 'all',
        regMonth: 'all',
        followUp: 'all',
        status: 'all',
        sortBy: 'name',
      },
      '2026-12-11'
    );
    expect(allSortedByName).toHaveLength(3);
  });
});
