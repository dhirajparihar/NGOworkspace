'use client';

import React, { useMemo, useState } from 'react';
import { AppLink as Link } from '@/components/ui/AppLink';
import * as DropdownMenu from '@radix-ui/react-dropdown-menu';
import {
  ListTodo,
  MoreHorizontal,
  Phone,
  PhoneCall,
  Plus,
} from 'lucide-react';
import { Button } from '@/components/ui/Button';
import { WhatsAppIcon } from '@/components/ui/WhatsAppIcon';
import { useWhatsAppSender } from '@/components/ui/WhatsAppPicker';
import {
  FollowUpState,
  getFollowUpState,
} from '@/lib/clients/client-directory-helpers';
import { getWhatsAppRecipients } from '@/lib/clients/contact-helpers';
import type { GlobalFollowUpLeadDTO } from '@/lib/services/lead-followup-service';
import { cn, formatRelativeTime, formatUtcDate } from '@/lib/utils';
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
  addDaysToIstDay,
  FOLLOWUP_QUICK_PRESETS,
  QuickCallPreset,
  STAGE_BADGE_CLASSES,
} from './FollowUpBadges';

const SECTION_META: Record<
  FollowUpState,
  { label: string; badgeClass: string }
> = {
  overdue: {
    label: 'Overdue Follow-Ups',
    badgeClass: 'bg-error-container text-on-error-container',
  },
  today: {
    label: 'Due Today',
    badgeClass: 'bg-warning-container text-on-warning-container',
  },
  upcoming: {
    label: 'Upcoming Scheduled',
    badgeClass: 'bg-primary-container text-on-primary-container',
  },
  none: {
    label: 'Active Queue (No Date Set)',
    badgeClass: 'bg-surface-container text-on-surface-variant',
  },
};

export function FollowUpQueueTab({
  leads,
  todayIst,
  baseClientsPath,
  currentUserId,
  employees,
  busyLeadId,
  addingTodo,
  onPatchLead,
  onSubmitCallLog,
  onAddTodo,
}: {
  leads: GlobalFollowUpLeadDTO[];
  todayIst: string;
  baseClientsPath: '/admin/clients' | '/workspace/clients';
  currentUserId: string;
  employees: Array<{ id: string; name: string }>;
  busyLeadId: string | null;
  addingTodo: boolean;
  onPatchLead: (
    leadId: string,
    patch: Record<string, unknown>,
    msg: string
  ) => Promise<void>;
  onSubmitCallLog: (
    lead: GlobalFollowUpLeadDTO,
    input: {
      channel: FollowUpChannel;
      outcome: FollowUpOutcome;
      leadStage?: LeadStage;
      nextFollowUpDate?: string | null;
      note: string;
    }
  ) => Promise<boolean>;
  onAddTodo: (params: {
    clientId: string;
    clientLabel: string;
    clientType: 'CLIENT' | 'LEAD';
    title: string;
    dueDate: string;
    assignedToId: string;
    onDone: () => void;
  }) => Promise<void>;
}) {
  const { openWhatsAppWithPicker } = useWhatsAppSender();

  // Calm click-to-edit state (only 1 cell open at a time)
  const [editingCell, setEditingCell] = useState<{
    leadId: string;
    field: 'stage' | 'caller' | 'date';
  } | null>(null);

  const [loggingLeadId, setLoggingLeadId] = useState<string | null>(null);
  const [logChannel, setLogChannel] = useState<FollowUpChannel>('CALL');
  const [logOutcome, setLogOutcome] = useState<FollowUpOutcome>('CONNECTED');
  const [logStage, setLogStage] = useState<LeadStage>('CONTACTED');
  const [logNextDate, setLogNextDate] = useState('');
  const [logNote, setLogNote] = useState('');

  const [inlineTodoLeadId, setInlineTodoLeadId] = useState<string | null>(null);
  const [inlineTodoTitle, setInlineTodoTitle] = useState('');
  const [inlineTodoDueDate, setInlineTodoDueDate] = useState('');

  const groupedSections = useMemo(() => {
    const order: FollowUpState[] = ['overdue', 'today', 'upcoming', 'none'];
    const buckets: Record<FollowUpState, GlobalFollowUpLeadDTO[]> = {
      overdue: [],
      today: [],
      upcoming: [],
      none: [],
    };
    for (const l of leads) {
      buckets[getFollowUpState(l.leadFollowUpDate, todayIst)].push(l);
    }
    return order
      .filter((k) => buckets[k].length > 0)
      .map((state) => ({ state, items: buckets[state] }));
  }, [leads, todayIst]);

  async function applyPreset(lead: GlobalFollowUpLeadDTO, preset: QuickCallPreset) {
    const nextDate =
      preset.daysOffset !== null ? addDaysToIstDay(todayIst, preset.daysOffset) : undefined;
    const ok = await onSubmitCallLog(lead, {
      channel: 'CALL',
      outcome: preset.outcome,
      leadStage: preset.leadStage,
      nextFollowUpDate: nextDate ?? null,
      note: preset.note,
    });
    if (ok) {
      setLoggingLeadId(null);
      setLogNote('');
      setLogNextDate('');
    }
  }

  if (leads.length === 0) {
    return (
      <div className="p-gutter-xl text-center space-y-1.5">
        <p className="font-headline text-headline-sm text-on-surface">
          No active follow-ups match these filters
        </p>
        <p className="font-body text-body-md text-on-surface-variant">
          Schedule a follow-up date, set a stage, or add a TODO-### on any lead in the{' '}
          <Link
            href={`${baseClientsPath}?clientType=LEAD`}
            className="text-primary hover:underline"
          >
            Leads Directory
          </Link>
          .
        </p>
      </div>
    );
  }

  return (
    <div className="overflow-x-auto">
      <table className="w-full border-collapse text-left">
        <thead className="bg-surface-container-low border-b border-outline-variant">
          <tr>
            <th className="px-gutter-md py-2.5 font-label text-label-md text-on-surface-variant min-w-[210px]">
              Lead / NGO
            </th>
            <th className="px-gutter-sm py-2.5 font-label text-label-md text-on-surface-variant hidden lg:table-cell min-w-[220px]">
              Last Activity
            </th>
            <th className="px-gutter-sm py-2.5 font-label text-label-md text-on-surface-variant">
              Stage
            </th>
            <th className="px-gutter-sm py-2.5 font-label text-label-md text-on-surface-variant hidden md:table-cell">
              Caller
            </th>
            <th className="px-gutter-sm py-2.5 font-label text-label-md text-on-surface-variant">
              Follow-Up
            </th>
            <th className="px-gutter-md py-2.5 text-right font-label text-label-md text-on-surface-variant">
              Actions
            </th>
          </tr>
        </thead>

        <tbody className="divide-y divide-outline-variant">
          {groupedSections.map(({ state, items }) => {
            const meta = SECTION_META[state];
            return (
              <React.Fragment key={state}>
                {groupedSections.length > 1 && (
                  <tr className="bg-surface-container-low/70">
                    <td colSpan={6} className="px-gutter-md py-1.5">
                      <div className="flex items-center gap-2">
                        <span className="font-label text-label-sm text-on-surface uppercase tracking-wide">
                          {meta.label}
                        </span>
                        <span
                          className={cn(
                            'px-1.5 py-0.2 rounded-full font-label text-[10px] tabular-nums',
                            meta.badgeClass
                          )}
                        >
                          {items.length}
                        </span>
                      </div>
                    </td>
                  </tr>
                )}

                {items.map((lead) => {
                  const displayName = lead.name || lead.contactPerson || lead.phone || 'Lead';
                  const waRecipients = getWhatsAppRecipients(lead);
                  const waMsg = `Hello ${displayName}, following up from NGOJankari regarding your inquiry.`;
                  const busy = busyLeadId === lead.id;
                  const isEditingStage =
                    editingCell?.leadId === lead.id && editingCell.field === 'stage';
                  const isEditingCaller =
                    editingCell?.leadId === lead.id && editingCell.field === 'caller';
                  const isEditingDate =
                    editingCell?.leadId === lead.id && editingCell.field === 'date';

                  return (
                    <React.Fragment key={lead.id}>
                      <tr className="hover:bg-surface-container-low/40 transition-colors">
                        {/* 1. Lead / NGO */}
                        <td className="px-gutter-md py-2.5 align-top">
                          <div className="min-w-0 space-y-0.5">
                            <div className="flex flex-wrap items-center gap-1.5">
                              <Link
                                href={`${baseClientsPath}/${lead.id}`}
                                className="font-label text-label-lg text-on-surface hover:text-primary"
                              >
                                {displayName}
                              </Link>
                              {lead.openTodosCount > 0 && (
                                <span className="px-1.5 py-0.2 rounded bg-primary-container text-on-primary-container font-mono text-[10px] shrink-0">
                                  {lead.openTodosCount} TODO
                                </span>
                              )}
                            </div>
                            <p className="font-body text-body-sm text-outline truncate max-w-[260px]">
                              {[
                                lead.contactPerson && lead.name ? lead.contactPerson : '',
                                lead.phone,
                                lead.city,
                              ]
                                .filter(Boolean)
                                .join(' · ') || 'No contact info'}
                            </p>
                          </div>
                        </td>

                        {/* 2. Last Call / Activity Preview */}
                        <td className="px-gutter-sm py-2.5 align-top hidden lg:table-cell max-w-[260px]">
                          {lead.latestLog ? (
                            <div className="space-y-0.5 min-w-0">
                              <div className="flex items-center gap-1.5 font-body text-body-sm">
                                <span className="font-label text-on-surface">
                                  {FOLLOWUP_OUTCOME_LABELS[lead.latestLog.outcome]}
                                </span>
                                <span className="text-outline tabular-nums">
                                  · {formatRelativeTime(lead.latestLog.createdAt)}
                                </span>
                              </div>
                              {lead.latestLog.note && (
                                <p className="font-body text-body-sm text-on-surface-variant truncate">
                                  {lead.latestLog.note}
                                </p>
                              )}
                            </div>
                          ) : (
                            <span className="font-body text-body-sm text-outline">
                              No calls logged yet
                            </span>
                          )}
                        </td>

                        {/* 3. Stage (Calm pill -> click to change) */}
                        <td className="px-gutter-sm py-2.5 align-top whitespace-nowrap">
                          {isEditingStage ? (
                            <select
                              autoFocus
                              disabled={busy}
                              value={lead.leadStage}
                              onBlur={() => setEditingCell(null)}
                              onChange={(e) => {
                                const val = e.target.value as LeadStage;
                                setEditingCell(null);
                                void onPatchLead(
                                  lead.id,
                                  { leadStage: val },
                                  `Stage updated to ${LEAD_STAGE_LABELS[val]}`
                                );
                              }}
                              className="px-2 py-0.5 rounded border border-primary bg-surface font-label text-label-sm text-on-surface"
                            >
                              {LEAD_STAGES.map((stOpt) => (
                                <option key={stOpt} value={stOpt}>
                                  {LEAD_STAGE_LABELS[stOpt]}
                                </option>
                              ))}
                            </select>
                          ) : (
                            <button
                              type="button"
                              onClick={() =>
                                setEditingCell({ leadId: lead.id, field: 'stage' })
                              }
                              title="Click to change stage"
                              className={cn(
                                'px-2 py-0.5 rounded border font-label text-label-sm hover:opacity-85 transition-opacity',
                                STAGE_BADGE_CLASSES[lead.leadStage]
                              )}
                            >
                              {LEAD_STAGE_LABELS[lead.leadStage]}
                            </button>
                          )}
                        </td>

                        {/* 4. Caller (Calm text -> click to assign) */}
                        <td className="px-gutter-sm py-2.5 align-top whitespace-nowrap hidden md:table-cell">
                          {isEditingCaller ? (
                            <select
                              autoFocus
                              disabled={busy}
                              value={lead.leadOwnerId || ''}
                              onBlur={() => setEditingCell(null)}
                              onChange={(e) => {
                                const val = e.target.value;
                                setEditingCell(null);
                                void onPatchLead(
                                  lead.id,
                                  { leadOwnerId: val || null },
                                  val ? 'Caller updated.' : 'Caller unassigned.'
                                );
                              }}
                              className="px-2 py-0.5 rounded border border-primary bg-surface font-label text-label-sm text-on-surface max-w-[140px]"
                            >
                              <option value="">Unassigned</option>
                              {employees.map((emp) => (
                                <option key={emp.id} value={emp.id}>
                                  {emp.name}
                                </option>
                              ))}
                            </select>
                          ) : (
                            <button
                              type="button"
                              onClick={() =>
                                setEditingCell({ leadId: lead.id, field: 'caller' })
                              }
                              title="Click to assign caller"
                              className={cn(
                                'font-body text-body-sm hover:text-primary hover:underline',
                                lead.leadOwnerName ? 'text-on-surface' : 'text-outline'
                              )}
                            >
                              {lead.leadOwnerName || 'Assign...'}
                            </button>
                          )}
                        </td>

                        {/* 5. Follow-Up Date (Click to reschedule) */}
                        <td className="px-gutter-sm py-2.5 align-top whitespace-nowrap tabular-nums">
                          {isEditingDate ? (
                            <div className="inline-flex items-center gap-1">
                              <input
                                type="date"
                                autoFocus
                                disabled={busy}
                                defaultValue={
                                  lead.leadFollowUpDate
                                    ? lead.leadFollowUpDate.slice(0, 10)
                                    : todayIst
                                }
                                onChange={(e) => {
                                  if (e.target.value) {
                                    setEditingCell(null);
                                    void onPatchLead(
                                      lead.id,
                                      { leadFollowUpDate: e.target.value },
                                      'Follow-up date updated.'
                                    );
                                  }
                                }}
                                className="px-1.5 py-0.5 rounded border border-primary bg-surface font-body text-body-sm"
                              />
                              {lead.leadFollowUpDate && (
                                <button
                                  type="button"
                                  onClick={() => {
                                    setEditingCell(null);
                                    void onPatchLead(
                                      lead.id,
                                      { leadFollowUpDate: null },
                                      'Follow-up date cleared.'
                                    );
                                  }}
                                  className="font-label text-[11px] text-error hover:underline"
                                >
                                  Clear
                                </button>
                              )}
                              <button
                                type="button"
                                onClick={() => setEditingCell(null)}
                                className="font-label text-[11px] text-outline px-1"
                              >
                                ×
                              </button>
                            </div>
                          ) : (
                            <button
                              type="button"
                              onClick={() =>
                                setEditingCell({ leadId: lead.id, field: 'date' })
                              }
                              title="Click to reschedule"
                              className={cn(
                                'font-body text-body-sm hover:underline',
                                state === 'overdue'
                                  ? 'text-error font-medium'
                                  : state === 'today'
                                    ? 'text-on-warning-container font-medium'
                                    : 'text-on-surface-variant'
                              )}
                            >
                              {lead.leadFollowUpDate
                                ? formatUtcDate(lead.leadFollowUpDate)
                                : 'Set date'}
                            </button>
                          )}
                        </td>

                        {/* 6. Compact Actions */}
                        <td className="px-gutter-md py-2.5 align-top text-right whitespace-nowrap">
                          <div className="inline-flex items-center justify-end gap-1">
                            {lead.phone && (
                              <a
                                href={`tel:${lead.phone.replace(/\s+/g, '')}`}
                                title={`Call ${lead.phone}`}
                                aria-label={`Call ${displayName}`}
                                className="inline-flex items-center justify-center w-7 h-7 rounded border border-outline-variant bg-surface text-primary hover:border-primary transition-colors"
                              >
                                <Phone className="w-3.5 h-3.5" aria-hidden="true" />
                              </a>
                            )}

                            {waRecipients.length > 0 && (
                              <button
                                type="button"
                                onClick={() =>
                                  openWhatsAppWithPicker({
                                    clientName: displayName,
                                    contacts: lead,
                                    message: waMsg,
                                    title: `WhatsApp · ${displayName}`,
                                  })
                                }
                                title={`WhatsApp ${displayName}`}
                                aria-label={`WhatsApp ${displayName}`}
                                className="inline-flex items-center justify-center w-7 h-7 rounded border border-success/40 bg-success-container/30 text-success hover:bg-success hover:text-on-success transition-colors"
                              >
                                <WhatsAppIcon className="w-3.5 h-3.5" />
                              </button>
                            )}

                            <button
                              type="button"
                              onClick={() => {
                                setInlineTodoLeadId(null);
                                setLoggingLeadId(loggingLeadId === lead.id ? null : lead.id);
                                setLogChannel('CALL');
                                setLogOutcome('CONNECTED');
                                setLogStage(lead.leadStage);
                                setLogNextDate('');
                                setLogNote('');
                              }}
                              className={cn(
                                'inline-flex items-center gap-1 px-2 py-1 rounded border font-label text-label-sm transition-colors',
                                loggingLeadId === lead.id
                                  ? 'border-primary bg-primary-container/30 text-primary'
                                  : 'border-outline-variant bg-surface text-on-surface hover:border-primary'
                              )}
                            >
                              <PhoneCall className="w-3 h-3" aria-hidden="true" />
                              <span>Log</span>
                            </button>

                            <DropdownMenu.Root>
                              <DropdownMenu.Trigger asChild>
                                <button
                                  type="button"
                                  aria-label={`More actions for ${displayName}`}
                                  className="inline-flex items-center justify-center w-7 h-7 rounded text-on-surface-variant hover:bg-surface-container"
                                >
                                  <MoreHorizontal className="w-4 h-4" />
                                </button>
                              </DropdownMenu.Trigger>
                              <DropdownMenu.Portal>
                                <DropdownMenu.Content
                                  align="end"
                                  className="z-50 w-44 rounded-md bg-surface border border-outline-variant shadow-overlay py-1"
                                >
                                  <DropdownMenu.Item
                                    onSelect={() => {
                                      setLoggingLeadId(null);
                                      setInlineTodoLeadId(
                                        inlineTodoLeadId === lead.id ? null : lead.id
                                      );
                                      setInlineTodoTitle('');
                                      setInlineTodoDueDate('');
                                    }}
                                    className="flex items-center gap-1.5 px-gutter-md py-1.5 font-body text-body-md text-on-surface hover:bg-surface-container-low cursor-pointer outline-none"
                                  >
                                    <ListTodo className="w-3.5 h-3.5" aria-hidden="true" />
                                    <span>Add To-Do</span>
                                  </DropdownMenu.Item>
                                  <DropdownMenu.Item asChild>
                                    <Link
                                      href={`/tasks/new?clientId=${lead.id}`}
                                      className="flex items-center gap-1.5 px-gutter-md py-1.5 font-body text-body-md text-on-surface hover:bg-surface-container-low outline-none"
                                    >
                                      <Plus className="w-3.5 h-3.5" aria-hidden="true" />
                                      <span>Create Task</span>
                                    </Link>
                                  </DropdownMenu.Item>
                                  <DropdownMenu.Item asChild>
                                    <Link
                                      href={`${baseClientsPath}/${lead.id}`}
                                      className="block px-gutter-md py-1.5 font-body text-body-md text-on-surface hover:bg-surface-container-low outline-none"
                                    >
                                      Open Lead Profile
                                    </Link>
                                  </DropdownMenu.Item>
                                </DropdownMenu.Content>
                              </DropdownMenu.Portal>
                            </DropdownMenu.Root>
                          </div>
                        </td>
                      </tr>

                      {/* Expanded Call Logger with 1-Tap Presets */}
                      {loggingLeadId === lead.id && (
                        <tr className="bg-surface-container-low/60">
                          <td colSpan={6} className="px-gutter-lg py-2.5">
                            <div className="space-y-2">
                              <div className="flex flex-wrap items-center justify-between gap-2">
                                <div className="flex flex-wrap items-center gap-1.5">
                                  <span className="font-label text-label-sm text-on-surface-variant">
                                    Quick Log:
                                  </span>
                                  {FOLLOWUP_QUICK_PRESETS.map((preset) => (
                                    <button
                                      key={preset.id}
                                      type="button"
                                      disabled={busy}
                                      onClick={() => void applyPreset(lead, preset)}
                                      className="px-2 py-0.5 rounded border border-primary/35 bg-surface hover:bg-primary-container/30 font-label text-label-sm text-primary transition-colors disabled:opacity-50"
                                    >
                                      {preset.label}
                                    </button>
                                  ))}
                                </div>
                                <button
                                  type="button"
                                  onClick={() => setLoggingLeadId(null)}
                                  className="font-label text-label-sm text-outline hover:text-on-surface"
                                >
                                  Close
                                </button>
                              </div>

                              <div className="grid grid-cols-1 sm:grid-cols-4 gap-2">
                                <select
                                  aria-label="Channel"
                                  value={logChannel}
                                  onChange={(e) =>
                                    setLogChannel(e.target.value as FollowUpChannel)
                                  }
                                  className="px-2 py-1 rounded border border-outline-variant bg-surface font-body text-body-sm"
                                >
                                  {FOLLOWUP_CHANNELS.map((ch) => (
                                    <option key={ch} value={ch}>
                                      {FOLLOWUP_CHANNEL_LABELS[ch]}
                                    </option>
                                  ))}
                                </select>
                                <select
                                  aria-label="Outcome"
                                  value={logOutcome}
                                  onChange={(e) => {
                                    const next = e.target.value as FollowUpOutcome;
                                    setLogOutcome(next);
                                    if (next === 'NOT_INTERESTED') setLogStage('COLD');
                                    else if (next === 'QUOTED') setLogStage('QUOTED');
                                    else if (next === 'CALL_BACK') setLogStage('FOLLOW_UP');
                                  }}
                                  className="px-2 py-1 rounded border border-outline-variant bg-surface font-body text-body-sm"
                                >
                                  {FOLLOWUP_OUTCOMES.map((out) => (
                                    <option key={out} value={out}>
                                      {FOLLOWUP_OUTCOME_LABELS[out]}
                                    </option>
                                  ))}
                                </select>
                                <select
                                  aria-label="Next Stage"
                                  value={logStage}
                                  onChange={(e) => setLogStage(e.target.value as LeadStage)}
                                  className="px-2 py-1 rounded border border-outline-variant bg-surface font-body text-body-sm"
                                >
                                  {LEAD_STAGES.map((stOpt) => (
                                    <option key={stOpt} value={stOpt}>
                                      {LEAD_STAGE_LABELS[stOpt]}
                                    </option>
                                  ))}
                                </select>
                                <input
                                  type="date"
                                  aria-label="Next follow-up date"
                                  value={logNextDate}
                                  onChange={(e) => setLogNextDate(e.target.value)}
                                  className="px-2 py-1 rounded border border-outline-variant bg-surface font-body text-body-sm tabular-nums"
                                />
                              </div>

                              <div className="flex gap-2">
                                <input
                                  type="text"
                                  value={logNote}
                                  onChange={(e) => setLogNote(e.target.value)}
                                  placeholder="Call notes..."
                                  className="flex-1 px-2.5 py-1 rounded border border-outline-variant bg-surface font-body text-body-sm"
                                />
                                <Button
                                  type="button"
                                  size="sm"
                                  loading={busy}
                                  onClick={() => {
                                    void onSubmitCallLog(lead, {
                                      channel: logChannel,
                                      outcome: logOutcome,
                                      leadStage: logStage,
                                      nextFollowUpDate: logNextDate || undefined,
                                      note: logNote,
                                    }).then((ok) => {
                                      if (ok) {
                                        setLoggingLeadId(null);
                                        setLogNote('');
                                        setLogNextDate('');
                                      }
                                    });
                                  }}
                                >
                                  Save Log
                                </Button>
                              </div>
                            </div>
                          </td>
                        </tr>
                      )}

                      {/* Expanded Quick + To-Do */}
                      {inlineTodoLeadId === lead.id && (
                        <tr className="bg-surface-container-low/60">
                          <td colSpan={6} className="px-gutter-lg py-2.5">
                            <div className="flex flex-wrap items-center gap-2">
                              <input
                                type="text"
                                autoFocus
                                value={inlineTodoTitle}
                                onChange={(e) => setInlineTodoTitle(e.target.value)}
                                placeholder="To-do title (e.g. Send 12A fee quote)..."
                                className="flex-1 min-w-[200px] px-2.5 py-1 rounded border border-outline-variant bg-surface font-body text-body-sm"
                              />
                              <input
                                type="date"
                                aria-label="To-do due date"
                                value={inlineTodoDueDate}
                                onChange={(e) => setInlineTodoDueDate(e.target.value)}
                                className="px-2 py-1 rounded border border-outline-variant bg-surface font-body text-body-sm tabular-nums"
                              />
                              <Button
                                type="button"
                                size="sm"
                                loading={addingTodo}
                                onClick={() =>
                                  void onAddTodo({
                                    clientId: lead.id,
                                    clientLabel: displayName,
                                    clientType: 'LEAD',
                                    title: inlineTodoTitle,
                                    dueDate: inlineTodoDueDate,
                                    assignedToId: currentUserId,
                                    onDone: () => {
                                      setInlineTodoLeadId(null);
                                      setInlineTodoTitle('');
                                      setInlineTodoDueDate('');
                                    },
                                  })
                                }
                              >
                                Add TODO
                              </Button>
                              <button
                                type="button"
                                onClick={() => setInlineTodoLeadId(null)}
                                className="font-label text-label-sm text-outline hover:text-on-surface px-1"
                              >
                                Cancel
                              </button>
                            </div>
                          </td>
                        </tr>
                      )}
                    </React.Fragment>
                  );
                })}
              </React.Fragment>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}

