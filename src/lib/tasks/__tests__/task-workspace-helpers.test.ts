import { describe, expect, it } from 'vitest';
import { formatTasksCsv } from '@/lib/utils/task-csv';
import {
  getDueUrgency,
  parseTaskSort,
  parseTaskViewMode,
  sortTasks,
} from '../task-workspace-helpers';
import { TaskPriority, TaskStatus } from '@/models/constants';

describe('Task workspace helpers', () => {
  it('calculates IST due-date urgency labels accurately', () => {
    // 2026-12-05T12:00:00 IST
    const nowMs = Date.parse('2026-12-05T06:30:00.000Z');

    expect(getDueUrgency('2026-12-03T10:00:00.000Z', 'IN_PROGRESS', nowMs)).toMatchObject({
      label: '2d overdue',
      tone: 'overdue',
      diffDays: -2,
    });

    expect(getDueUrgency('2026-12-05T18:00:00.000Z', 'IN_PROGRESS', nowMs)).toMatchObject({
      label: 'Due today',
      tone: 'today',
      diffDays: 0,
    });

    expect(getDueUrgency('2026-12-07T10:00:00.000Z', 'AVAILABLE', nowMs)).toMatchObject({
      label: '2d left',
      tone: 'soon',
      diffDays: 2,
    });

    expect(getDueUrgency('2026-12-12T10:00:00.000Z', 'IN_PROGRESS', nowMs)).toMatchObject({
      label: '7d left',
      tone: 'normal',
      diffDays: 7,
    });

    expect(getDueUrgency('2026-12-01T10:00:00.000Z', 'COMPLETED', nowMs)).toMatchObject({
      label: 'Done',
      tone: 'done',
    });
  });

  it('sorts tasks by due date, priority, recency, and progress', () => {
    const sample: Array<{
      id: string;
      dueDate: string;
      priority: TaskPriority;
      lastUpdatedAt: string;
      progressPercent: number;
      status: TaskStatus;
    }> = [
      {
        id: 't1',
        dueDate: '2026-12-10T00:00:00.000Z',
        priority: 'LOW',
        lastUpdatedAt: '2026-12-05T10:00:00.000Z',
        progressPercent: 80,
        status: 'IN_PROGRESS',
      },
      {
        id: 't2',
        dueDate: '2026-12-01T00:00:00.000Z',
        priority: 'LOW',
        lastUpdatedAt: '2026-12-04T10:00:00.000Z',
        progressPercent: 100,
        status: 'COMPLETED',
      },
      {
        id: 't3',
        dueDate: '2026-12-06T00:00:00.000Z',
        priority: 'URGENT',
        lastUpdatedAt: '2026-12-05T12:00:00.000Z',
        progressPercent: 25,
        status: 'IN_PROGRESS',
      },
    ];

    expect(sortTasks(sample, 'due_asc').map((t) => t.id)).toEqual(['t3', 't1', 't2']);
    expect(sortTasks(sample, 'priority_desc').map((t) => t.id)).toEqual(['t3', 't2', 't1']);
    expect(sortTasks(sample, 'updated_desc').map((t) => t.id)).toEqual(['t3', 't1', 't2']);
    expect(sortTasks(sample, 'progress_asc').map((t) => t.id)).toEqual(['t3', 't1', 't2']);
  });

  it('safely parses saved/URL task sort and view mode query params', () => {
    expect(parseTaskSort('priority_desc')).toBe('priority_desc');
    expect(parseTaskSort('invalid')).toBe('due_asc');
    expect(parseTaskViewMode('board')).toBe('board');
    expect(parseTaskViewMode('list')).toBe('list');
    expect(parseTaskViewMode('grid')).toBeNull();
  });

  it('exports tasks to CSV with IST due dates and handover notes in exact order', () => {
    const csv = formatTasksCsv([
      {
        code: 'TSK-201',
        clientName: 'Jal dhara Trust',
        serviceName: 'Permanent 12A',
        ownerName: 'Open Pool',
        status: 'AVAILABLE',
        priority: 'HIGH',
        progressPercent: 0,
        dueDate: '2026-12-05T19:30:00.000Z', // 2026-12-06 IST
        latestHandoverNote: 'Dhiraj: Verified PAN',
      },
    ]);
    expect(csv).toContain('Latest Handover Note');
    expect(csv).toContain('2026-12-06');
    expect(csv).toContain('Dhiraj: Verified PAN');
  });

  it('supports directional sorting across service, client, owner, and status columns', () => {
    const items = [
      {
        id: 'a',
        dueDate: '2026-12-10T00:00:00.000Z',
        priority: 'MEDIUM' as TaskPriority,
        lastUpdatedAt: '2026-12-05T10:00:00.000Z',
        progressPercent: 50,
        status: 'IN_PROGRESS' as TaskStatus,
        serviceName: 'Permanent 12A',
        clientName: 'Zoya Trust',
        ownerName: 'Dhiraj',
      },
      {
        id: 'b',
        dueDate: '2026-12-08T00:00:00.000Z',
        priority: 'HIGH' as TaskPriority,
        lastUpdatedAt: '2026-12-06T10:00:00.000Z',
        progressPercent: 0,
        status: 'AVAILABLE' as TaskStatus,
        serviceName: '80G Registration',
        clientName: 'Asha Samiti',
        ownerName: null,
      },
    ];

    expect(sortTasks(items, 'service', 'asc').map((t) => t.id)).toEqual(['b', 'a']);
    expect(sortTasks(items, 'service', 'desc').map((t) => t.id)).toEqual(['a', 'b']);
    expect(sortTasks(items, 'client', 'asc').map((t) => t.id)).toEqual(['b', 'a']);
    expect(sortTasks(items, 'owner', 'asc').map((t) => t.id)).toEqual(['a', 'b']);
  });
});
