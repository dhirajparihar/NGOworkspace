import { RecurrenceCadence, TaskPriority } from '@/models/constants';

export interface NgoCompliancePreset {
  id: string;
  label: string;
  name: string;
  serviceHints: string[];
  cadence: RecurrenceCadence;
  leadTimeDays: number;
  priority: TaskPriority;
  nextDueMonthDay: { month: number; day: number } | null;
  checklistTemplate: string[];
}

export const NGO_COMPLIANCE_PRESETS: NgoCompliancePreset[] = [
  {
    id: 'fcra-quarterly',
    label: 'FCRA Quarterly',
    name: 'FCRA Quarterly Foreign Receipt Intimation',
    serviceHints: ['fcra'],
    cadence: 'QUARTERLY',
    leadTimeDays: 14,
    priority: 'HIGH',
    nextDueMonthDay: null,
    checklistTemplate: [
      'Collect FCRA designated SBI bank statement for quarter',
      'Verify foreign donor details & purpose classification',
      'Prepare & upload quarterly intimation on MHA portal',
    ],
  },
  {
    id: 'itr7-10b',
    label: 'ITR-7 & Form 10B/10BB',
    name: 'Annual Audit Report (10B/10BB) & ITR-7 Filing',
    serviceHints: ['10b', '10bb', 'itr', 'audit', 'income tax'],
    cadence: 'ANNUAL',
    leadTimeDays: 30,
    priority: 'URGENT',
    nextDueMonthDay: { month: 10, day: 31 },
    checklistTemplate: [
      'Collect trial balance, receipts & payments, and income-expenditure',
      'Verify 85% application of income & Form 10 / 9A accumulation if any',
      'Complete CA audit sign-off & upload Form 10B/10BB before ITR-7',
      'E-verify ITR-7 acknowledgement and share copy with trust',
    ],
  },
  {
    id: 'form-10bd',
    label: '80G Form 10BD/10BE',
    name: 'Annual 80G Donation Statement (Form 10BD & 10BE)',
    serviceHints: ['80g', '10bd', '10be'],
    cadence: 'ANNUAL',
    leadTimeDays: 21,
    priority: 'HIGH',
    nextDueMonthDay: { month: 5, day: 31 },
    checklistTemplate: [
      'Reconcile donor register (PAN/Aadhaar, address, donation mode & amount)',
      'Validate CSV and file Form 10BD on e-Filing portal before 31 May',
      'Download Form 10BE certificates and share with donors',
    ],
  },
  {
    id: 'sec8-mca',
    label: 'MCA AOC-4 & MGT-7',
    name: 'Section 8 Company Annual ROC Filing (AOC-4 & MGT-7)',
    serviceHints: ['section 8', 'roc', 'mca', 'aoc'],
    cadence: 'ANNUAL',
    leadTimeDays: 30,
    priority: 'HIGH',
    nextDueMonthDay: { month: 10, day: 29 },
    checklistTemplate: [
      'Prepare AGM notice, Board Report & signed financial statements',
      'File ADT-1 (if applicable) & AOC-4 within 30 days of AGM',
      'File MGT-7 / MGT-7A within 60 days of AGM & save SRN receipts',
    ],
  },
  {
    id: 'tds-quarterly',
    label: 'TDS Quarterly Return',
    name: 'Quarterly TDS Return Filing (24Q / 26Q)',
    serviceHints: ['tds', 'tax'],
    cadence: 'QUARTERLY',
    leadTimeDays: 14,
    priority: 'MEDIUM',
    nextDueMonthDay: null,
    checklistTemplate: [
      'Verify monthly TDS challan payments (281) against deductee ledger',
      'Generate FVU via RPU & upload TDS return on TRACES/e-Filing',
      'Issue Form 16A certificates to vendors/consultants',
    ],
  },
];

/**
 * Computes YYYY-MM-DD for `spawnDate + leadTimeDays` using calendar days.
 */
export function addCalendarDaysIso(isoDate: string, days: number): string {
  const parsed = new Date(`${isoDate.slice(0, 10)}T00:00:00.000Z`);
  if (Number.isNaN(parsed.getTime())) return isoDate;
  parsed.setUTCDate(parsed.getUTCDate() + days);
  return parsed.toISOString().slice(0, 10);
}

/**
 * Computes the next upcoming spawn date (`dueDate - leadTimeDays`) from an annual month/day.
 */
export function suggestSpawnDateFromAnnualDue(
  month: number,
  day: number,
  leadTimeDays: number,
  referenceNow = new Date()
): string {
  const year = referenceNow.getUTCFullYear();
  let candidateDue = new Date(Date.UTC(year, month - 1, day));
  let candidateSpawn = new Date(candidateDue.getTime() - leadTimeDays * 86_400_000);
  if (candidateSpawn.getTime() < referenceNow.getTime() - 86_400_000) {
    candidateDue = new Date(Date.UTC(year + 1, month - 1, day));
    candidateSpawn = new Date(candidateDue.getTime() - leadTimeDays * 86_400_000);
  }
  return candidateSpawn.toISOString().slice(0, 10);
}
