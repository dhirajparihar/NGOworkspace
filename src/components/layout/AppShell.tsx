'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import {
  BarChart3,
  Bell,
  Building2,
  CalendarDays,
  CheckSquare,
  FileText,
  History,
  IndianRupee,
  Layers,
  LayoutDashboard,
  LogOut,
  Menu,
  Moon,
  Search,
  Settings,
  Sun,
  Tag,
  User as UserIcon,
  Users,
  X,
} from 'lucide-react';
import { cn, getInitials } from '@/lib/utils';
import { AuthUserDTO } from '@/lib/auth/session';
import { NumericBadge } from '@/components/ui/Badge';
import { CommandPalette } from './CommandPalette';

interface NavItem {
  label: string;
  href: string;
  icon: React.ReactNode;
  badge?: number;
  matchPrefix?: boolean;
}

interface NavGroup {
  section: string;
  items: NavItem[];
}

export function AppShell({
  user,
  taskBadgeCount = 0,
  unreadNotificationCount = 0,
  children,
}: {
  user: AuthUserDTO;
  taskBadgeCount?: number;
  unreadNotificationCount?: number;
  children: React.ReactNode;
}) {
  const pathname = usePathname();
  const router = useRouter();
  const [mobileOpen, setMobileOpen] = useState(false);
  const [paletteOpen, setPaletteOpen] = useState(false);
  const [dark, setDark] = useState(false);
  const [loggingOut, setLoggingOut] = useState(false);

  useEffect(() => {
    try {
      const saved = window.localStorage.getItem('ngo_workspace_theme');
      if (saved === 'dark') {
        setDark(true);
        document.documentElement.classList.add('dark');
      }
    } catch {
      // Ignore storage access errors in restricted browsers.
    }
  }, []);

  useEffect(() => {
    let lastHiddenAt = 0;
    const onVisibilityChange = () => {
      if (document.visibilityState === 'hidden') {
        lastHiddenAt = Date.now();
      } else if (
        document.visibilityState === 'visible' &&
        lastHiddenAt > 0 &&
        Date.now() - lastHiddenAt >= 60_000
      ) {
        lastHiddenAt = 0;
        router.refresh();
      }
    };
    document.addEventListener('visibilitychange', onVisibilityChange);
    return () => document.removeEventListener('visibilitychange', onVisibilityChange);
  }, [router]);

  const isAdmin = user.role === 'ADMIN';

  const navGroups: NavGroup[] = isAdmin
    ? [
        {
          section: 'Operations',
          items: [
            {
              label: 'Dashboard',
              href: '/admin',
              icon: <LayoutDashboard className="w-[18px] h-[18px]" />,
            },
            {
              label: 'Tasks',
              href: '/admin/tasks',
              icon: <CheckSquare className="w-[18px] h-[18px]" />,
              badge: taskBadgeCount,
              matchPrefix: true,
            },
            {
              label: 'Clients',
              href: '/admin/clients',
              icon: <Building2 className="w-[18px] h-[18px]" />,
              matchPrefix: true,
            },
            {
              label: 'Calendar',
              href: '/calendar',
              icon: <CalendarDays className="w-[18px] h-[18px]" />,
            },
          ],
        },
        {
          section: 'Billing & Catalog',
          items: [
            {
              label: 'Quotations',
              href: '/admin/quotations',
              icon: <FileText className="w-[18px] h-[18px]" />,
              matchPrefix: true,
            },
            {
              label: 'Invoices',
              href: '/admin/payments',
              icon: <IndianRupee className="w-[18px] h-[18px]" />,
              matchPrefix: true,
            },
            {
              label: 'Services',
              href: '/services',
              icon: <Tag className="w-[18px] h-[18px]" />,
              matchPrefix: true,
            },
          ],
        },
        {
          section: 'Agency',
          items: [
            {
              label: 'Employees',
              href: '/admin/employees',
              icon: <Users className="w-[18px] h-[18px]" />,
              matchPrefix: true,
            },
            {
              label: 'Reports',
              href: '/admin/reports',
              icon: <BarChart3 className="w-[18px] h-[18px]" />,
            },
            {
              label: 'Notifications',
              href: '/notifications',
              icon: <Bell className="w-[18px] h-[18px]" />,
              badge: unreadNotificationCount,
            },
            {
              label: 'Settings',
              href: '/admin/settings',
              icon: <Settings className="w-[18px] h-[18px]" />,
            },
          ],
        },
      ]
    : [
        {
          section: 'Operations',
          items: [
            {
              label: 'Dashboard',
              href: '/workspace',
              icon: <LayoutDashboard className="w-[18px] h-[18px]" />,
            },
            {
              label: 'Tasks',
              href: '/workspace/tasks',
              icon: <CheckSquare className="w-[18px] h-[18px]" />,
              badge: taskBadgeCount,
              matchPrefix: true,
            },
            {
              label: 'Clients',
              href: '/workspace/clients',
              icon: <Building2 className="w-[18px] h-[18px]" />,
              matchPrefix: true,
            },
            {
              label: 'Calendar',
              href: '/calendar',
              icon: <CalendarDays className="w-[18px] h-[18px]" />,
            },
          ],
        },
        {
          section: 'Billing & Catalog',
          items: [
            {
              label: 'Quotations',
              href: '/workspace/quotations',
              icon: <FileText className="w-[18px] h-[18px]" />,
              matchPrefix: true,
            },
            {
              label: 'Invoices',
              href: '/workspace/payments',
              icon: <IndianRupee className="w-[18px] h-[18px]" />,
              matchPrefix: true,
            },
            {
              label: 'Services',
              href: '/services',
              icon: <Tag className="w-[18px] h-[18px]" />,
              matchPrefix: true,
            },
          ],
        },
        {
          section: 'Personal',
          items: [
            {
              label: 'My Work History',
              href: '/workspace/history',
              icon: <History className="w-[18px] h-[18px]" />,
            },
            {
              label: 'Notifications',
              href: '/notifications',
              icon: <Bell className="w-[18px] h-[18px]" />,
              badge: unreadNotificationCount,
            },
            {
              label: 'Profile',
              href: '/workspace/profile',
              icon: <UserIcon className="w-[18px] h-[18px]" />,
            },
          ],
        },
      ];

  function toggleTheme() {
    const next = !dark;
    setDark(next);
    document.documentElement.classList.toggle('dark', next);
    try {
      window.localStorage.setItem('ngo_workspace_theme', next ? 'dark' : 'light');
    } catch {
      // Ignore storage access errors.
    }
  }

  async function handleSignOut() {
    setLoggingOut(true);
    try {
      await fetch('/api/auth/logout', { method: 'POST' });
    } finally {
      router.push('/login');
      router.refresh();
    }
  }

  const renderSidebarContent = (showMobileClose: boolean) => (
    <div className="flex flex-col h-full justify-between bg-surface-container-low">
      <div className="flex-1 min-h-0 flex flex-col">
        {/* Brand Header */}
        <div className="h-[52px] px-gutter-lg flex items-center justify-between gap-gutter-xs border-b border-outline-variant shrink-0">
          <Link href={isAdmin ? '/admin' : '/workspace'} className="flex items-center gap-gutter-sm min-w-0">
            <div className="w-6 h-6 rounded bg-primary flex items-center justify-center text-on-primary shrink-0">
              <Layers className="w-3.5 h-3.5" aria-hidden="true" />
            </div>
            <span className="font-headline text-headline-sm text-on-surface whitespace-nowrap truncate">
              NJmanager
            </span>
          </Link>
          <div className="flex items-center gap-gutter-xs shrink-0">
            <span className="px-gutter-sm py-0.5 rounded bg-primary-container text-on-primary-container font-label text-label-sm">
              {isAdmin ? 'Admin' : 'Employee'}
            </span>
            {showMobileClose && (
              <button
                type="button"
                onClick={() => setMobileOpen(false)}
                aria-label="Close navigation menu"
                className="inline-flex items-center justify-center w-7 h-7 rounded text-on-surface-variant hover:bg-surface-container lg:hidden"
              >
                <X className="w-4 h-4" />
              </button>
            )}
          </div>
        </div>

        {/* Quick Command Trigger */}
        <div className="px-gutter-md pt-gutter-md shrink-0">
          <button
            type="button"
            onClick={() => setPaletteOpen(true)}
            className="w-full flex items-center justify-between gap-gutter-sm px-gutter-sm py-1.5 rounded border border-outline-variant bg-surface text-on-surface-variant hover:text-on-surface hover:border-outline transition-colors duration-state-change"
          >
            <span className="flex items-center gap-gutter-xs font-body text-body-sm">
              <Search className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Quick jump...</span>
            </span>
            <kbd className="font-mono text-label-sm text-outline">Ctrl K</kbd>
          </button>
        </div>

        {/* Grouped Navigation */}
        <nav className="flex-1 overflow-y-auto p-gutter-md space-y-gutter-md" aria-label="Workspace sections">
          {navGroups.map((group) => (
            <div key={group.section} className="space-y-gutter-xs">
              <p className="px-gutter-sm font-label text-label-sm uppercase tracking-wider text-outline">
                {group.section}
              </p>
              <div className="space-y-0.5">
                {group.items.map((item) => {
                  const active = item.matchPrefix
                    ? pathname === item.href || pathname.startsWith(`${item.href}/`)
                    : pathname === item.href;
                  return (
                    <Link
                      key={item.href}
                      href={item.href}
                      onClick={() => setMobileOpen(false)}
                      aria-current={active ? 'page' : undefined}
                      className={cn(
                        'flex items-center justify-between px-gutter-sm py-1.5 rounded transition-colors duration-state-change ease-state-change',
                        active
                          ? 'bg-primary-container/60 text-primary font-medium'
                          : 'text-on-surface-variant hover:bg-surface-container hover:text-on-surface'
                      )}
                    >
                      <span className="flex items-center gap-gutter-sm min-w-0">
                        {item.icon}
                        <span className="font-label text-label-lg truncate">{item.label}</span>
                      </span>
                      {typeof item.badge === 'number' && item.badge > 0 && (
                        <NumericBadge count={item.badge} />
                      )}
                    </Link>
                  );
                })}
              </div>
            </div>
          ))}
        </nav>
      </div>

      {/* Footer: Theme & Current User */}
      <div className="p-gutter-md border-t border-outline-variant space-y-gutter-xs">
        <button
          type="button"
          onClick={toggleTheme}
          className="w-full flex items-center gap-gutter-sm px-gutter-sm py-1.5 rounded text-on-surface-variant hover:bg-surface-container hover:text-on-surface font-label text-label-md transition-colors duration-state-change"
        >
          {dark ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
          <span>{dark ? 'Light theme' : 'Dark theme'}</span>
        </button>

        <div className="flex items-center gap-gutter-sm px-gutter-sm py-1.5 rounded hover:bg-surface-container transition-colors duration-state-change">
          <div className="w-7 h-7 rounded-full bg-primary-container text-on-primary-container flex items-center justify-center shrink-0">
            <span className="font-label text-label-sm">{getInitials(user.name)}</span>
          </div>
          <div className="min-w-0 flex-1">
            <p className="font-label text-label-md text-on-surface truncate">{user.name}</p>
            <p className="font-body text-body-sm text-outline truncate">{user.title}</p>
          </div>
          <button
            type="button"
            onClick={handleSignOut}
            disabled={loggingOut}
            title="Sign out"
            aria-label="Sign out"
            className="inline-flex items-center justify-center w-7 h-7 rounded text-on-surface-variant hover:bg-surface-container-high hover:text-on-surface shrink-0 disabled:opacity-50"
          >
            <LogOut className="w-4 h-4" aria-hidden="true" />
          </button>
        </div>
      </div>
    </div>
  );

  return (
    <div className="min-h-screen flex flex-col lg:flex-row bg-background">
      {/* Mobile / Tablet Header */}
      <header className="lg:hidden flex items-center justify-between px-gutter-lg py-gutter-md border-b border-outline-variant bg-surface shrink-0">
        <div className="flex items-center gap-gutter-sm">
          <button
            type="button"
            onClick={() => setMobileOpen(true)}
            aria-label="Open navigation menu"
            className="inline-flex items-center justify-center w-8 h-8 rounded text-on-surface-variant hover:bg-surface-container"
          >
            <Menu className="w-5 h-5" aria-hidden="true" />
          </button>
          <div className="flex items-center gap-gutter-sm">
            <div className="w-6 h-6 rounded bg-primary flex items-center justify-center text-on-primary">
              <Layers className="w-3.5 h-3.5" aria-hidden="true" />
            </div>
            <span className="font-headline text-headline-sm text-on-surface">NJmanager</span>
          </div>
        </div>
        <span className="px-gutter-sm py-0.5 rounded-full bg-primary-container text-on-primary-container font-label text-label-sm">
          {isAdmin ? 'Admin' : 'Employee'}
        </span>
      </header>

      {/* Mobile Drawer */}
      {mobileOpen && (
        <div className="fixed inset-0 z-50 lg:hidden flex">
          <div
            className="fixed inset-0 bg-black/40"
            onClick={() => setMobileOpen(false)}
            aria-hidden="true"
          />
          <aside className="relative z-10 w-64 max-w-[85vw] h-full border-r border-outline-variant bg-surface-container-low">
            {renderSidebarContent(true)}
          </aside>
        </div>
      )}

      {/* Desktop Persistent Sidebar */}
      <aside
        className="hidden lg:flex lg:flex-col lg:w-60 lg:shrink-0 lg:sticky lg:top-0 lg:h-screen border-r border-outline-variant bg-surface-container-low"
        aria-label="Primary navigation"
      >
        {renderSidebarContent(false)}
      </aside>

      {/* Main Content */}
      <div className="flex-1 min-w-0 flex flex-col bg-background">{children}</div>

      <CommandPalette open={paletteOpen} onOpenChange={setPaletteOpen} role={user.role} />
    </div>
  );
}
