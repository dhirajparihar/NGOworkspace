import { TASK_STATUS_LABELS, TaskPriority, TaskStatus } from '@/models/constants';

export type TaskSortOption =
  | 'due_asc'
  | 'priority_desc'
  | 'updated_desc'
  | 'progress_asc'
  | 'service'
  | 'client'
  | 'owner'
  | 'status';
export type TaskSortDirection = 'asc' | 'desc';
export type TaskViewMode = 'list' | 'board';

export function getDefaultTaskSortDirection(sortBy: TaskSortOption): TaskSortDirection {
  return sortBy === 'priority_desc' || sortBy === 'updated_desc' ? 'desc' : 'asc';
}

export interface TaskWorkspaceInitialFilters {
  scope?: string;
  view?: string;
  sort?: string;
  owner?: string;
  service?: string;
  q?: string;
  completed?: string;
}

export function parseTaskSort(value?: string): TaskSortOption {
  if (
    value === 'due_asc' ||
    value === 'priority_desc' ||
    value === 'updated_desc' ||
    value === 'progress_asc' ||
    value === 'service' ||
    value === 'client' ||
    value === 'owner' ||
    value === 'status'
  ) {
    return value;
  }
  return 'due_asc';
}

export function parseTaskViewMode(value?: string): TaskViewMode | null {
  if (value === 'list' || value === 'board') return value;
  return null;
}

export interface DueUrgencyInfo {
  label: string;
  tone: 'overdue' | 'today' | 'soon' | 'normal' | 'done';
  diffDays: number;
}

export const DUE_URGENCY_BADGE_CLASSES: Record<DueUrgencyInfo['tone'], string> = {
  overdue: 'bg-error-container text-on-error-container',
  today: 'bg-warning-container text-on-warning-container',
  soon: 'bg-warning-container/70 text-on-warning-container',
  normal: 'bg-surface-container text-on-surface-variant',
  done: 'bg-success-container text-on-success-container',
};

const PRIORITY_RANK: Record<TaskPriority, number> = {
  URGENT: 0,
  HIGH: 1,
  MEDIUM: 2,
  LOW: 3,
};

const IST_DATE_KEY_FMT = new Intl.DateTimeFormat('en-CA', {
  timeZone: 'Asia/Kolkata',
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
});

export function toIstDateKey(date: Date | string): string {
  const d = typeof date === 'string' ? new Date(date) : date;
  if (Number.isNaN(d.getTime())) return '';
  return IST_DATE_KEY_FMT.format(d);
}

function parseDateKeyUtcMs(dateKey: string): number {
  const [y, m, d] = dateKey.split('-').map(Number);
  return Date.UTC(y, (m || 1) - 1, d || 1);
}

/**
 * Formats relative due-date urgency in IST (Asia/Kolkata) calendar days.
 */
export function getDueUrgency(
  dueDateIso: string,
  status: TaskStatus,
  nowMs: number = Date.now()
): DueUrgencyInfo {
  if (status === 'COMPLETED' || status === 'ARCHIVED') {
    return { label: 'Done', tone: 'done', diffDays: 0 };
  }
  const due = new Date(dueDateIso);
  if (Number.isNaN(due.getTime())) {
    return { label: '—', tone: 'normal', diffDays: 0 };
  }
  const dueKey = toIstDateKey(due);
  const todayKey = toIstDateKey(new Date(nowMs));
  const diffDays = Math.round(
    (parseDateKeyUtcMs(dueKey) - parseDateKeyUtcMs(todayKey)) / 86_400_000
  );

  if (diffDays < 0) {
    return {
      label: `${Math.abs(diffDays)}d overdue`,
      tone: 'overdue',
      diffDays,
    };
  }
  if (diffDays === 0) {
    return { label: 'Due today', tone: 'today', diffDays: 0 };
  }
  if (diffDays <= 3) {
    return { label: `${diffDays}d left`, tone: 'soon', diffDays };
  }
  return { label: `${diffDays}d left`, tone: 'normal', diffDays };
}

export function getIstTodayKey(nowMs: number = Date.now()): string {
  return toIstDateKey(new Date(nowMs));
}

export function sortTasks<
  T extends {
    dueDate: string;
    priority: TaskPriority;
    lastUpdatedAt: string;
    progressPercent: number;
    status: TaskStatus;
    serviceName?: string;
    clientName?: string;
    ownerName?: string | null;
  },
>(tasks: T[], sortBy: TaskSortOption, sortDir?: TaskSortDirection): T[] {
  const dir = sortDir ?? getDefaultTaskSortDirection(sortBy);
  const sign = dir === 'asc' ? 1 : -1;
  const copy = [...tasks];

  if (sortBy === 'service') {
    return copy.sort((a, b) => {
      const sa = (a.serviceName || '').trim();
      const sb = (b.serviceName || '').trim();
      return sa.localeCompare(sb, undefined, { sensitivity: 'base' }) * sign;
    });
  }

  if (sortBy === 'client') {
    return copy.sort((a, b) => {
      const ca = (a.clientName || '').trim();
      const cb = (b.clientName || '').trim();
      return ca.localeCompare(cb, undefined, { sensitivity: 'base' }) * sign;
    });
  }

  if (sortBy === 'owner') {
    return copy.sort((a, b) => {
      const oa = (a.ownerName || '').trim();
      const ob = (b.ownerName || '').trim();
      if (!oa && !ob) return 0;
      if (!oa) return 1;
      if (!ob) return -1;
      return oa.localeCompare(ob, undefined, { sensitivity: 'base' }) * sign;
    });
  }

  if (sortBy === 'status') {
    return copy.sort((a, b) => {
      const la = TASK_STATUS_LABELS[a.status] || a.status;
      const lb = TASK_STATUS_LABELS[b.status] || b.status;
      return la.localeCompare(lb, undefined, { sensitivity: 'base' }) * sign;
    });
  }

  if (sortBy === 'priority_desc') {
    // Note: PRIORITY_RANK is 0 = URGENT, 3 = LOW, so 'desc' (high-to-low) puts 0 before 3
    const prioritySign = dir === 'desc' ? 1 : -1;
    return copy.sort(
      (a, b) =>
        (PRIORITY_RANK[a.priority] - PRIORITY_RANK[b.priority]) * prioritySign ||
        new Date(a.dueDate).getTime() - new Date(b.dueDate).getTime()
    );
  }

  if (sortBy === 'updated_desc') {
    return copy.sort((a, b) => {
      const diff = new Date(a.lastUpdatedAt).getTime() - new Date(b.lastUpdatedAt).getTime();
      return dir === 'desc' ? -diff : diff;
    });
  }

  if (sortBy === 'progress_asc') {
    return copy.sort((a, b) => {
      const aDone = a.status === 'COMPLETED' ? 1 : 0;
      const bDone = b.status === 'COMPLETED' ? 1 : 0;
      if (aDone !== bDone) return aDone - bDone;
      return (
        (a.progressPercent - b.progressPercent) * sign ||
        new Date(a.dueDate).getTime() - new Date(b.dueDate).getTime()
      );
    });
  }

  // Default: due_asc (incomplete tasks ordered by dueDate, completed at bottom)
  return copy.sort((a, b) => {
    const aDone = a.status === 'COMPLETED' ? 1 : 0;
    const bDone = b.status === 'COMPLETED' ? 1 : 0;
    if (aDone !== bDone) return aDone - bDone;
    return (
      (new Date(a.dueDate).getTime() - new Date(b.dueDate).getTime()) * sign ||
      PRIORITY_RANK[a.priority] - PRIORITY_RANK[b.priority]
    );
  });
}

export interface TaskBoardColumnDef {
  key: string;
  label: string;
  statuses: TaskStatus[];
  dotClass: string;
}

export const TASK_BOARD_COLUMNS: TaskBoardColumnDef[] = [
  {
    key: 'pool',
    label: 'Open Pool',
    statuses: ['AVAILABLE', 'RELEASED'],
    dotClass: 'bg-warning',
  },
  {
    key: 'in_progress',
    label: 'In Progress',
    statuses: ['IN_PROGRESS'],
    dotClass: 'bg-primary',
  },
  {
    key: 'awaiting_client',
    label: 'Awaiting Client',
    statuses: ['AWAITING_CLIENT'],
    dotClass: 'bg-info',
  },
  {
    key: 'review_done',
    label: 'Approval & Done',
    statuses: ['PENDING_APPROVAL', 'COMPLETED'],
    dotClass: 'bg-success',
  },
];
