import type { AccountStatus, ClientType, OrgType } from '@/models/constants';

export type ClientTabScope = 'CLIENT' | 'LEAD' | 'all';
export type FollowUpFilter = 'all' | 'overdue' | 'today' | 'upcoming' | 'unscheduled';
export type ClientSortBy = 'name' | 'active' | 'activity' | 'regDate' | 'followUp';
export type FollowUpState = 'overdue' | 'today' | 'upcoming' | 'none';

export interface ClientDirectoryItem {
  id: string;
  name: string;
  clientType: ClientType;
  orgType?: OrgType | null;
  registrationNumber: string;
  organizationRegDate: string | null;
  leadFollowUpDate?: string | null;
  contactPerson: string;
  phone: string;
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
  status: 'all' | AccountStatus;
  sortBy: ClientSortBy;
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
    'name' | 'contactPerson' | 'phone' | 'registrationNumber' | 'city' | 'email'
  >,
  query: string
): boolean {
  const q = query.trim().toLowerCase();
  if (!q) return true;

  const hay =
    `${client.name} ${client.contactPerson} ${client.phone} ${client.registrationNumber} ${client.city} ${client.email}`.toLowerCase();
  if (hay.includes(q)) return true;

  const queryDigits = q.replace(/\D/g, '');
  if (queryDigits.length >= 3) {
    const phoneDigits = (client.phone || '').replace(/\D/g, '');
    if (phoneDigits.includes(queryDigits)) return true;
  }

  return false;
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

    if (!matchesClientSearch(c, filters.search)) return false;
    return true;
  });

  if (filters.sortBy === 'active') {
    return [...list].sort(
      (a, b) =>
        b.activeTasks - a.activeTasks ||
        getClientDisplayTitle(a).localeCompare(getClientDisplayTitle(b))
    );
  }

  if (filters.sortBy === 'activity') {
    return [...list].sort((a, b) => {
      const ta = a.lastActivityAt ? new Date(a.lastActivityAt).getTime() : 0;
      const tb = b.lastActivityAt ? new Date(b.lastActivityAt).getTime() : 0;
      return tb - ta;
    });
  }

  if (filters.sortBy === 'regDate') {
    return [...list].sort((a, b) => {
      const ta = a.organizationRegDate ? new Date(a.organizationRegDate).getTime() : 0;
      const tb = b.organizationRegDate ? new Date(b.organizationRegDate).getTime() : 0;
      return tb - ta || getClientDisplayTitle(a).localeCompare(getClientDisplayTitle(b));
    });
  }

  if (filters.sortBy === 'followUp') {
    return [...list].sort((a, b) => {
      const ta = a.leadFollowUpDate ? new Date(a.leadFollowUpDate).getTime() : Number.MAX_SAFE_INTEGER;
      const tb = b.leadFollowUpDate ? new Date(b.leadFollowUpDate).getTime() : Number.MAX_SAFE_INTEGER;
      return ta - tb || getClientDisplayTitle(a).localeCompare(getClientDisplayTitle(b));
    });
  }

  return [...list].sort((a, b) =>
    getClientDisplayTitle(a).localeCompare(getClientDisplayTitle(b))
  );
}
