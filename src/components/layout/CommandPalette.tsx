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
  Plus,
  Search,
  Settings,
  Tag,
  User,
  Users,
} from 'lucide-react';
import { UserRole } from '@/models/constants';

interface QuickAction {
  label: string;
  hint: string;
  href: string;
  icon: React.ReactNode;
  roles: UserRole[];
}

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

  const items = useMemo(() => {
    const q = query.trim().toLowerCase();
    return QUICK_ACTIONS.filter(
      (item) =>
        item.roles.includes(role) &&
        (!q || item.label.toLowerCase().includes(q) || item.hint.toLowerCase().includes(q))
    );
  }, [query, role]);

  useEffect(() => {
    setSelectedIndex(0);
  }, [query, open]);

  function handleOpenChange(nextOpen: boolean) {
    if (!nextOpen) {
      setQuery('');
      setSelectedIndex(0);
    }
    onOpenChange(nextOpen);
  }

  function navigate(href: string) {
    handleOpenChange(false);
    router.push(href);
  }

  function handleInputKeyDown(e: React.KeyboardEvent<HTMLInputElement>) {
    if (items.length === 0) return;
    if (e.key === 'ArrowDown') {
      e.preventDefault();
      setSelectedIndex((prev) => (prev + 1) % items.length);
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      setSelectedIndex((prev) => (prev - 1 + items.length) % items.length);
    } else if (e.key === 'Enter') {
      e.preventDefault();
      const target = items[selectedIndex] || items[0];
      if (target) navigate(target.href);
    }
  }

  return (
    <Dialog.Root open={open} onOpenChange={handleOpenChange}>
      <Dialog.Portal>
        <Dialog.Overlay className="fixed inset-0 z-50 bg-black/40" />
        <Dialog.Content className="fixed left-1/2 top-[18%] z-50 w-[calc(100%-2rem)] max-w-lg -translate-x-1/2 rounded-md border border-outline-variant bg-surface shadow-overlay overflow-hidden focus:outline-none">
          <Dialog.Title className="sr-only">Quick Command Palette</Dialog.Title>
          <div className="flex items-center gap-gutter-sm px-gutter-md py-gutter-sm border-b border-outline-variant">
            <Search className="w-4 h-4 text-outline shrink-0" aria-hidden="true" />
            <input
              type="text"
              autoFocus
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              onKeyDown={handleInputKeyDown}
              placeholder="Jump to view, create task, or open calendar..."
              className="w-full border-0 bg-transparent text-body-md text-on-surface placeholder:text-outline focus:ring-0 p-1"
            />
            <kbd className="hidden sm:inline-block px-1.5 py-0.5 rounded bg-surface-container border border-outline-variant font-mono text-label-sm text-outline">
              ESC
            </kbd>
          </div>
          <div className="max-h-72 overflow-y-auto p-gutter-xs divide-y divide-outline-variant/40">
            {items.length === 0 ? (
              <p className="px-gutter-md py-gutter-lg text-center font-body text-body-md text-on-surface-variant">
                No matching destinations.
              </p>
            ) : (
              items.map((item, idx) => (
                <button
                  key={item.href}
                  type="button"
                  onMouseEnter={() => setSelectedIndex(idx)}
                  onClick={() => navigate(item.href)}
                  className={`w-full flex items-center justify-between gap-gutter-sm px-gutter-md py-gutter-sm rounded text-left text-on-surface transition-colors duration-state-change ${
                    idx === selectedIndex ? 'bg-surface-container' : 'hover:bg-surface-container-low'
                  }`}
                >
                  <span className="flex items-center gap-gutter-sm">
                    <span className="text-on-surface-variant">{item.icon}</span>
                    <span className="font-label text-label-lg">{item.label}</span>
                  </span>
                  <span className="font-label text-label-sm text-outline">{item.hint}</span>
                </button>
              ))
            )}
          </div>
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}
