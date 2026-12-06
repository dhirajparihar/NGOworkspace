import { TaskPriority, TaskStatus } from '@/models/constants';

export type TaskSortOption = 'due_asc' | 'priority_desc' | 'updated_desc' | 'progress_asc';
export type TaskViewMode = 'list' | 'board';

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
    value === 'progress_asc'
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
  },
>(tasks: T[], sortBy: TaskSortOption): T[] {
  const copy = [...tasks];
  if (sortBy === 'priority_desc') {
    return copy.sort(
      (a, b) =>
        PRIORITY_RANK[a.priority] - PRIORITY_RANK[b.priority] ||
        new Date(a.dueDate).getTime() - new Date(b.dueDate).getTime()
    );
  }
  if (sortBy === 'updated_desc') {
    return copy.sort(
      (a, b) => new Date(b.lastUpdatedAt).getTime() - new Date(a.lastUpdatedAt).getTime()
    );
  }
  if (sortBy === 'progress_asc') {
    return copy.sort((a, b) => {
      const aDone = a.status === 'COMPLETED' ? 1 : 0;
      const bDone = b.status === 'COMPLETED' ? 1 : 0;
      if (aDone !== bDone) return aDone - bDone;
      return (
        a.progressPercent - b.progressPercent ||
        new Date(a.dueDate).getTime() - new Date(b.dueDate).getTime()
      );
    });
  }
  // Default: due_asc (incomplete tasks ordered by earliest dueDate, completed at bottom)
  return copy.sort((a, b) => {
    const aDone = a.status === 'COMPLETED' ? 1 : 0;
    const bDone = b.status === 'COMPLETED' ? 1 : 0;
    if (aDone !== bDone) return aDone - bDone;
    return (
      new Date(a.dueDate).getTime() - new Date(b.dueDate).getTime() ||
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
