'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import {
  BarChart3,
  Bell,
  Building2,
  CalendarDays,
  Check,
  CheckSquare,
  Clock,
  Copy,
  ExternalLink,
  FileText,
  Globe,
  History,
  IndianRupee,
  Info,
  LayoutDashboard,
  LogOut,
  Mail,
  MapPin,
  Menu,
  Moon,
  Phone,
  PhoneCall,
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
import {
  ConsultancyPublicInfo,
  DEFAULT_BILLING_PROFILE,
  toSafeExternalUrl,
} from '@/lib/billing/billing-types';
import { NumericBadge } from '@/components/ui/Badge';
import { BrandLogo } from '@/components/ui/BrandLogo';
import { Modal } from '@/components/ui/Modal';
import { useToast } from '@/components/ui/Toast';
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
  followUpBadgeCount = 0,
  unreadNotificationCount = 0,
  orgInfo,
  children,
}: {
  user: AuthUserDTO;
  taskBadgeCount?: number;
  followUpBadgeCount?: number;
  unreadNotificationCount?: number;
  orgInfo?: ConsultancyPublicInfo;
  children: React.ReactNode;
}) {
  const pathname = usePathname();
  const router = useRouter();
  const { showToast } = useToast();
  const [mobileOpen, setMobileOpen] = useState(false);
  const [paletteOpen, setPaletteOpen] = useState(false);
  const [orgModalOpen, setOrgModalOpen] = useState(false);
  const [copiedKey, setCopiedKey] = useState<string | null>(null);
  const [dark, setDark] = useState(false);
  const [collapsed, setCollapsed] = useState(false);
  const [loggingOut, setLoggingOut] = useState(false);

  const info: ConsultancyPublicInfo = orgInfo ?? DEFAULT_BILLING_PROFILE;
  const safeWebsiteUrl = toSafeExternalUrl(info.website);
  const safeMapUrl = toSafeExternalUrl(info.mapUrl);

  async function copyOrgField(key: string, value: string, label: string) {
    try {
      await navigator.clipboard.writeText(value);
      setCopiedKey(key);
      showToast(`${label} copied.`);
      setTimeout(() => setCopiedKey((prev) => (prev === key ? null : prev)), 1800);
    } catch {
      showToast('Copy failed. Select and copy manually.', 'error');
    }
  }

  useEffect(() => {
    try {
      const saved = window.localStorage.getItem('ngo_workspace_theme');
      if (saved === 'dark') {
        setDark(true);
        document.documentElement.classList.add('dark');
      }
      if (window.localStorage.getItem('ngo_workspace_sidebar_collapsed') === '1') {
        setCollapsed(true);
      }
    } catch {
      // Ignore storage access errors in restricted browsers.
    }
  }, []);

  function toggleSidebar() {
    setCollapsed((prev) => {
      const next = !prev;
      try {
        window.localStorage.setItem('ngo_workspace_sidebar_collapsed', next ? '1' : '0');
      } catch {
        // Ignore storage access errors.
      }
      return next;
    });
  }

  useEffect(() => {
    function onKeyDown(e: KeyboardEvent) {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'b') {
        e.preventDefault();
        toggleSidebar();
      }
    }
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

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
              label: 'Follow-Ups',
              href: '/follow-ups',
              icon: <PhoneCall className="w-[18px] h-[18px]" />,
              badge: followUpBadgeCount,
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
              label: 'Follow-Ups',
              href: '/follow-ups',
              icon: <PhoneCall className="w-[18px] h-[18px]" />,
              badge: followUpBadgeCount,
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

  const renderSidebarContent = (showMobileClose: boolean) => {
    const isCompact = !showMobileClose && collapsed;

    return (
      <div className="flex flex-col h-full justify-between bg-surface-container-low">
        <div className="flex-1 min-h-0 flex flex-col">
          {/* Brand Header */}
          <div
            className={cn(
              'h-[52px] flex items-center border-b border-outline-variant shrink-0',
              isCompact ? 'justify-center px-2' : 'justify-between gap-1.5 px-gutter-md'
            )}
          >
            {!isCompact && (
              <Link
                href={isAdmin ? '/admin' : '/workspace'}
                prefetch={false}
                className="flex items-center gap-gutter-sm min-w-0"
              >
                <BrandLogo size="compact" />
                <span className="font-headline text-headline-sm text-on-surface whitespace-nowrap">
                  NJI Manager
                </span>
              </Link>
            )}
            <div className="flex items-center gap-1 shrink-0">
              {!showMobileClose && (
                <button
                  type="button"
                  onClick={toggleSidebar}
                  title={
                    isCompact ? 'Expand sidebar (Ctrl+B)' : 'Collapse sidebar (Ctrl+B)'
                  }
                  aria-label={isCompact ? 'Expand sidebar' : 'Collapse sidebar'}
                  aria-expanded={!isCompact}
                  className="hidden lg:inline-flex items-center justify-center w-7 h-7 rounded text-on-surface-variant hover:bg-surface-container hover:text-on-surface"
                >
                  <Menu className="w-4 h-4" aria-hidden="true" />
                </button>
              )}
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
          <div className={cn('pt-gutter-md shrink-0', isCompact ? 'px-2' : 'px-gutter-md')}>
            <button
              type="button"
              onClick={() => setPaletteOpen(true)}
              title={isCompact ? 'Quick jump (Ctrl+K)' : undefined}
              aria-label="Quick jump"
              className={cn(
                'w-full flex items-center rounded border border-outline-variant bg-surface text-on-surface-variant hover:text-on-surface hover:border-outline transition-colors duration-state-change',
                isCompact ? 'justify-center py-1.5' : 'justify-between gap-gutter-sm px-gutter-sm py-1.5'
              )}
            >
              <span className="flex items-center gap-gutter-xs font-body text-body-sm">
                <Search className="w-3.5 h-3.5" aria-hidden="true" />
                {!isCompact && <span>Quick jump...</span>}
              </span>
              {!isCompact && <kbd className="font-mono text-label-sm text-outline">Ctrl K</kbd>}
            </button>
          </div>

          {/* Grouped Navigation */}
          <nav
            className={cn(
              'flex-1 overflow-y-auto',
              isCompact ? 'p-2 space-y-2' : 'p-gutter-md space-y-gutter-md'
            )}
            aria-label="Workspace sections"
          >
            {navGroups.map((group) => (
              <div
                key={group.section}
                className={cn(
                  isCompact
                    ? 'space-y-1 pt-2 border-t border-outline-variant/60 first:border-t-0 first:pt-0'
                    : 'space-y-gutter-xs'
                )}
              >
                {!isCompact && (
                  <p className="px-gutter-sm font-label text-label-sm uppercase tracking-wider text-outline">
                    {group.section}
                  </p>
                )}
                <div className={cn(isCompact ? 'space-y-1' : 'space-y-0.5')}>
                  {group.items.map((item) => {
                    const active = item.matchPrefix
                      ? pathname === item.href || pathname.startsWith(`${item.href}/`)
                      : pathname === item.href;
                    const hasBadge = typeof item.badge === 'number' && item.badge > 0;
                    return (
                      <Link
                        key={item.href}
                        href={item.href}
                        prefetch={false}
                        title={
                          isCompact
                            ? `${item.label}${hasBadge ? ` (${item.badge})` : ''}`
                            : undefined
                        }
                        onClick={() => setMobileOpen(false)}
                        aria-current={active ? 'page' : undefined}
                        className={cn(
                          'relative flex items-center rounded transition-colors duration-state-change ease-state-change',
                          isCompact ? 'justify-center h-9 w-full' : 'justify-between px-gutter-sm py-1.5',
                          active
                            ? 'bg-primary-container/60 text-primary font-medium'
                            : 'text-on-surface-variant hover:bg-surface-container hover:text-on-surface'
                        )}
                      >
                        <span className="flex items-center gap-gutter-sm min-w-0">
                          {item.icon}
                          {!isCompact && (
                            <span className="font-label text-label-lg truncate">{item.label}</span>
                          )}
                        </span>
                        {!isCompact && hasBadge && <NumericBadge count={item.badge!} />}
                        {isCompact && hasBadge && (
                          <span
                            className="absolute top-1.5 right-2 w-2 h-2 rounded-full bg-primary"
                            aria-hidden="true"
                          />
                        )}
                      </Link>
                    );
                  })}
                </div>
              </div>
            ))}
          </nav>
        </div>

        {/* Footer: NGO Info & Current User (+ Theme & Sign Out) */}
        <div
          className={cn(
            'border-t border-outline-variant',
            isCompact ? 'p-2 space-y-1 flex flex-col items-center' : 'p-gutter-md space-y-gutter-xs'
          )}
        >
          {isCompact ? (
            <>
              <button
                type="button"
                onClick={() => setOrgModalOpen(true)}
                title={`${info.consultancyName} Info`}
                aria-label={`${info.consultancyName} Info`}
                className="inline-flex items-center justify-center w-9 h-8 rounded text-on-surface-variant hover:bg-surface-container hover:text-on-surface"
              >
                <Info className="w-4 h-4" aria-hidden="true" />
              </button>
              <button
                type="button"
                onClick={toggleTheme}
                title={dark ? 'Switch to light theme' : 'Switch to dark theme'}
                aria-label={dark ? 'Switch to light theme' : 'Switch to dark theme'}
                className="inline-flex items-center justify-center w-9 h-8 rounded text-on-surface-variant hover:bg-surface-container hover:text-on-surface"
              >
                {dark ? (
                  <Sun className="w-4 h-4" aria-hidden="true" />
                ) : (
                  <Moon className="w-4 h-4" aria-hidden="true" />
                )}
              </button>
              <button
                type="button"
                onClick={handleSignOut}
                disabled={loggingOut}
                title={`Sign out (${user.name})`}
                aria-label="Sign out"
                className="inline-flex items-center justify-center w-9 h-8 rounded text-on-surface-variant hover:bg-surface-container hover:text-on-surface disabled:opacity-50"
              >
                <LogOut className="w-4 h-4" aria-hidden="true" />
              </button>
            </>
          ) : (
            <>
              <button
                type="button"
                onClick={() => {
                  setMobileOpen(false);
                  setOrgModalOpen(true);
                }}
                className="w-full flex items-center justify-between gap-gutter-sm px-gutter-sm py-1.5 rounded text-on-surface-variant hover:bg-surface-container hover:text-on-surface font-label text-label-md transition-colors duration-state-change"
              >
                <span className="flex items-center gap-gutter-sm min-w-0">
                  <Info className="w-4 h-4 shrink-0" />
                  <span className="truncate">{info.consultancyName} Info</span>
                </span>
                <span className="font-mono text-[11px] text-outline shrink-0">
                  {info.website.replace(/^https?:\/\//i, '').replace(/\/+$/, '')}
                </span>
              </button>

              <div className="flex items-center gap-gutter-sm px-gutter-sm py-1.5 rounded hover:bg-surface-container transition-colors duration-state-change">
                <div className="w-7 h-7 rounded-full bg-primary-container text-on-primary-container flex items-center justify-center shrink-0">
                  <span className="font-label text-label-sm">{getInitials(user.name)}</span>
                </div>
                <div className="min-w-0 flex-1">
                  <p className="font-label text-label-md text-on-surface truncate">{user.name}</p>
                  <p className="font-body text-body-sm text-outline truncate">
                    {user.title} · {isAdmin ? 'Admin' : 'Employee'}
                  </p>
                </div>
                <div className="flex items-center gap-0.5 shrink-0">
                  <button
                    type="button"
                    onClick={toggleTheme}
                    title={dark ? 'Switch to light theme' : 'Switch to dark theme'}
                    aria-label={dark ? 'Switch to light theme' : 'Switch to dark theme'}
                    className="inline-flex items-center justify-center w-7 h-7 rounded text-on-surface-variant hover:bg-surface-container-high hover:text-on-surface shrink-0"
                  >
                    {dark ? (
                      <Sun className="w-4 h-4" aria-hidden="true" />
                    ) : (
                      <Moon className="w-4 h-4" aria-hidden="true" />
                    )}
                  </button>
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
            </>
          )}
        </div>
      </div>
    );
  };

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
            <BrandLogo size="compact" />
            <span className="font-headline text-headline-sm text-on-surface">NJI Manager</span>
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
        className={cn(
          'hidden lg:flex lg:flex-col lg:shrink-0 lg:sticky lg:top-0 lg:h-screen border-r border-outline-variant bg-surface-container-low transition-[width] duration-150 ease-out',
          collapsed ? 'lg:w-[64px]' : 'lg:w-60'
        )}
        aria-label="Primary navigation"
      >
        {renderSidebarContent(false)}
      </aside>

      {/* Main Content */}
      <div className="flex-1 min-w-0 flex flex-col bg-background">{children}</div>

      <CommandPalette open={paletteOpen} onOpenChange={setPaletteOpen} role={user.role} />

      <Modal
        open={orgModalOpen}
        onOpenChange={setOrgModalOpen}
        title={info.consultancyName}
        description={info.tagline || 'NGO Registration & Compliance Consultancy'}
      >
        <div className="space-y-3">
          {[
            {
              key: 'website',
              label: 'Website',
              value: info.website,
              href: safeWebsiteUrl,
              icon: <Globe className="w-4 h-4 text-primary shrink-0" />,
            },
            {
              key: 'phone',
              label: 'Primary Phone',
              value: info.phone,
              href: info.phone ? `tel:${info.phone.replace(/\s+/g, '')}` : null,
              icon: <Phone className="w-4 h-4 text-primary shrink-0" />,
            },
            ...(info.secondaryPhone
              ? [
                  {
                    key: 'secondaryPhone',
                    label: 'WhatsApp / Helpline',
                    value: info.secondaryPhone,
                    href: `tel:${info.secondaryPhone.replace(/\s+/g, '')}`,
                    icon: <Phone className="w-4 h-4 text-success shrink-0" />,
                  },
                ]
              : []),
            {
              key: 'email',
              label: 'Contact Email',
              value: info.contactEmail,
              href: info.contactEmail ? `mailto:${info.contactEmail}` : null,
              icon: <Mail className="w-4 h-4 text-primary shrink-0" />,
            },
            {
              key: 'address',
              label: 'Office Address',
              value: info.address,
              href: safeMapUrl,
              icon: <MapPin className="w-4 h-4 text-primary shrink-0" />,
            },
            ...(info.workingHours
              ? [
                  {
                    key: 'hours',
                    label: 'Working Hours',
                    value: info.workingHours,
                    href: null,
                    icon: <Clock className="w-4 h-4 text-outline shrink-0" />,
                  },
                ]
              : []),
          ]
            .filter((row) => Boolean(row.value?.trim()))
            .map((row) => (
              <div
                key={row.key}
                className="flex items-start justify-between gap-2 rounded-md border border-outline-variant bg-surface-container-low/50 px-3 py-2"
              >
                <div className="flex items-start gap-2.5 min-w-0">
                  <div className="mt-0.5">{row.icon}</div>
                  <div className="min-w-0">
                    <p className="font-label text-label-sm text-on-surface-variant">{row.label}</p>
                    {row.href ? (
                      <a
                        href={row.href}
                        target={row.href.startsWith('http') ? '_blank' : undefined}
                        rel={row.href.startsWith('http') ? 'noopener noreferrer' : undefined}
                        className="font-body text-body-md text-primary hover:underline break-all inline-flex items-center gap-1"
                      >
                        <span>{row.value}</span>
                        {row.href.startsWith('http') && <ExternalLink className="w-3 h-3 shrink-0" />}
                      </a>
                    ) : (
                      <p className="font-body text-body-md text-on-surface break-words">
                        {row.value}
                      </p>
                    )}
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => copyOrgField(row.key, row.value, row.label)}
                  aria-label={`Copy ${row.label}`}
                  className="inline-flex items-center justify-center w-7 h-7 rounded text-on-surface-variant hover:text-on-surface hover:bg-surface-container shrink-0"
                >
                  {copiedKey === row.key ? (
                    <Check className="w-3.5 h-3.5 text-success" />
                  ) : (
                    <Copy className="w-3.5 h-3.5" />
                  )}
                </button>
              </div>
            ))}

          {isAdmin && (
            <div className="pt-2 border-t border-outline-variant flex justify-end">
              <Link
                href="/admin/settings"
                prefetch={false}
                onClick={() => setOrgModalOpen(false)}
                className="inline-flex items-center gap-1 font-label text-label-md text-primary hover:underline"
              >
                <Settings className="w-3.5 h-3.5" />
                <span>Edit in Organization Settings</span>
              </Link>
            </div>
          )}
        </div>
      </Modal>
    </div>
  );
}
