import {
  LEAD_STAGES,
  LeadStage,
  ORG_TYPE_LABELS,
  type AccountStatus,
  type ClientType,
  type OrgType,
} from '@/models/constants';
import type { ClientContactPerson } from './contact-helpers';

export type ClientTabScope = 'CLIENT' | 'LEAD' | 'all';
export type FollowUpFilter = 'all' | 'overdue' | 'today' | 'upcoming' | 'unscheduled';
export type SortDirection = 'asc' | 'desc';
export type ClientSortBy =
  | 'name'
  | 'orgType'
  | 'city'
  | 'regDate'
  | 'contact'
  | 'mobile'
  | 'followUp'
  | 'ngo'
  | 'active'
  | 'activity';
export type FollowUpState = 'overdue' | 'today' | 'upcoming' | 'none';

export interface ClientDirectoryItem {
  id: string;
  name: string;
  clientType: ClientType;
  orgType?: OrgType | null;
  registrationNumber: string;
  organizationRegDate: string | null;
  leadFollowUpDate?: string | null;
  leadStage?: LeadStage;
  leadOwnerId?: string | null;
  leadOwnerName?: string | null;
  openTodosCount?: number;
  contactPerson: string;
  phone: string;
  contacts?: ClientContactPerson[];
  email: string;
  city: string;
  status: AccountStatus;
  activeTasks: number;
  completedTasks: number;
  lastActivityAt: string | null;
}

export interface ClientDirectoryFilterState {
  tab: ClientTabScope;
  search: string;
  orgType: 'all' | OrgType;
  city: string;
  regMonth: string;
  followUp: FollowUpFilter;
  leadStage?: 'all' | LeadStage;
  leadOwner?: string;
  status: 'all' | AccountStatus;
  sortBy: ClientSortBy;
  sortDir?: SortDirection;
}

export function getDefaultSortDirection(sortBy: ClientSortBy): SortDirection {
  return sortBy === 'regDate' || sortBy === 'active' || sortBy === 'activity' ? 'desc' : 'asc';
}

export function getTodayIstDayString(now: Date = new Date()): string {
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Kolkata',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(now);
}

export function getClientDirectoryCounts(clients: readonly Pick<ClientDirectoryItem, 'clientType'>[]) {
  let clientCount = 0;
  let leadCount = 0;
  for (const c of clients) {
    if ((c.clientType || 'CLIENT') === 'LEAD') {
      leadCount += 1;
    } else {
      clientCount += 1;
    }
  }
  return {
    clientCount,
    leadCount,
    allCount: clients.length,
  };
}

export function getClientDisplayTitle(
  client: Pick<ClientDirectoryItem, 'name' | 'contactPerson' | 'clientType' | 'phone'>
): string {
  const ngo = client.name.trim();
  const person = client.contactPerson.trim();
  if ((client.clientType || 'CLIENT') === 'LEAD') {
    return person || ngo || client.phone.trim() || 'Unnamed Lead';
  }
  return ngo || person || 'Unnamed Client';
}

export function getFollowUpState(
  leadFollowUpDate: string | null | undefined,
  todayIst: string = getTodayIstDayString()
): FollowUpState {
  if (!leadFollowUpDate) return 'none';
  const d = new Date(leadFollowUpDate);
  if (Number.isNaN(d.getTime())) return 'none';
  const day = d.toISOString().slice(0, 10);
  if (day < todayIst) return 'overdue';
  if (day === todayIst) return 'today';
  return 'upcoming';
}

export function matchesClientSearch(
  client: Pick<
    ClientDirectoryItem,
    'name' | 'contactPerson' | 'phone' | 'contacts' | 'registrationNumber' | 'city' | 'email'
  >,
  query: string
): boolean {
  const q = query.trim().toLowerCase();
  if (!q) return true;

  const contactText = Array.isArray(client.contacts)
    ? client.contacts
        .map((c) => `${c.name} ${c.role} ${(c.phones || []).map((p) => p.number).join(' ')}`)
        .join(' ')
    : '';
  const hay =
    `${client.name} ${client.contactPerson} ${client.phone} ${contactText} ${client.registrationNumber} ${client.city} ${client.email}`.toLowerCase();
  if (hay.includes(q)) return true;

  const queryDigits = q.replace(/\D/g, '');
  if (queryDigits.length >= 3) {
    const rawPhones = [
      ...(client.phone ? client.phone.split(/[,;/\n]+/) : []),
      ...(Array.isArray(client.contacts)
        ? client.contacts.flatMap((c) => (c.phones || []).map((p) => p.number))
        : []),
    ];
    for (const raw of rawPhones) {
      if (raw.replace(/\D/g, '').includes(queryDigits)) return true;
    }
  }

  return false;
}

function compareOptionalStrings<T extends ClientDirectoryItem>(
  a: T,
  b: T,
  getter: (item: T) => string,
  dir: SortDirection
): number {
  const sa = getter(a).trim();
  const sb = getter(b).trim();
  if (!sa && !sb) return getClientDisplayTitle(a).localeCompare(getClientDisplayTitle(b));
  if (!sa) return 1;
  if (!sb) return -1;
  const cmp = sa.localeCompare(sb, undefined, { sensitivity: 'base' });
  if (cmp !== 0) return dir === 'asc' ? cmp : -cmp;
  return getClientDisplayTitle(a).localeCompare(getClientDisplayTitle(b));
}

function compareOptionalTimestamps<T extends ClientDirectoryItem>(
  a: T,
  b: T,
  getter: (item: T) => string | null | undefined,
  dir: SortDirection
): number {
  const rawA = getter(a);
  const rawB = getter(b);
  const ta = rawA ? new Date(rawA).getTime() : NaN;
  const tb = rawB ? new Date(rawB).getTime() : NaN;
  const validA = !Number.isNaN(ta);
  const validB = !Number.isNaN(tb);
  if (!validA && !validB) return getClientDisplayTitle(a).localeCompare(getClientDisplayTitle(b));
  if (!validA) return 1;
  if (!validB) return -1;
  if (ta !== tb) return dir === 'asc' ? ta - tb : tb - ta;
  return getClientDisplayTitle(a).localeCompare(getClientDisplayTitle(b));
}

export function filterAndSortClients<T extends ClientDirectoryItem>(
  clients: readonly T[],
  filters: ClientDirectoryFilterState,
  todayIst: string = getTodayIstDayString()
): T[] {
  const list = clients.filter((c) => {
    const type = c.clientType || 'CLIENT';
    if (filters.tab !== 'all' && type !== filters.tab) return false;
    if (filters.tab !== 'LEAD' && filters.orgType !== 'all' && c.orgType !== filters.orgType) {
      return false;
    }
    if (filters.city !== 'all' && (c.city || '') !== filters.city) return false;
    if (filters.status !== 'all' && c.status !== filters.status) return false;

    if (filters.tab !== 'LEAD' && filters.regMonth !== 'all') {
      if (!c.organizationRegDate) return false;
      const regMonth = new Date(c.organizationRegDate).getUTCMonth() + 1;
      if (String(regMonth) !== filters.regMonth) return false;
    }

    if (filters.tab === 'LEAD' && filters.followUp !== 'all') {
      const state = getFollowUpState(c.leadFollowUpDate, todayIst);
      if (filters.followUp === 'unscheduled') {
        if (state !== 'none') return false;
      } else if (state !== filters.followUp) {
        return false;
      }
    }

    if (filters.tab === 'LEAD' && filters.leadStage && filters.leadStage !== 'all') {
      const stage = c.leadStage && LEAD_STAGES.includes(c.leadStage) ? c.leadStage : 'NEW';
      if (stage !== filters.leadStage) return false;
    }

    if (filters.tab === 'LEAD' && filters.leadOwner && filters.leadOwner !== 'all') {
      if (filters.leadOwner === 'unassigned') {
        if (c.leadOwnerId) return false;
      } else if ((c.leadOwnerId || '') !== filters.leadOwner) {
        return false;
      }
    }

    if (!matchesClientSearch(c, filters.search)) return false;
    return true;
  });

  const dir = filters.sortDir ?? getDefaultSortDirection(filters.sortBy);

  switch (filters.sortBy) {
    case 'name':
      return [...list].sort((a, b) => {
        const cmp = getClientDisplayTitle(a).localeCompare(getClientDisplayTitle(b), undefined, {
          sensitivity: 'base',
        });
        return dir === 'asc' ? cmp : -cmp;
      });
    case 'orgType':
      return [...list].sort((a, b) =>
        compareOptionalStrings(a, b, (x) => (x.orgType ? ORG_TYPE_LABELS[x.orgType] : ''), dir)
      );
    case 'city':
      return [...list].sort((a, b) => compareOptionalStrings(a, b, (x) => x.city || '', dir));
    case 'regDate':
      return [...list].sort((a, b) =>
        compareOptionalTimestamps(a, b, (x) => x.organizationRegDate, dir)
      );
    case 'contact':
      return [...list].sort((a, b) =>
        compareOptionalStrings(a, b, (x) => x.contactPerson || x.phone || '', dir)
      );
    case 'mobile':
      return [...list].sort((a, b) =>
        compareOptionalStrings(a, b, (x) => x.phone || x.email || '', dir)
      );
    case 'followUp':
      return [...list].sort((a, b) =>
        compareOptionalTimestamps(a, b, (x) => x.leadFollowUpDate, dir)
      );
    case 'ngo':
      return [...list].sort((a, b) =>
        compareOptionalStrings(
          a,
          b,
          (x) => x.name || (x.orgType ? ORG_TYPE_LABELS[x.orgType] : ''),
          dir
        )
      );
    case 'active':
      return [...list].sort((a, b) => {
        const diff = a.activeTasks - b.activeTasks;
        if (diff !== 0) return dir === 'asc' ? diff : -diff;
        const doneDiff = a.completedTasks - b.completedTasks;
        if (doneDiff !== 0) return dir === 'asc' ? doneDiff : -doneDiff;
        return getClientDisplayTitle(a).localeCompare(getClientDisplayTitle(b));
      });
    case 'activity':
      return [...list].sort((a, b) =>
        compareOptionalTimestamps(a, b, (x) => x.lastActivityAt, dir)
      );
  }
}
