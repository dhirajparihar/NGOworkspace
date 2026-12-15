import { FollowUpOutcome, LeadStage } from '@/models/constants';

export const OUTCOME_BADGE_CLASSES: Record<FollowUpOutcome, string> = {
  CONNECTED: 'bg-success-container text-on-success-container border-success/30',
  CALL_BACK: 'bg-warning-container text-on-warning-container border-warning/30',
  NO_RESPONSE: 'bg-surface-container text-on-surface-variant border-outline-variant',
  PHONE_OFF: 'bg-surface-container text-outline border-outline-variant',
  QUOTED: 'bg-primary-container text-on-primary-container border-primary/30',
  NOT_INTERESTED: 'bg-error-container text-on-error-container border-error/30',
};

export const STAGE_BADGE_CLASSES: Record<LeadStage, string> = {
  NEW: 'bg-surface-container text-on-surface-variant border-outline-variant',
  CONTACTED: 'bg-info-container text-on-info-container border-info/30',
  FOLLOW_UP: 'bg-warning-container text-on-warning-container border-warning/30',
  QUOTED: 'bg-primary-container text-on-primary-container border-primary/30',
  HOT: 'bg-success-container text-on-success-container border-success/30',
  COLD: 'bg-surface-container text-outline border-outline-variant',
};

export function addDaysToIstDay(todayIst: string, days: number): string {
  const base = new Date(`${todayIst}T00:00:00.000Z`);
  base.setUTCDate(base.getUTCDate() + days);
  return base.toISOString().slice(0, 10);
}

export interface QuickCallPreset {
  id: string;
  label: string;
  outcome: FollowUpOutcome;
  leadStage: LeadStage;
  daysOffset: number | null;
  note: string;
}

export const FOLLOWUP_QUICK_PRESETS: QuickCallPreset[] = [
  {
    id: 'cnp_2d',
    label: 'CNP · +2d',
    outcome: 'NO_RESPONSE',
    leadStage: 'FOLLOW_UP',
    daysOffset: 2,
    note: 'Call not picked',
  },
  {
    id: 'callback_1d',
    label: 'Callback · Tomorrow',
    outcome: 'CALL_BACK',
    leadStage: 'FOLLOW_UP',
    daysOffset: 1,
    note: 'Requested callback tomorrow',
  },
  {
    id: 'not_interested_cold',
    label: 'Not Interested -> Cold',
    outcome: 'NOT_INTERESTED',
    leadStage: 'COLD',
    daysOffset: null,
    note: 'Not interested / no need',
  },
];

