import React from 'react';
import { cn } from '@/lib/utils';
import {
  TASK_PRIORITY_LABELS,
  TASK_STATUS_LABELS,
  TaskPriority,
  TaskStatus,
} from '@/models/constants';
import { AlertCircle, ArrowUp, Minus, SignalHigh } from 'lucide-react';

const STATUS_STYLES: Record<TaskStatus, { container: string; dot: string }> = {
  AVAILABLE: {
    container: 'bg-surface-container text-on-surface-variant border border-outline-variant',
    dot: 'bg-outline',
  },
  IN_PROGRESS: {
    container: 'bg-info-container text-on-info-container',
    dot: 'bg-info',
  },
  AWAITING_CLIENT: {
    container: 'bg-warning-container text-on-warning-container',
    dot: 'bg-warning',
  },
  RELEASED: {
    container: 'bg-warning-container text-on-warning-container',
    dot: 'bg-warning',
  },
  PENDING_APPROVAL: {
    container: 'bg-primary-container text-on-primary-container',
    dot: 'bg-primary',
  },
  COMPLETED: {
    container: 'bg-success-container text-on-success-container',
    dot: 'bg-success',
  },
  ARCHIVED: {
    container: 'bg-surface-container text-on-surface-variant border border-outline-variant',
    dot: 'bg-outline',
  },
};

export function StatusBadge({
  status,
  isOverdue = false,
  className,
}: {
  status: TaskStatus;
  isOverdue?: boolean;
  className?: string;
}) {
  if (isOverdue && status !== 'COMPLETED' && status !== 'ARCHIVED') {
    return (
      <span
        role="status"
        className={cn(
          'inline-flex items-center gap-gutter-xs px-gutter-sm py-0.5 rounded-full bg-error-container text-on-error-container whitespace-nowrap',
          className
        )}
      >
        <span className="w-1.5 h-1.5 rounded-full bg-error" aria-hidden="true" />
        <span className="font-label text-label-md">Overdue</span>
      </span>
    );
  }

  const style = STATUS_STYLES[status];
  return (
    <span
      role="status"
      className={cn(
        'inline-flex items-center gap-gutter-xs px-gutter-sm py-0.5 rounded-full whitespace-nowrap',
        style.container,
        className
      )}
    >
      <span className={cn('w-1.5 h-1.5 rounded-full', style.dot)} aria-hidden="true" />
      <span className="font-label text-label-md">{TASK_STATUS_LABELS[status]}</span>
    </span>
  );
}

export function AccountStatusBadge({ status }: { status: 'ACTIVE' | 'INACTIVE' }) {
  const isActive = status === 'ACTIVE';
  return (
    <span
      role="status"
      className={cn(
        'inline-flex items-center gap-gutter-xs px-gutter-sm py-0.5 rounded-full whitespace-nowrap',
        isActive
          ? 'bg-success-container text-on-success-container'
          : 'bg-surface-container text-on-surface-variant border border-outline-variant'
      )}
    >
      <span
        className={cn('w-1.5 h-1.5 rounded-full', isActive ? 'bg-success' : 'bg-outline')}
        aria-hidden="true"
      />
      <span className="font-label text-label-md">{isActive ? 'Active' : 'Inactive'}</span>
    </span>
  );
}

export function PriorityIndicator({ priority }: { priority: TaskPriority }) {
  const config: Record<TaskPriority, { color: string; icon: React.ReactNode }> = {
    URGENT: {
      color: 'text-error',
      icon: <AlertCircle className="w-3.5 h-3.5" aria-hidden="true" />,
    },
    HIGH: {
      color: 'text-warning',
      icon: <SignalHigh className="w-3.5 h-3.5" aria-hidden="true" />,
    },
    MEDIUM: {
      color: 'text-on-surface-variant',
      icon: <Minus className="w-3.5 h-3.5" aria-hidden="true" />,
    },
    LOW: {
      color: 'text-on-surface-variant',
      icon: <ArrowUp className="w-3.5 h-3.5 rotate-180" aria-hidden="true" />,
    },
  };
  const c = config[priority];
  return (
    <span className={cn('inline-flex items-center gap-gutter-xs font-label text-label-md', c.color)}>
      {c.icon}
      <span>{TASK_PRIORITY_LABELS[priority]}</span>
    </span>
  );
}

export function NumericBadge({ count, className }: { count: number; className?: string }) {
  return (
    <span
      className={cn(
        'inline-flex items-center justify-center min-w-[20px] h-5 px-1.5 rounded-full bg-primary-container text-on-primary-container font-label text-label-sm tabular-nums',
        className
      )}
    >
      {count}
    </span>
  );
}
