'use client';

import React, { useEffect, useMemo, useState } from 'react';
import { useRouter } from 'next/navigation';
import { ArrowLeftRight, Calendar, CheckCheck, Clock, FileUp, UserCheck } from 'lucide-react';
import { Button } from '@/components/ui/Button';
import { PageHeader } from '@/components/ui/PageHeader';
import { useToast } from '@/components/ui/Toast';
import { cn, formatRelativeTime } from '@/lib/utils';
import { fetchJson } from '@/lib/fetch-json';
import { NotificationCategory } from '@/models/constants';

export interface NotificationDTO {
  id: string;
  category: NotificationCategory;
  title: string;
  body: string;
  taskId: string | null;
  taskCode: string;
  clientId?: string | null;
  isRead: boolean;
  createdAt: string;
}

export function NotificationsView({
  initialItems,
  isAdmin = false,
}: {
  initialItems: NotificationDTO[];
  isAdmin?: boolean;
}) {
  const router = useRouter();
  const { showToast } = useToast();
  const [items, setItems] = useState<NotificationDTO[]>(initialItems);
  useEffect(() => {
    setItems(initialItems);
  }, [initialItems]);
  const [filter, setFilter] = useState<'all' | 'unread' | 'handover' | 'deadline'>('all');
  const [busy, setBusy] = useState(false);

  const unreadCount = useMemo(() => items.filter((i) => !i.isRead).length, [items]);

  const filtered = useMemo(() => {
    return items.filter((i) => {
      if (filter === 'unread') return !i.isRead;
      if (filter === 'handover') {
        return i.category === 'HANDOVER' || i.category === 'ASSIGNMENT' || i.category === 'DOCUMENT';
      }
      if (filter === 'deadline') return i.category === 'DEADLINE';
      return true;
    });
  }, [items, filter]);

  async function markAllRead() {
    setBusy(true);
    try {
      await fetchJson(
        '/api/notifications/read-all',
        { method: 'POST' },
        'Unable to mark notifications as read.'
      );
      setItems((prev) => prev.map((i) => ({ ...i, isRead: true })));
      showToast('All notifications marked as read.');
      router.refresh();
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Unable to mark notifications read.', 'error');
    } finally {
      setBusy(false);
    }
  }

  async function openNotification(item: NotificationDTO) {
    if (!item.isRead) {
      setItems((prev) => prev.map((i) => (i.id === item.id ? { ...i, isRead: true } : i)));
      try {
        await fetchJson(`/api/notifications/${item.id}`, { method: 'PATCH' });
      } catch {
        // Non-blocking notification read update during navigation.
      }
    }
    if (item.taskId) {
      router.push(`/tasks/${item.taskId}`);
    } else if (item.clientId) {
      router.push(`${isAdmin ? '/admin/clients' : '/workspace/clients'}/${item.clientId}`);
    }
  }

  function getCategoryIcon(cat: NotificationCategory) {
    if (cat === 'DEADLINE') {
      return (
        <div className="w-8 h-8 rounded bg-error-container text-on-error-container flex items-center justify-center shrink-0">
          <Clock className="w-4 h-4" />
        </div>
      );
    }
    if (cat === 'ASSIGNMENT') {
      return (
        <div className="w-8 h-8 rounded bg-info-container text-on-info-container flex items-center justify-center shrink-0">
          <UserCheck className="w-4 h-4" />
        </div>
      );
    }
    if (cat === 'DOCUMENT') {
      return (
        <div className="w-8 h-8 rounded bg-surface-container text-on-surface-variant flex items-center justify-center shrink-0">
          <FileUp className="w-4 h-4" />
        </div>
      );
    }
    return (
      <div className="w-8 h-8 rounded bg-warning-container text-on-warning-container flex items-center justify-center shrink-0">
        <ArrowLeftRight className="w-4 h-4" />
      </div>
    );
  }

  return (
    <>
      <PageHeader
        title="Notifications"
        subtitle="Handover alerts, assignments, and compliance deadlines."
        actions={
          <Button
            variant="secondary"
            disabled={unreadCount === 0 || busy}
            onClick={markAllRead}
          >
            <CheckCheck className="w-4 h-4" />
            <span>Mark all as read</span>
          </Button>
        }
      />

      <div className="px-gutter-lg lg:px-gutter-xl py-gutter-sm border-b border-outline-variant bg-surface-container-low flex items-center gap-gutter-xs overflow-x-auto">
        {[
          { key: 'all' as const, label: `All (${items.length})` },
          { key: 'unread' as const, label: `Unread (${unreadCount})` },
          { key: 'handover' as const, label: 'Handovers & Pool' },
          { key: 'deadline' as const, label: 'Deadlines' },
        ].map((t) => (
          <button
            key={t.key}
            type="button"
            onClick={() => setFilter(t.key)}
            className={cn(
              'px-gutter-sm py-1 rounded font-label text-label-md whitespace-nowrap',
              filter === t.key
                ? 'bg-surface text-on-surface border border-outline-variant'
                : 'text-on-surface-variant hover:bg-surface-container'
            )}
          >
            {t.label}
          </button>
        ))}
      </div>

      <main className="flex-1 p-gutter-lg lg:p-gutter-xl overflow-y-auto">
        <div className="max-w-4xl mx-auto rounded-lg border border-outline-variant bg-surface divide-y divide-outline-variant">
          {filtered.length === 0 ? (
            <div className="p-gutter-xl text-center space-y-gutter-xs">
              <Calendar className="w-6 h-6 text-outline mx-auto" />
              <p className="font-headline text-headline-sm text-on-surface">All caught up</p>
              <p className="font-body text-body-md text-on-surface-variant">
                No notifications in this view.
              </p>
            </div>
          ) : (
            filtered.map((item) => (
              <div
                key={item.id}
                className={cn(
                  'p-gutter-lg flex items-start justify-between gap-gutter-md transition-colors',
                  !item.isRead && 'bg-primary-container/20'
                )}
              >
                <div className="flex items-start gap-gutter-md min-w-0">
                  {getCategoryIcon(item.category)}
                  <div className="space-y-gutter-xs min-w-0">
                    <div className="flex flex-wrap items-center gap-gutter-sm">
                      {!item.isRead && (
                        <span className="w-2 h-2 rounded-full bg-primary" aria-label="Unread" />
                      )}
                      <span className="font-label text-label-lg text-on-surface">{item.title}</span>
                      <span className="font-body text-body-sm text-outline tabular-nums">
                        {formatRelativeTime(item.createdAt)}
                      </span>
                    </div>
                    <p className="font-body text-body-md text-on-surface-variant">{item.body}</p>
                  </div>
                </div>

                {(item.taskId || item.clientId) && (
                  <Button
                    size="sm"
                    variant={item.category === 'HANDOVER' && !item.isRead ? 'primary' : 'secondary'}
                    onClick={() => openNotification(item)}
                    className="shrink-0"
                  >
                    {item.taskId
                      ? item.category === 'HANDOVER'
                        ? 'Review & Pick'
                        : 'Open Task'
                      : 'Open Lead'}
                  </Button>
                )}
              </div>
            ))
          )}
        </div>
      </main>
    </>
  );
}
