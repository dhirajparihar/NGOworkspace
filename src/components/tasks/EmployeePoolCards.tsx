'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { Hand } from 'lucide-react';
import { Button } from '@/components/ui/Button';
import { useToast } from '@/components/ui/Toast';
import { formatDate } from '@/lib/utils';

export interface PoolTaskCardDTO {
  id: string;
  code: string;
  title: string;
  clientName: string;
  serviceName: string;
  progressPercent: number;
  dueDate: string;
  handoverNote?: { authorName: string; note: string } | null;
}

export function EmployeePoolCards({ items }: { items: PoolTaskCardDTO[] }) {
  const router = useRouter();
  const { showToast } = useToast();
  const [pickingId, setPickingId] = useState<string | null>(null);

  async function pick(id: string, code: string) {
    setPickingId(id);
    try {
      const res = await fetch(`/api/tasks/${id}/pickup`, { method: 'POST' });
      const data = await res.json();
      if (!res.ok) {
        showToast(data.error?.message || 'Task already claimed.', 'error');
        router.refresh();
        return;
      }
      showToast(`Picked up ${code}`);
      router.push(`/tasks/${id}`);
      router.refresh();
    } finally {
      setPickingId(null);
    }
  }

  if (items.length === 0) {
    return (
      <div className="rounded-md border border-outline-variant bg-surface p-gutter-lg font-body text-body-md text-on-surface-variant">
        No tasks are currently waiting in the Open Pool.
      </div>
    );
  }

  return (
    <div className="space-y-gutter-sm">
      {items.map((item) => (
        <div
          key={item.id}
          className="rounded-md border border-outline-variant bg-surface p-gutter-md flex flex-col sm:flex-row sm:items-center justify-between gap-gutter-md"
        >
          <div className="space-y-1 min-w-0">
            <div className="flex flex-wrap items-center gap-gutter-sm">
              <span className="font-mono text-mono-sm text-outline">{item.code}</span>
              <Link
                href={`/tasks/${item.id}`}
                className="font-label text-label-lg text-on-surface hover:text-primary truncate"
              >
                {item.title}
              </Link>
              <span
                className={
                  item.handoverNote
                    ? 'px-gutter-sm py-0.5 rounded-full bg-warning-container text-on-warning-container font-label text-label-sm'
                    : 'px-gutter-sm py-0.5 rounded-full bg-surface-container text-on-surface-variant font-label text-label-sm'
                }
              >
                {item.handoverNote
                  ? `Released (${item.progressPercent}% progress)`
                  : 'New · Available'}
              </span>
            </div>
            <p className="font-body text-body-sm text-on-surface-variant">
              {item.clientName} · {item.serviceName} · Due {formatDate(item.dueDate)}
            </p>
            {item.handoverNote && (
              <p className="font-body text-body-sm text-on-surface bg-surface-container-low px-gutter-sm py-1 rounded border border-outline-variant">
                <strong>{item.handoverNote.authorName}:</strong> {item.handoverNote.note}
              </p>
            )}
          </div>
          <Button
            size="sm"
            loading={pickingId === item.id}
            onClick={() => pick(item.id, item.code)}
            className="shrink-0"
          >
            <Hand className="w-3.5 h-3.5" />
            <span>{item.handoverNote ? 'Continue Task' : 'Pick Task'}</span>
          </Button>
        </div>
      ))}
    </div>
  );
}
