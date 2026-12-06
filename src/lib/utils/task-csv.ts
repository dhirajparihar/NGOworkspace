import { sanitizeCsvCell } from '@/lib/utils';

export interface TaskCsvRow {
  code: string;
  title: string;
  clientName: string;
  serviceName: string;
  ownerName: string;
  status: string;
  priority: string;
  progressPercent: number;
  dueDate: Date | string;
  latestHandoverNote?: string;
}

const IST_DATE_KEY_FMT = new Intl.DateTimeFormat('en-CA', {
  timeZone: 'Asia/Kolkata',
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
});

function formatIstDateOnly(date: Date | string): string {
  const d = typeof date === 'string' ? new Date(date) : date;
  if (Number.isNaN(d.getTime())) return '';
  return IST_DATE_KEY_FMT.format(d);
}

export function formatTasksCsv(rows: TaskCsvRow[]): string {
  const header = [
    'Task ID',
    'Title',
    'Client',
    'Service Type',
    'Current Owner',
    'Status',
    'Priority',
    'Progress (%)',
    'Due Date',
    'Latest Handover Note',
  ];
  const lines = [header.map(sanitizeCsvCell).join(',')];
  for (const r of rows) {
    lines.push(
      [
        r.code,
        r.title,
        r.clientName,
        r.serviceName,
        r.ownerName,
        r.status,
        r.priority,
        r.progressPercent,
        formatIstDateOnly(r.dueDate),
        r.latestHandoverNote || '',
      ]
        .map(sanitizeCsvCell)
        .join(',')
    );
  }
  return lines.join('\r\n');
}
