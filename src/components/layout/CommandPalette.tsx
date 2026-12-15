'use client';

import React, { useEffect, useMemo, useState } from 'react';
import { useRouter } from 'next/navigation';
import * as Dialog from '@radix-ui/react-dialog';
import {
  BarChart3,
  Bell,
  Building2,
  CalendarDays,
  CheckSquare,
  FileText,
  History,
  IndianRupee,
  LayoutDashboard,
  Loader2,
  PhoneCall,
  Plus,
  Search,
  Settings,
  Tag,
  User,
  Users,
} from 'lucide-react';
import { cn, formatInr } from '@/lib/utils';
import { ClientType, UserRole } from '@/models/constants';

interface QuickAction {
  label: string;
  hint: string;
  href: string;
  icon: React.ReactNode;
  roles: UserRole[];
}

interface SearchClientHit {
  id: string;
  title: string;
  subtitle: string;
  clientType: ClientType;
}

interface SearchTaskHit {
  id: string;
  code: string;
  serviceName: string;
  clientName: string;
  status: string;
}

interface SearchQuotationHit {
  id: string;
  code: string;
  title: string;
  clientName: string;
  totalAmount: number;
  status: string;
}

interface SearchResultsState {
  clients: SearchClientHit[];
  tasks: SearchTaskHit[];
  quotations: SearchQuotationHit[];
}

interface PaletteRow {
  key: string;
  group: 'Navigation & Actions' | 'Clients & Leads' | 'Tasks' | 'Quotations';
  label: string;
  hint: string;
  badge?: string;
  badgeTone?: 'lead' | 'client' | 'neutral';
  href: string;
  icon: React.ReactNode;
}

const EMPTY_RESULTS: SearchResultsState = { clients: [], tasks: [], quotations: [] };

const QUICK_ACTIONS: QuickAction[] = [
  {
    label: 'Dashboard',
    hint: 'Overview',
    href: '/admin',
    icon: <LayoutDashboard className="w-4 h-4" />,
    roles: ['ADMIN'],
  },
  {
    label: 'My Workspace',
    hint: 'Dashboard',
    href: '/workspace',
    icon: <LayoutDashboard className="w-4 h-4" />,
    roles: ['EMPLOYEE'],
  },
  {
    label: 'All Tasks',
    hint: 'Admin Tasks',
    href: '/admin/tasks',
    icon: <CheckSquare className="w-4 h-4" />,
    roles: ['ADMIN'],
  },
  {
    label: 'My Tasks & Open Pool',
    hint: 'Employee Tasks',
    href: '/workspace/tasks',
    icon: <CheckSquare className="w-4 h-4" />,
    roles: ['EMPLOYEE'],
  },
  {
    label: 'Create New Task',
    hint: 'Action',
    href: '/tasks/new',
    icon: <Plus className="w-4 h-4" />,
    roles: ['ADMIN', 'EMPLOYEE'],
  },
  {
    label: 'NGO Clients Directory',
    hint: 'Clients',
    href: '/admin/clients',
    icon: <Building2 className="w-4 h-4" />,
    roles: ['ADMIN'],
  },
  {
    label: 'NGO Clients Directory',
    hint: 'Clients',
    href: '/workspace/clients',
    icon: <Building2 className="w-4 h-4" />,
    roles: ['EMPLOYEE'],
  },
  {
    label: 'Leads & Inquiries',
    hint: 'Leads Tab',
    href: '/admin/clients?clientType=LEAD',
    icon: <Users className="w-4 h-4" />,
    roles: ['ADMIN'],
  },
  {
    label: 'Leads & Inquiries',
    hint: 'Leads Tab',
    href: '/workspace/clients?clientType=LEAD',
    icon: <Users className="w-4 h-4" />,
    roles: ['EMPLOYEE'],
  },
  {
    label: 'Follow-Up Desk',
    hint: 'All Lead Follow-Ups & To-Dos',
    href: '/follow-ups',
    icon: <PhoneCall className="w-4 h-4" />,
    roles: ['ADMIN', 'EMPLOYEE'],
  },
  {
    label: 'Services Catalog',
    hint: 'Pricing & Docs',
    href: '/services',
    icon: <Tag className="w-4 h-4" />,
    roles: ['ADMIN', 'EMPLOYEE'],
  },
  {
    label: 'Quotations & Proposals',
    hint: 'Quotes',
    href: '/admin/quotations',
    icon: <FileText className="w-4 h-4" />,
    roles: ['ADMIN'],
  },
  {
    label: 'Quotations & Proposals',
    hint: 'Quotes',
    href: '/workspace/quotations',
    icon: <FileText className="w-4 h-4" />,
    roles: ['EMPLOYEE'],
  },
  {
    label: 'Invoices & Payments',
    hint: 'Fee Ledger',
    href: '/admin/payments',
    icon: <IndianRupee className="w-4 h-4" />,
    roles: ['ADMIN'],
  },
  {
    label: 'Invoices & Payments',
    hint: 'Fee Ledger',
    href: '/workspace/payments',
    icon: <IndianRupee className="w-4 h-4" />,
    roles: ['EMPLOYEE'],
  },
  {
    label: 'Employees & Workload',
    hint: 'Team',
    href: '/admin/employees',
    icon: <Users className="w-4 h-4" />,
    roles: ['ADMIN'],
  },
  {
    label: 'Compliance Calendar',
    hint: 'Deadlines & Rules',
    href: '/calendar',
    icon: <CalendarDays className="w-4 h-4" />,
    roles: ['ADMIN', 'EMPLOYEE'],
  },
  {
    label: 'Reports & Analytics',
    hint: 'Metrics',
    href: '/admin/reports',
    icon: <BarChart3 className="w-4 h-4" />,
    roles: ['ADMIN'],
  },
  {
    label: 'My Work History',
    hint: 'Contributions',
    href: '/workspace/history',
    icon: <History className="w-4 h-4" />,
    roles: ['EMPLOYEE'],
  },
  {
    label: 'Notifications',
    hint: 'Alerts',
    href: '/notifications',
    icon: <Bell className="w-4 h-4" />,
    roles: ['ADMIN', 'EMPLOYEE'],
  },
  {
    label: 'Workspace Settings',
    hint: 'Admin Only',
    href: '/admin/settings',
    icon: <Settings className="w-4 h-4" />,
    roles: ['ADMIN'],
  },
  {
    label: 'My Profile & Preferences',
    hint: 'Account',
    href: '/workspace/profile',
    icon: <User className="w-4 h-4" />,
    roles: ['EMPLOYEE'],
  },
];

export function CommandPalette({
  open,
  onOpenChange,
  role,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  role: UserRole;
}) {
  const router = useRouter();
  const [query, setQuery] = useState('');
  const [selectedIndex, setSelectedIndex] = useState(0);
  const [searching, setSearching] = useState(false);
  const [liveResults, setLiveResults] = useState<SearchResultsState>(EMPTY_RESULTS);

  useEffect(() => {
    function handleKeyDown(e: KeyboardEvent) {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        onOpenChange(!open);
      }
    }
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [open, onOpenChange]);

  useEffect(() => {
    const trimmed = query.trim();
    if (!open || trimmed.length < 2) {
      setLiveResults(EMPTY_RESULTS);
      setSearching(false);
      return;
    }

    const controller = new AbortController();
    setSearching(true);
    const timer = setTimeout(async () => {
      try {
        const res = await fetch(`/api/search?q=${encodeURIComponent(trimmed)}`, {
          signal: controller.signal,
        });
        if (!res.ok) {
          setLiveResults(EMPTY_RESULTS);
          return;
        }
        const data = (await res.json()) as SearchResultsState;
        setLiveResults({
          clients: Array.isArray(data.clients) ? data.clients : [],
          tasks: Array.isArray(data.tasks) ? data.tasks : [],
          quotations: Array.isArray(data.quotations) ? data.quotations : [],
        });
      } catch (err) {
        if ((err as { name?: string })?.name !== 'AbortError') {
          setLiveResults(EMPTY_RESULTS);
        }
      } finally {
        if (!controller.signal.aborted) {
          setSearching(false);
        }
      }
    }, 180);

    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [query, open]);

  const rows = useMemo(() => {
    const q = query.trim().toLowerCase();
    const isAdmin = role === 'ADMIN';
    const clientBase = isAdmin ? '/admin/clients' : '/workspace/clients';
    const quoteBase = isAdmin ? '/admin/quotations' : '/workspace/quotations';

    const list: PaletteRow[] = [];

    for (const c of liveResults.clients) {
      list.push({
        key: `client:${c.id}`,
        group: 'Clients & Leads',
        label: c.title,
        hint: c.subtitle || (c.clientType === 'LEAD' ? 'Lead' : 'Client'),
        badge: c.clientType === 'LEAD' ? 'Lead' : 'Client',
        badgeTone: c.clientType === 'LEAD' ? 'lead' : 'client',
        href: `${clientBase}/${c.id}`,
        icon: <Building2 className="w-4 h-4" />,
      });
    }

    for (const t of liveResults.tasks) {
      list.push({
        key: `task:${t.id}`,
        group: 'Tasks',
        label: `${t.code} · ${t.serviceName}`,
        hint: t.clientName,
        badge: t.status.replace(/_/g, ' '),
        badgeTone: 'neutral',
        href: `/tasks/${t.id}`,
        icon: <CheckSquare className="w-4 h-4" />,
      });
    }

    for (const qt of liveResults.quotations) {
      list.push({
        key: `quote:${qt.id}`,
        group: 'Quotations',
        label: `${qt.code} · ${qt.title}`,
        hint: `${qt.clientName} · ${formatInr(qt.totalAmount)}`,
        badge: qt.status,
        badgeTone: 'neutral',
        href: `${quoteBase}?open=${qt.id}`,
        icon: <FileText className="w-4 h-4" />,
      });
    }

    const actions = QUICK_ACTIONS.filter(
      (item) =>
        item.roles.includes(role) &&
        (!q || item.label.toLowerCase().includes(q) || item.hint.toLowerCase().includes(q))
    );
    for (const item of actions) {
      list.push({
        key: `nav:${item.href}:${item.label}`,
        group: 'Navigation & Actions',
        label: item.label,
        hint: item.hint,
        href: item.href,
        icon: item.icon,
      });
    }

    return list;
  }, [query, role, liveResults]);

  useEffect(() => {
    setSelectedIndex(0);
  }, [query, open, liveResults]);

  function handleOpenChange(nextOpen: boolean) {
    if (!nextOpen) {
      setQuery('');
      setSelectedIndex(0);
      setLiveResults(EMPTY_RESULTS);
    }
    onOpenChange(nextOpen);
  }

  function navigate(href: string) {
    handleOpenChange(false);
    router.push(href);
  }

  function handleInputKeyDown(e: React.KeyboardEvent<HTMLInputElement>) {
    if (rows.length === 0) return;
    if (e.key === 'ArrowDown') {
      e.preventDefault();
      setSelectedIndex((prev) => (prev + 1) % rows.length);
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      setSelectedIndex((prev) => (prev - 1 + rows.length) % rows.length);
    } else if (e.key === 'Enter') {
      e.preventDefault();
      const target = rows[selectedIndex] || rows[0];
      if (target) navigate(target.href);
    }
  }

  return (
    <Dialog.Root open={open} onOpenChange={handleOpenChange}>
      <Dialog.Portal>
        <Dialog.Overlay className="fixed inset-0 z-50 bg-black/40" />
        <Dialog.Content className="fixed left-1/2 top-[14%] z-50 w-[calc(100%-2rem)] max-w-xl -translate-x-1/2 rounded-md border border-outline-variant bg-surface shadow-overlay overflow-hidden focus:outline-none">
          <Dialog.Title className="sr-only">Global Search and Command Palette</Dialog.Title>
          <div className="flex items-center gap-gutter-sm px-gutter-md py-gutter-sm border-b border-outline-variant">
            {searching ? (
              <Loader2 className="w-4 h-4 text-primary animate-spin shrink-0" aria-hidden="true" />
            ) : (
              <Search className="w-4 h-4 text-outline shrink-0" aria-hidden="true" />
            )}
            <input
              type="text"
              autoFocus
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              onKeyDown={handleInputKeyDown}
              placeholder="Search NGO, lead, mobile, TSK-###, QT-###, or jump to page..."
              className="w-full border-0 bg-transparent text-body-md text-on-surface placeholder:text-outline focus:ring-0 p-1"
            />
            <kbd className="hidden sm:inline-block px-1.5 py-0.5 rounded bg-surface-container border border-outline-variant font-mono text-label-sm text-outline">
              ESC
            </kbd>
          </div>
          <div className="max-h-96 overflow-y-auto p-gutter-xs">
            {rows.length === 0 ? (
              <p className="px-gutter-md py-gutter-lg text-center font-body text-body-md text-on-surface-variant">
                {searching ? 'Searching workspace...' : 'No matching clients, tasks, quotations, or pages.'}
              </p>
            ) : (
              rows.map((item, idx) => {
                const showGroupHeader = idx === 0 || rows[idx - 1].group !== item.group;
                return (
                  <React.Fragment key={item.key}>
                    {showGroupHeader && (
                      <div className="px-gutter-md pt-2 pb-1 font-label text-label-sm text-outline uppercase tracking-wider">
                        {item.group}
                      </div>
                    )}
                    <button
                      type="button"
                      onClick={() => navigate(item.href)}
                      onMouseEnter={() => setSelectedIndex(idx)}
                      className={cn(
                        'w-full flex items-center justify-between gap-gutter-md px-gutter-md py-2 rounded text-left transition-colors',
                        idx === selectedIndex
                          ? 'bg-primary-container text-on-primary-container'
                          : 'text-on-surface hover:bg-surface-container-low'
                      )}
                    >
                      <div className="flex items-center gap-gutter-sm min-w-0">
                        <span className="text-on-surface-variant shrink-0">{item.icon}</span>
                        <div className="min-w-0">
                          <div className="font-label text-label-lg truncate">{item.label}</div>
                          {item.hint && (
                            <div className="font-body text-body-sm text-on-surface-variant truncate">
                              {item.hint}
                            </div>
                          )}
                        </div>
                      </div>
                      {item.badge && (
                        <span
                          className={cn(
                            'px-1.5 py-0.5 rounded font-label text-label-sm shrink-0',
                            item.badgeTone === 'lead'
                              ? 'bg-warning-container text-on-warning-container'
                              : item.badgeTone === 'client'
                                ? 'bg-primary-container text-on-primary-container'
                                : 'bg-surface-container text-on-surface-variant'
                          )}
                        >
                          {item.badge}
                        </span>
                      )}
                    </button>
                  </React.Fragment>
                );
              })
            )}
          </div>
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}
