'use client';

import React, { useMemo, useState } from 'react';
import { AppLink as Link } from '@/components/ui/AppLink';
import { CalendarClock, Plus } from 'lucide-react';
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
import { cn, formatUtcDate } from '@/lib/utils';

export interface LeadFollowUpCardItem {
  id: string;
  name: string;
  contactPerson: string;
  phone: string;
  contacts?: ClientContactPerson[];
  city: string;
  leadFollowUpDate: string | null;
}

export function LeadFollowUpsCard({
  initialLeads,
  basePath,
}: {
  initialLeads: LeadFollowUpCardItem[];
  basePath: '/admin/clients' | '/workspace/clients';
}) {
  const { showToast } = useToast();
  const { openWhatsAppWithPicker } = useWhatsAppSender();
  const [leads, setLeads] = useState<LeadFollowUpCardItem[]>(initialLeads);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [savingId, setSavingId] = useState<string | null>(null);

  const todayIst = useMemo(() => getTodayIstDayString(), []);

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

  return (
    <section className="rounded-lg border border-outline-variant bg-surface p-gutter-lg space-y-gutter-md">
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-1.5 min-w-0">
          <CalendarClock className="w-4 h-4 text-warning shrink-0" aria-hidden="true" />
          <h2 className="font-headline text-headline-sm text-on-surface truncate">
            Lead Follow-Ups
          </h2>
          {leads.length > 0 && (
            <span className="px-1.5 py-0.5 rounded-full bg-warning-container text-on-warning-container font-label text-label-sm tabular-nums shrink-0">
              {leads.length}
            </span>
          )}
        </div>
        <Link
          href={`${basePath}?clientType=LEAD`}
          className="font-label text-label-md text-primary hover:underline shrink-0"
        >
          View all
        </Link>
      </div>

      {leads.length === 0 ? (
        <p className="font-body text-body-sm text-on-surface-variant">
          No scheduled lead follow-ups right now.
        </p>
      ) : (
        <ul className="divide-y divide-outline-variant">
          {leads.map((lead) => {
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
                    <Link
                      href={`${basePath}/${lead.id}`}
                      className="font-label text-label-md text-on-surface hover:text-primary block truncate"
                    >
                      {displayName}
                    </Link>
                    <p className="font-body text-body-sm text-outline truncate">
                      {[lead.phone, lead.city, lead.contactPerson && lead.name ? lead.name : '']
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
                  <div className="flex items-center gap-1">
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
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}
