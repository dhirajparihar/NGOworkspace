import { CLIENT_TYPE_LABELS, ClientType, ORG_TYPE_LABELS, OrgType, AccountStatus } from '@/models/constants';
import { formatUtcDate } from '@/lib/utils';

export interface ClientCsvRow {
  name: string;
  clientType: ClientType;
  orgType: OrgType;
  city: string;
  registrationNumber: string;
  organizationRegDate: string | null;
  leadFollowUpDate?: string | null;
  contactPerson: string;
  phone: string;
  email: string;
  status: AccountStatus;
  activeTasks: number;
  completedTasks: number;
}

function escapeCsvCell(value: unknown): string {
  const str = String(value ?? '');
  const safe = /^[=+\-@\t\r]/.test(str) ? `'${str}` : str;
  return `"${safe.replace(/"/g, '""')}"`;
}

export function formatClientsCsv(rows: ClientCsvRow[]): string {
  const headers = [
    'NGO / Organization Name',
    'Client Type',
    'Organization Type',
    'City (MP)',
    'Registration Number',
    'Org. Reg. Date',
    'Lead Follow-Up Date',
    'Contact Person',
    'Phone',
    'Email',
    'Status',
    'Active Tasks',
    'Completed Tasks',
  ];

  const lines = [headers.map(escapeCsvCell).join(',')];
  for (const r of rows) {
    lines.push(
      [
        r.name,
        CLIENT_TYPE_LABELS[r.clientType || 'CLIENT'],
        ORG_TYPE_LABELS[r.orgType],
        r.city || '',
        r.registrationNumber || '',
        r.organizationRegDate ? formatUtcDate(r.organizationRegDate) : '',
        r.leadFollowUpDate ? formatUtcDate(r.leadFollowUpDate) : '',
        r.contactPerson || '',
        r.phone || '',
        r.email || '',
        r.status === 'ACTIVE' ? 'Active' : 'Inactive',
        r.activeTasks,
        r.completedTasks,
      ]
        .map(escapeCsvCell)
        .join(',')
    );
  }
  return lines.join('\r\n');
}
