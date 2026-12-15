'use client';

import React, { useMemo, useState } from 'react';
import {
  CalendarClock,
  CheckCircle2,
  Circle,
  ListTodo,
  MessageSquarePlus,
  PhoneCall,
  Plus,
  Trash2,
} from 'lucide-react';
import { Button } from '@/components/ui/Button';
import { Input, Select } from '@/components/ui/FormControls';
import { useToast } from '@/components/ui/Toast';
import {
  FOLLOWUP_CHANNEL_LABELS,
  FOLLOWUP_CHANNELS,
  FOLLOWUP_OUTCOME_LABELS,
  FOLLOWUP_OUTCOMES,
  FollowUpChannel,
  FollowUpOutcome,
  LEAD_STAGE_LABELS,
  LEAD_STAGES,
  LeadStage,
} from '@/models/constants';
import {
  getFollowUpState,
  getTodayIstDayString,
} from '@/lib/clients/client-directory-helpers';
import {
  LeadFollowUpLogDTO,
  LeadTodoDTO,
} from '@/lib/services/lead-followup-service';
import { cn, formatRelativeTime, formatUtcDate } from '@/lib/utils';
import {
  addDaysToIstDay,
  FOLLOWUP_QUICK_PRESETS,
  OUTCOME_BADGE_CLASSES,
  QuickCallPreset,
} from './follow-ups/FollowUpBadges';

export function LeadFollowUpWorkspace({
  clientId,
  initialTodos,
  initialLogs,
  employees,
  currentLeadStage,
  onClientMetaSynced,
}: {
  clientId: string;
  initialTodos: LeadTodoDTO[];
  initialLogs: LeadFollowUpLogDTO[];
  employees: Array<{ id: string; name: string }>;
  currentLeadStage?: LeadStage;
  onClientMetaSynced?: (patch: {
    leadFollowUpDate?: string | null;
    leadStage?: LeadStage;
  }) => void;
}) {
  const { showToast } = useToast();
  const todayIst = useMemo(() => getTodayIstDayString(), []);

  const [todos, setTodos] = useState<LeadTodoDTO[]>(initialTodos);
  const [todoFilter, setTodoFilter] = useState<'open' | 'done' | 'all'>('open');
  const [todoTitle, setTodoTitle] = useState('');
  const [todoDueDate, setTodoDueDate] = useState('');
  const [todoAssignee, setTodoAssignee] = useState('');
  const [addingTodo, setAddingTodo] = useState(false);
  const [busyTodoId, setBusyTodoId] = useState<string | null>(null);
  const [confirmDeleteTodoId, setConfirmDeleteTodoId] = useState<string | null>(null);

  const [logs, setLogs] = useState<LeadFollowUpLogDTO[]>(initialLogs);
  const [logChannel, setLogChannel] = useState<FollowUpChannel>('CALL');
  const [logOutcome, setLogOutcome] = useState<FollowUpOutcome>('CONNECTED');
  const [logStage, setLogStage] = useState<LeadStage | ''>(currentLeadStage || '');
  const [logNextDate, setLogNextDate] = useState('');
  const [logNote, setLogNote] = useState('');
  const [savingLog, setSavingLog] = useState(false);
  const [confirmDeleteLogId, setConfirmDeleteLogId] = useState<string | null>(null);
  const [deletingLogId, setDeletingLogId] = useState<string | null>(null);

  const openTodoCount = useMemo(() => todos.filter((t) => !t.isDone).length, [todos]);
  const filteredTodos = useMemo(() => {
    if (todoFilter === 'open') return todos.filter((t) => !t.isDone);
    if (todoFilter === 'done') return todos.filter((t) => t.isDone);
    return todos;
  }, [todos, todoFilter]);

  async function handleAddTodo(e: React.FormEvent) {
    e.preventDefault();
    const title = todoTitle.trim();
    if (title.length < 2) {
      showToast('Enter a to-do title (min 2 characters).', 'error');
      return;
    }
    setAddingTodo(true);
    try {
      const res = await fetch(`/api/clients/${clientId}/todos`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          title,
          dueDate: todoDueDate || null,
          assignedToId: todoAssignee || null,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        showToast(data.error?.message || 'Unable to add to-do.', 'error');
        return;
      }
      setTodos((prev) => [data.todo, ...prev]);
      setTodoTitle('');
      setTodoDueDate('');
      setTodoAssignee('');
      showToast(`Added ${data.todo.code}`);
    } catch {
      showToast('Network error adding to-do.', 'error');
    } finally {
      setAddingTodo(false);
    }
  }

  async function handleToggleTodo(todo: LeadTodoDTO) {
    setBusyTodoId(todo.id);
    try {
      const res = await fetch(`/api/clients/${clientId}/todos/${todo.id}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ isDone: !todo.isDone }),
      });
      const data = await res.json();
      if (!res.ok) {
        showToast(data.error?.message || 'Unable to update to-do.', 'error');
        return;
      }
      setTodos((prev) => prev.map((t) => (t.id === todo.id ? data.todo : t)));
      showToast(data.todo.isDone ? `Completed ${todo.code}` : `Reopened ${todo.code}`);
    } catch {
      showToast('Network error updating to-do.', 'error');
    } finally {
      setBusyTodoId(null);
    }
  }

  async function handleDeleteTodo(todo: LeadTodoDTO) {
    setBusyTodoId(todo.id);
    try {
      const res = await fetch(`/api/clients/${clientId}/todos/${todo.id}`, {
        method: 'DELETE',
      });
      if (!res.ok) {
        const data = await res.json().catch(() => ({}));
        showToast(data.error?.message || 'Unable to delete to-do.', 'error');
        return;
      }
      setTodos((prev) => prev.filter((t) => t.id !== todo.id));
      setConfirmDeleteTodoId(null);
      showToast(`Deleted ${todo.code}`);
    } catch {
      showToast('Network error deleting to-do.', 'error');
    } finally {
      setBusyTodoId(null);
    }
  }

  async function submitLogPayload(payload: {
    channel: FollowUpChannel;
    outcome: FollowUpOutcome;
    note: string;
    nextFollowUpDate?: string;
    leadStage?: LeadStage;
  }) {
    setSavingLog(true);
    try {
      const body: Record<string, unknown> = {
        channel: payload.channel,
        outcome: payload.outcome,
        note: payload.note.trim(),
      };
      if (payload.nextFollowUpDate) {
        body.nextFollowUpDate = payload.nextFollowUpDate;
      }
      if (payload.leadStage) {
        body.leadStage = payload.leadStage;
      }
      const res = await fetch(`/api/clients/${clientId}/follow-ups`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body),
      });
      const data = await res.json();
      if (!res.ok) {
        showToast(data.error?.message || 'Unable to log follow-up.', 'error');
        return;
      }
      setLogs((prev) => [data.log, ...prev]);
      setLogNote('');
      setLogNextDate('');
      setLogStage(data.leadStage);
      onClientMetaSynced?.({
        ...(payload.nextFollowUpDate ? { leadFollowUpDate: data.leadFollowUpDate } : {}),
        leadStage: data.leadStage,
      });
      showToast('Follow-up logged.');
    } catch {
      showToast('Network error logging follow-up.', 'error');
    } finally {
      setSavingLog(false);
    }
  }

  async function handleAddLog(e: React.FormEvent) {
    e.preventDefault();
    await submitLogPayload({
      channel: logChannel,
      outcome: logOutcome,
      note: logNote,
      ...(logNextDate ? { nextFollowUpDate: logNextDate } : {}),
      ...(logStage ? { leadStage: logStage } : {}),
    });
  }

  async function handleQuickPreset(preset: QuickCallPreset) {
    const nextDate =
      preset.daysOffset !== null ? addDaysToIstDay(todayIst, preset.daysOffset) : undefined;
    await submitLogPayload({
      channel: 'CALL',
      outcome: preset.outcome,
      note: preset.note,
      ...(nextDate ? { nextFollowUpDate: nextDate } : {}),
      leadStage: preset.leadStage,
    });
  }

  async function handleDeleteLog(logId: string) {
    setDeletingLogId(logId);
    try {
      const res = await fetch(`/api/clients/${clientId}/follow-ups/${logId}`, {
        method: 'DELETE',
      });
      if (!res.ok) {
        const data = await res.json().catch(() => ({}));
        showToast(data.error?.message || 'Unable to delete follow-up log.', 'error');
        return;
      }
      setLogs((prev) => prev.filter((l) => l.id !== logId));
      setConfirmDeleteLogId(null);
      showToast('Follow-up log deleted.');
    } catch {
      showToast('Network error deleting follow-up log.', 'error');
    } finally {
      setDeletingLogId(null);
    }
  }

  return (
    <section className="grid grid-cols-1 lg:grid-cols-2 gap-gutter-lg">
      {/* Left: Per-Lead To-Dos (TODO-###) */}
      <div className="border border-outline-variant rounded-md bg-surface overflow-hidden flex flex-col">
        <div className="px-gutter-lg py-gutter-md border-b border-outline-variant bg-surface-container-low flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <ListTodo className="w-4 h-4 text-primary" aria-hidden="true" />
            <h2 className="font-headline text-headline-sm text-on-surface">Lead To-Dos</h2>
            <span className="px-1.5 py-0.5 rounded-full bg-primary-container text-on-primary-container font-label text-label-sm tabular-nums">
              {openTodoCount} open
            </span>
          </div>

          <div className="inline-flex rounded border border-outline-variant bg-surface p-0.5">
            {(['open', 'done', 'all'] as const).map((tab) => (
              <button
                key={tab}
                type="button"
                onClick={() => setTodoFilter(tab)}
                className={cn(
                  'px-2 py-0.5 rounded font-label text-label-sm capitalize transition-colors',
                  todoFilter === tab
                    ? 'bg-primary text-on-primary'
                    : 'text-on-surface-variant hover:text-on-surface'
                )}
              >
                {tab}
              </button>
            ))}
          </div>
        </div>

        <form
          onSubmit={handleAddTodo}
          className="p-gutter-md border-b border-outline-variant bg-surface-container-low/40 space-y-2"
        >
          <div className="flex gap-2">
            <Input
              type="text"
              value={todoTitle}
              onChange={(e) => setTodoTitle(e.target.value)}
              placeholder="Add lead action item (e.g. Send 12A brochure on WhatsApp)..."
              className="flex-1"
            />
            <Button type="submit" size="sm" loading={addingTodo} className="shrink-0">
              <Plus className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Add</span>
            </Button>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
            <div className="flex items-center gap-1.5">
              <span className="font-label text-label-sm text-on-surface-variant shrink-0">
                Due:
              </span>
              <Input
                type="date"
                aria-label="To-do due date"
                value={todoDueDate}
                onChange={(e) => setTodoDueDate(e.target.value)}
                className="py-1 text-body-sm"
              />
            </div>
            <div className="flex items-center gap-1.5">
              <span className="font-label text-label-sm text-on-surface-variant shrink-0">
                Assign:
              </span>
              <Select
                aria-label="Assign to-do"
                value={todoAssignee}
                onChange={(e) => setTodoAssignee(e.target.value)}
                className="py-1 text-body-sm"
              >
                <option value="">Unassigned</option>
                {employees.map((emp) => (
                  <option key={emp.id} value={emp.id}>
                    {emp.name}
                  </option>
                ))}
              </Select>
            </div>
          </div>
        </form>

        <div className="p-gutter-md flex-1">
          {filteredTodos.length === 0 ? (
            <p className="py-6 text-center font-body text-body-sm text-on-surface-variant">
              {todoFilter === 'open'
                ? 'No open to-dos for this lead.'
                : 'No matching to-dos yet.'}
            </p>
          ) : (
            <ul className="divide-y divide-outline-variant">
              {filteredTodos.map((td) => {
                const dueState = td.isDone
                  ? 'none'
                  : getFollowUpState(td.dueDate, todayIst);
                const isBusy = busyTodoId === td.id;
                const confirmingDelete = confirmDeleteTodoId === td.id;

                return (
                  <li key={td.id} className="py-2.5 first:pt-0 last:pb-0 flex items-start justify-between gap-2">
                    <div className="flex items-start gap-2.5 min-w-0">
                      <button
                        type="button"
                        disabled={isBusy}
                        onClick={() => handleToggleTodo(td)}
                        aria-label={td.isDone ? `Mark ${td.code} open` : `Complete ${td.code}`}
                        className="mt-0.5 text-primary hover:opacity-80 disabled:opacity-50 shrink-0"
                      >
                        {td.isDone ? (
                          <CheckCircle2 className="w-4 h-4 text-success" />
                        ) : (
                          <Circle className="w-4 h-4 text-outline" />
                        )}
                      </button>

                      <div className="min-w-0 space-y-1">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <span className="px-1.5 py-0.2 rounded bg-surface-container border border-outline-variant font-mono text-[11px] text-on-surface-variant shrink-0">
                            {td.code}
                          </span>
                          <span
                            className={cn(
                              'font-body text-body-md break-words',
                              td.isDone ? 'line-through text-outline' : 'text-on-surface'
                            )}
                          >
                            {td.title}
                          </span>
                        </div>
                        <div className="flex flex-wrap items-center gap-2 font-body text-body-sm text-outline">
                          {td.dueDate && (
                            <span
                              className={cn(
                                'px-1.5 py-0.2 rounded font-label text-[11px] tabular-nums',
                                dueState === 'overdue'
                                  ? 'bg-error-container text-on-error-container'
                                  : dueState === 'today'
                                    ? 'bg-warning-container text-on-warning-container'
                                    : 'bg-surface-container text-on-surface-variant'
                              )}
                            >
                              {dueState === 'overdue'
                                ? `Overdue · ${formatUtcDate(td.dueDate)}`
                                : dueState === 'today'
                                  ? 'Due Today'
                                  : `Due ${formatUtcDate(td.dueDate)}`}
                            </span>
                          )}
                          {td.assignedToName && <span>Assigned: {td.assignedToName}</span>}
                          {td.isDone && td.completedByName && (
                            <span>Done by {td.completedByName}</span>
                          )}
                        </div>
                      </div>
                    </div>

                    <div className="flex items-center gap-1 shrink-0">
                      {confirmingDelete ? (
                        <>
                          <button
                            type="button"
                            disabled={isBusy}
                            onClick={() => handleDeleteTodo(td)}
                            className="px-1.5 py-0.5 rounded bg-error text-on-error font-label text-[11px] hover:opacity-90"
                          >
                            Delete
                          </button>
                          <button
                            type="button"
                            disabled={isBusy}
                            onClick={() => setConfirmDeleteTodoId(null)}
                            className="px-1.5 py-0.5 rounded border border-outline-variant font-label text-[11px] text-on-surface-variant hover:bg-surface-container"
                          >
                            Cancel
                          </button>
                        </>
                      ) : (
                        <button
                          type="button"
                          disabled={isBusy}
                          onClick={() => setConfirmDeleteTodoId(td.id)}
                          aria-label={`Delete ${td.code}`}
                          title={`Delete ${td.code}`}
                          className="p-1 rounded text-outline hover:text-error hover:bg-error-container/30 transition-colors"
                        >
                          <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                        </button>
                      )}
                    </div>
                  </li>
                );
              })}
            </ul>
          )}
        </div>
      </div>

      {/* Right: Call & Follow-Up Log */}
      <div className="border border-outline-variant rounded-md bg-surface overflow-hidden flex flex-col">
        <div className="px-gutter-lg py-gutter-md border-b border-outline-variant bg-surface-container-low flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <PhoneCall className="w-4 h-4 text-primary" aria-hidden="true" />
            <h2 className="font-headline text-headline-sm text-on-surface">
              Follow-Up &amp; Call Log
            </h2>
            <span className="px-1.5 py-0.5 rounded-full bg-surface-container text-on-surface-variant font-label text-label-sm tabular-nums">
              {logs.length}
            </span>
          </div>
        </div>

        <form
          onSubmit={handleAddLog}
          className="p-gutter-md border-b border-outline-variant bg-surface-container-low/40 space-y-2"
        >
          <div className="flex flex-wrap items-center gap-1.5">
            <span className="font-label text-label-sm text-on-surface-variant">Quick Log:</span>
            {FOLLOWUP_QUICK_PRESETS.map((preset) => (
              <button
                key={preset.id}
                type="button"
                disabled={savingLog}
                onClick={() => void handleQuickPreset(preset)}
                className="px-2 py-0.5 rounded border border-primary/35 bg-surface hover:bg-primary-container/30 font-label text-label-sm text-primary transition-colors disabled:opacity-50"
              >
                {preset.label}
              </button>
            ))}
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
            <Select
              aria-label="Channel"
              value={logChannel}
              onChange={(e) => setLogChannel(e.target.value as FollowUpChannel)}
              className="py-1.5 text-body-sm"
            >
              {FOLLOWUP_CHANNELS.map((ch) => (
                <option key={ch} value={ch}>
                  {FOLLOWUP_CHANNEL_LABELS[ch]}
                </option>
              ))}
            </Select>

            <Select
              aria-label="Call outcome"
              value={logOutcome}
              onChange={(e) => {
                const next = e.target.value as FollowUpOutcome;
                setLogOutcome(next);
                if (next === 'NOT_INTERESTED') setLogStage('COLD');
                else if (next === 'QUOTED') setLogStage('QUOTED');
                else if (next === 'CALL_BACK') setLogStage('FOLLOW_UP');
              }}
              className="py-1.5 text-body-sm sm:col-span-2"
            >
              {FOLLOWUP_OUTCOMES.map((out) => (
                <option key={out} value={out}>
                  {FOLLOWUP_OUTCOME_LABELS[out]}
                </option>
              ))}
            </Select>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
            <div className="flex items-center gap-1.5">
              <span className="font-label text-label-sm text-on-surface-variant shrink-0">
                Stage:
              </span>
              <Select
                aria-label="Lead stage"
                value={logStage}
                onChange={(e) => setLogStage(e.target.value as LeadStage | '')}
                className="py-1 text-body-sm"
              >
                <option value="">Auto / Keep current</option>
                {LEAD_STAGES.map((st) => (
                  <option key={st} value={st}>
                    {LEAD_STAGE_LABELS[st]}
                  </option>
                ))}
              </Select>
            </div>
            <div className="flex items-center gap-1.5">
              <span className="font-label text-label-sm text-on-surface-variant shrink-0">
                Next Date:
              </span>
              <Input
                type="date"
                aria-label="Next follow-up date"
                value={logNextDate}
                onChange={(e) => setLogNextDate(e.target.value)}
                className="py-1 text-body-sm"
              />
            </div>
          </div>

          <div className="flex gap-2">
            <Input
              type="text"
              value={logNote}
              onChange={(e) => setLogNote(e.target.value)}
              placeholder="Call summary / remark (optional)..."
              className="flex-1"
            />
            <Button type="submit" size="sm" loading={savingLog} className="shrink-0">
              <MessageSquarePlus className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Log</span>
            </Button>
          </div>
        </form>

        <div className="p-gutter-md flex-1 max-h-[360px] overflow-y-auto">
          {logs.length === 0 ? (
            <p className="py-6 text-center font-body text-body-sm text-on-surface-variant">
              No calls or follow-ups logged yet.
            </p>
          ) : (
            <ol className="divide-y divide-outline-variant">
              {logs.map((log) => {
                const confirming = confirmDeleteLogId === log.id;
                const isDeleting = deletingLogId === log.id;
                return (
                  <li key={log.id} className="py-2.5 first:pt-0 last:pb-0 flex items-start justify-between gap-2">
                    <div className="min-w-0 space-y-1">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span className="px-1.5 py-0.2 rounded bg-surface-container font-label text-[11px] text-on-surface">
                          {FOLLOWUP_CHANNEL_LABELS[log.channel]}
                        </span>
                        <span
                          className={cn(
                            'px-1.5 py-0.2 rounded border font-label text-[11px]',
                            OUTCOME_BADGE_CLASSES[log.outcome]
                          )}
                        >
                          {FOLLOWUP_OUTCOME_LABELS[log.outcome]}
                        </span>
                        <span className="font-label text-label-sm text-on-surface-variant">
                          {log.loggedByName}
                        </span>
                        <span className="font-body text-body-sm text-outline tabular-nums">
                          · {formatRelativeTime(log.createdAt)}
                        </span>
                      </div>
                      {log.note && (
                        <p className="font-body text-body-sm text-on-surface-variant whitespace-pre-wrap">
                          {log.note}
                        </p>
                      )}
                      {log.nextFollowUpDate && (
                        <p className="inline-flex items-center gap-1 font-body text-body-sm text-primary tabular-nums">
                          <CalendarClock className="w-3 h-3" aria-hidden="true" />
                          <span>Next follow-up: {formatUtcDate(log.nextFollowUpDate)}</span>
                        </p>
                      )}
                    </div>

                    <div className="flex items-center gap-1 shrink-0">
                      {confirming ? (
                        <>
                          <button
                            type="button"
                            disabled={isDeleting}
                            onClick={() => handleDeleteLog(log.id)}
                            className="px-1.5 py-0.5 rounded bg-error text-on-error font-label text-[11px] hover:opacity-90"
                          >
                            Delete
                          </button>
                          <button
                            type="button"
                            disabled={isDeleting}
                            onClick={() => setConfirmDeleteLogId(null)}
                            className="px-1.5 py-0.5 rounded border border-outline-variant font-label text-[11px] text-on-surface-variant hover:bg-surface-container"
                          >
                            Cancel
                          </button>
                        </>
                      ) : (
                        <button
                          type="button"
                          disabled={isDeleting}
                          onClick={() => setConfirmDeleteLogId(log.id)}
                          aria-label="Delete follow-up log"
                          title="Delete follow-up log"
                          className="p-1 rounded text-outline hover:text-error hover:bg-error-container/30 transition-colors"
                        >
                          <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                        </button>
                      )}
                    </div>
                  </li>
                );
              })}
            </ol>
          )}
        </div>
      </div>
    </section>
  );
}
