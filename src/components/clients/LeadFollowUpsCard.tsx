'use client';

import React, { useMemo, useState } from 'react';
import { AppLink as Link } from '@/components/ui/AppLink';
import {
  CalendarClock,
  CheckCircle2,
  Circle,
  ListTodo,
  PhoneCall,
  Plus,
  Trash2,
} from 'lucide-react';
import { useToast } from '@/components/ui/Toast';
import { WhatsAppIcon } from '@/components/ui/WhatsAppIcon';
import { useWhatsAppSender } from '@/components/ui/WhatsAppPicker';
import {
  ClientContactPerson,
  getWhatsAppRecipients,
} from '@/lib/clients/contact-helpers';
import {
  getFollowUpState,
  getTodayIstDayString,
} from '@/lib/clients/client-directory-helpers';
import type { DashboardLeadTodoDTO } from '@/lib/services/lead-followup-service';
import { cn, formatUtcDate } from '@/lib/utils';
import {
  FOLLOWUP_OUTCOME_LABELS,
  FOLLOWUP_OUTCOMES,
  FollowUpOutcome,
  LEAD_STAGE_LABELS,
  LeadStage,
} from '@/models/constants';

export interface LeadFollowUpCardItem {
  id: string;
  name: string;
  contactPerson: string;
  phone: string;
  contacts?: ClientContactPerson[];
  city: string;
  leadFollowUpDate: string | null;
  leadStage?: LeadStage;
  leadOwnerId?: string | null;
  leadOwnerName?: string | null;
}

export function LeadFollowUpsCard({
  initialLeads,
  initialTodos = [],
  currentUserId,
  basePath,
}: {
  initialLeads: LeadFollowUpCardItem[];
  initialTodos?: DashboardLeadTodoDTO[];
  currentUserId?: string;
  basePath: '/admin/clients' | '/workspace/clients';
}) {
  const { showToast } = useToast();
  const { openWhatsAppWithPicker } = useWhatsAppSender();
  const [leads, setLeads] = useState<LeadFollowUpCardItem[]>(initialLeads);
  const [todos, setTodos] = useState<DashboardLeadTodoDTO[]>(initialTodos);
  const [activeTab, setActiveTab] = useState<'followups' | 'todos'>('followups');
  const [scopeMine, setScopeMine] = useState(false);

  const [editingId, setEditingId] = useState<string | null>(null);
  const [savingId, setSavingId] = useState<string | null>(null);

  const [loggingLeadId, setLoggingLeadId] = useState<string | null>(null);
  const [logOutcome, setLogOutcome] = useState<FollowUpOutcome>('CONNECTED');
  const [logNote, setLogNote] = useState('');
  const [logNextDate, setLogNextDate] = useState('');

  const [busyTodoId, setBusyTodoId] = useState<string | null>(null);

  const todayIst = useMemo(() => getTodayIstDayString(), []);

  const visibleLeads = useMemo(() => {
    if (!scopeMine || !currentUserId) return leads;
    return leads.filter((l) => l.leadOwnerId === currentUserId);
  }, [leads, scopeMine, currentUserId]);

  const visibleTodos = useMemo(() => {
    if (!scopeMine || !currentUserId) return todos;
    return todos.filter((t) => t.assignedToId === currentUserId);
  }, [todos, scopeMine, currentUserId]);

  async function updateFollowUpDate(lead: LeadFollowUpCardItem, nextDate: string | null) {
    setSavingId(lead.id);
    try {
      const res = await fetch(`/api/clients/${lead.id}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ leadFollowUpDate: nextDate || null }),
      });
      if (!res.ok) {
        showToast('Failed to update follow-up date.', 'error');
        return;
      }
      const nextIso = nextDate ? `${nextDate}T00:00:00.000Z` : null;
      setLeads((prev) =>
        nextIso
          ? prev
              .map((item) => (item.id === lead.id ? { ...item, leadFollowUpDate: nextIso } : item))
              .sort((a, b) => {
                const ta = a.leadFollowUpDate ? new Date(a.leadFollowUpDate).getTime() : 0;
                const tb = b.leadFollowUpDate ? new Date(b.leadFollowUpDate).getTime() : 0;
                return ta - tb;
              })
          : prev.filter((item) => item.id !== lead.id)
      );
      setEditingId(null);
      showToast(nextDate ? `Follow-up updated to ${formatUtcDate(nextIso)}.` : 'Follow-up cleared.');
    } catch {
      showToast('Network error updating follow-up.', 'error');
    } finally {
      setSavingId(null);
    }
  }

  async function handleQuickLogSubmit(lead: LeadFollowUpCardItem) {
    setSavingId(lead.id);
    try {
      const payload: Record<string, unknown> = {
        channel: 'CALL',
        outcome: logOutcome,
        note: logNote.trim(),
      };
      if (logNextDate) payload.nextFollowUpDate = logNextDate;

      const res = await fetch(`/api/clients/${lead.id}/follow-ups`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });
      const data = await res.json();
      if (!res.ok) {
        showToast(data.error?.message || 'Unable to log call.', 'error');
        return;
      }

      setLeads((prev) =>
        prev
          .map((item) =>
            item.id === lead.id
              ? {
                  ...item,
                  leadStage: data.leadStage || item.leadStage,
                  leadFollowUpDate:
                    logNextDate && data.leadFollowUpDate
                      ? data.leadFollowUpDate
                      : item.leadFollowUpDate,
                }
              : item
          )
          .filter((item) => item.leadStage !== 'COLD')
      );
      setLoggingLeadId(null);
      setLogNote('');
      setLogNextDate('');
      showToast('Call logged.');
    } catch {
      showToast('Network error logging call.', 'error');
    } finally {
      setSavingId(null);
    }
  }

  async function handleCompleteTodo(todo: DashboardLeadTodoDTO) {
    setBusyTodoId(todo.id);
    try {
      const res = await fetch(`/api/clients/${todo.clientId}/todos/${todo.id}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ isDone: true }),
      });
      if (!res.ok) {
        showToast('Failed to complete to-do.', 'error');
        return;
      }
      setTodos((prev) => prev.filter((t) => t.id !== todo.id));
      showToast(`Completed ${todo.code}`);
    } catch {
      showToast('Network error completing to-do.', 'error');
    } finally {
      setBusyTodoId(null);
    }
  }

  async function handleDeleteTodo(todo: DashboardLeadTodoDTO) {
    setBusyTodoId(todo.id);
    try {
      const res = await fetch(`/api/clients/${todo.clientId}/todos/${todo.id}`, {
        method: 'DELETE',
      });
      if (!res.ok) {
        showToast('Failed to delete to-do.', 'error');
        return;
      }
      setTodos((prev) => prev.filter((t) => t.id !== todo.id));
      showToast(`Deleted ${todo.code}`);
    } catch {
      showToast('Network error deleting to-do.', 'error');
    } finally {
      setBusyTodoId(null);
    }
  }

  return (
    <section className="rounded-lg border border-outline-variant bg-surface p-gutter-lg space-y-gutter-md">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-1.5 min-w-0">
          {activeTab === 'followups' ? (
            <CalendarClock className="w-4 h-4 text-warning shrink-0" aria-hidden="true" />
          ) : (
            <ListTodo className="w-4 h-4 text-primary shrink-0" aria-hidden="true" />
          )}
          <h2 className="font-headline text-headline-sm text-on-surface truncate">
            Lead Follow-Ups
          </h2>
        </div>

        <div className="flex items-center gap-2">
          {currentUserId && (
            <div className="inline-flex rounded border border-outline-variant bg-surface-container-low p-0.5">
              <button
                type="button"
                onClick={() => setScopeMine(false)}
                className={cn(
                  'px-1.5 py-0.5 rounded font-label text-[11px] transition-colors',
                  !scopeMine ? 'bg-surface text-primary shadow-2xs' : 'text-on-surface-variant'
                )}
              >
                All
              </button>
              <button
                type="button"
                onClick={() => setScopeMine(true)}
                className={cn(
                  'px-1.5 py-0.5 rounded font-label text-[11px] transition-colors',
                  scopeMine ? 'bg-surface text-primary shadow-2xs' : 'text-on-surface-variant'
                )}
              >
                Mine
              </button>
            </div>
          )}
          <Link
            href={`${basePath}?clientType=LEAD`}
            className="font-label text-label-md text-primary hover:underline shrink-0"
          >
            View all
          </Link>
        </div>
      </div>

      {/* Sub-tabs: Scheduled Follow-Ups vs Open Lead To-Dos */}
      <div className="grid grid-cols-2 rounded border border-outline-variant bg-surface-container-low p-0.5">
        <button
          type="button"
          onClick={() => setActiveTab('followups')}
          className={cn(
            'py-1 rounded font-label text-label-sm flex items-center justify-center gap-1.5 transition-colors',
            activeTab === 'followups'
              ? 'bg-surface text-on-surface shadow-2xs'
              : 'text-on-surface-variant hover:text-on-surface'
          )}
        >
          <span>Follow-Ups</span>
          <span className="px-1.5 py-0.2 rounded-full bg-warning-container text-on-warning-container text-[10px] tabular-nums">
            {visibleLeads.length}
          </span>
        </button>
        <button
          type="button"
          onClick={() => setActiveTab('todos')}
          className={cn(
            'py-1 rounded font-label text-label-sm flex items-center justify-center gap-1.5 transition-colors',
            activeTab === 'todos'
              ? 'bg-surface text-on-surface shadow-2xs'
              : 'text-on-surface-variant hover:text-on-surface'
          )}
        >
          <span>To-Dos</span>
          <span className="px-1.5 py-0.2 rounded-full bg-primary-container text-on-primary-container text-[10px] tabular-nums">
            {visibleTodos.length}
          </span>
        </button>
      </div>

      {activeTab === 'followups' ? (
        visibleLeads.length === 0 ? (
          <p className="font-body text-body-sm text-on-surface-variant">
            {scopeMine
              ? 'No scheduled lead follow-ups assigned to you.'
              : 'No scheduled lead follow-ups right now.'}
          </p>
        ) : (
          <ul className="divide-y divide-outline-variant">
            {visibleLeads.map((lead) => {
              const displayName = lead.contactPerson || lead.name || lead.phone || 'Lead';
              const state = getFollowUpState(lead.leadFollowUpDate, todayIst);
              const waRecipients = getWhatsAppRecipients(lead);
              const waMessage = `Hello ${displayName}, following up from NGOJankari regarding your inquiry.`;
              const currentInputVal = lead.leadFollowUpDate
                ? lead.leadFollowUpDate.slice(0, 10)
                : todayIst;

              return (
                <li key={lead.id} className="py-2.5 first:pt-0 last:pb-0 space-y-1.5">
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <Link
                          href={`${basePath}/${lead.id}`}
                          className="font-label text-label-md text-on-surface hover:text-primary truncate"
                        >
                          {displayName}
                        </Link>
                        {lead.leadStage && lead.leadStage !== 'NEW' && (
                          <span className="px-1.5 py-0.2 rounded bg-surface-container border border-outline-variant font-label text-[10px] text-on-surface-variant">
                            {LEAD_STAGE_LABELS[lead.leadStage]}
                          </span>
                        )}
                      </div>
                      <p className="font-body text-body-sm text-outline truncate">
                        {[
                          lead.phone,
                          lead.city,
                          lead.contactPerson && lead.name ? lead.name : '',
                          lead.leadOwnerName ? `Caller: ${lead.leadOwnerName}` : '',
                        ]
                          .filter(Boolean)
                          .join(' · ') || 'No contact details'}
                      </p>
                    </div>

                    <div className="flex items-center gap-1 shrink-0">
                      {state === 'overdue' && (
                        <span className="px-1.5 py-0.5 rounded bg-error-container text-on-error-container font-label text-label-sm">
                          Overdue
                        </span>
                      )}
                      {state === 'today' && (
                        <span className="px-1.5 py-0.5 rounded bg-warning-container text-on-warning-container font-label text-label-sm">
                          Today
                        </span>
                      )}
                      <button
                        type="button"
                        onClick={() => setEditingId(editingId === lead.id ? null : lead.id)}
                        title="Change follow-up date"
                        className={cn(
                          'font-body text-body-sm tabular-nums hover:text-primary hover:underline',
                          state === 'overdue'
                            ? 'text-error font-medium'
                            : 'text-on-surface-variant'
                        )}
                      >
                        {formatUtcDate(lead.leadFollowUpDate)}
                      </button>
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center justify-between gap-1.5">
                    <div className="flex flex-wrap items-center gap-1">
                      {waRecipients.length > 0 && (
                        <button
                          type="button"
                          onClick={() =>
                            openWhatsAppWithPicker({
                              clientName: displayName,
                              contacts: lead,
                              message: waMessage,
                              title: `WhatsApp · ${displayName}`,
                            })
                          }
                          className="inline-flex items-center gap-1 px-2 py-0.5 rounded border border-success bg-success-container text-on-success-container hover:bg-success hover:text-on-success font-label text-label-sm transition-colors"
                        >
                          <WhatsAppIcon className="w-3 h-3" />
                          <span>WhatsApp</span>
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => {
                          setLoggingLeadId(loggingLeadId === lead.id ? null : lead.id);
                          setLogOutcome('CONNECTED');
                          setLogNote('');
                          setLogNextDate('');
                        }}
                        className="inline-flex items-center gap-1 px-2 py-0.5 rounded border border-outline-variant bg-surface text-on-surface hover:border-primary font-label text-label-sm transition-colors"
                      >
                        <PhoneCall className="w-3 h-3" aria-hidden="true" />
                        <span>Log Call</span>
                      </button>
                      <Link
                        href={`/tasks/new?clientId=${lead.id}`}
                        className="inline-flex items-center gap-0.5 px-2 py-0.5 rounded border border-primary bg-primary-container text-on-primary-container hover:bg-primary hover:text-on-primary font-label text-label-sm transition-colors"
                      >
                        <Plus className="w-3 h-3" aria-hidden="true" />
                        <span>Task</span>
                      </Link>
                    </div>

                    {editingId === lead.id ? (
                      <div className="flex items-center gap-1">
                        <input
                          type="date"
                          defaultValue={currentInputVal}
                          disabled={savingId === lead.id}
                          onChange={(e) => {
                            if (e.target.value) updateFollowUpDate(lead, e.target.value);
                          }}
                          className="px-1.5 py-0.5 rounded border border-outline-variant bg-surface text-on-surface font-body text-body-sm"
                        />
                        <button
                          type="button"
                          disabled={savingId === lead.id}
                          onClick={() => updateFollowUpDate(lead, null)}
                          className="font-label text-label-sm text-outline hover:text-error px-1"
                        >
                          Clear
                        </button>
                      </div>
                    ) : (
                      <button
                        type="button"
                        onClick={() => setEditingId(lead.id)}
                        className="font-label text-label-sm text-on-surface-variant hover:text-primary"
                      >
                        Reschedule
                      </button>
                    )}
                  </div>

                  {loggingLeadId === lead.id && (
                    <div className="rounded border border-outline-variant bg-surface-container-low p-2 space-y-1.5">
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5">
                        <select
                          aria-label="Call outcome"
                          value={logOutcome}
                          onChange={(e) => setLogOutcome(e.target.value as FollowUpOutcome)}
                          className="px-2 py-1 rounded border border-outline-variant bg-surface font-body text-body-sm text-on-surface"
                        >
                          {FOLLOWUP_OUTCOMES.map((out) => (
                            <option key={out} value={out}>
                              {FOLLOWUP_OUTCOME_LABELS[out]}
                            </option>
                          ))}
                        </select>
                        <input
                          type="date"
                          aria-label="Next follow-up date"
                          value={logNextDate}
                          onChange={(e) => setLogNextDate(e.target.value)}
                          className="px-2 py-1 rounded border border-outline-variant bg-surface font-body text-body-sm text-on-surface tabular-nums"
                        />
                      </div>
                      <div className="flex gap-1.5">
                        <input
                          type="text"
                          value={logNote}
                          onChange={(e) => setLogNote(e.target.value)}
                          placeholder="Call summary..."
                          className="flex-1 px-2 py-1 rounded border border-outline-variant bg-surface font-body text-body-sm text-on-surface"
                        />
                        <button
                          type="button"
                          disabled={savingId === lead.id}
                          onClick={() => handleQuickLogSubmit(lead)}
                          className="px-2.5 py-1 rounded bg-primary text-on-primary font-label text-label-sm hover:opacity-90 disabled:opacity-50"
                        >
                          Save
                        </button>
                      </div>
                    </div>
                  )}
                </li>
              );
            })}
          </ul>
        )
      ) : visibleTodos.length === 0 ? (
        <p className="font-body text-body-sm text-on-surface-variant">
          {scopeMine ? 'No open lead to-dos assigned to you.' : 'No open lead to-dos right now.'}
        </p>
      ) : (
        <ul className="divide-y divide-outline-variant">
          {visibleTodos.map((td) => {
            const dueState = getFollowUpState(td.dueDate, todayIst);
            const isBusy = busyTodoId === td.id;
            return (
              <li key={td.id} className="py-2 first:pt-0 last:pb-0 flex items-start justify-between gap-2">
                <div className="flex items-start gap-2 min-w-0">
                  <button
                    type="button"
                    disabled={isBusy}
                    onClick={() => handleCompleteTodo(td)}
                    aria-label={`Complete ${td.code}`}
                    className="mt-0.5 text-outline hover:text-success disabled:opacity-50 shrink-0"
                  >
                    {isBusy ? (
                      <CheckCircle2 className="w-4 h-4 text-success" />
                    ) : (
                      <Circle className="w-4 h-4" />
                    )}
                  </button>
                  <div className="min-w-0 space-y-0.5">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span className="px-1 py-0.2 rounded bg-surface-container border border-outline-variant font-mono text-[10px] text-on-surface-variant shrink-0">
                        {td.code}
                      </span>
                      <span className="font-body text-body-sm text-on-surface break-words">
                        {td.title}
                      </span>
                    </div>
                    <div className="flex flex-wrap items-center gap-2 font-body text-body-sm text-outline">
                      <Link href={`${basePath}/${td.clientId}`} className="text-primary hover:underline truncate">
                        {td.clientName}
                      </Link>
                      {td.dueDate && (
                        <span
                          className={cn(
                            'tabular-nums',
                            dueState === 'overdue'
                              ? 'text-error font-medium'
                              : dueState === 'today'
                                ? 'text-on-warning-container font-medium'
                                : ''
                          )}
                        >
                          · {dueState === 'overdue' ? 'Overdue' : dueState === 'today' ? 'Today' : formatUtcDate(td.dueDate)}
                        </span>
                      )}
                      {td.assignedToName && <span>· {td.assignedToName}</span>}
                    </div>
                  </div>
                </div>

                <button
                  type="button"
                  disabled={isBusy}
                  onClick={() => handleDeleteTodo(td)}
                  aria-label={`Delete ${td.code}`}
                  title={`Delete ${td.code}`}
                  className="p-1 rounded text-outline hover:text-error hover:bg-error-container/30 shrink-0"
                >
                  <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                </button>
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}
