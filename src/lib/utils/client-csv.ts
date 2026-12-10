import {
  CLIENT_TYPE_LABELS,
  ClientType,
  ORG_TYPE_LABELS,
  OrgType,
  AccountStatus,
} from '@/models/constants';
import { formatUtcDate, sanitizeCsvCell } from '@/lib/utils';

export interface ClientCsvCredential {
  portal: string;
  credentialId: string;
  credentialPassword: string;
}

export interface ClientCsvRow {
  name: string;
  clientType: ClientType;
  orgType?: OrgType | null;
  city: string;
  registrationNumber: string;
  organizationRegDate: string | null;
  leadFollowUpDate?: string | null;
  contactPerson: string;
  phone: string;
  email: string;
  credentials?: ClientCsvCredential[];
  notes?: string;
  status: AccountStatus;
  activeTasks: number;
  completedTasks: number;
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
    'Primary Portal',
    'Portal ID',
    'Portal Password',
    'All Portal Credentials',
    'Notes',
    'Status',
    'Active Tasks',
    'Completed Tasks',
  ];

  const lines = [headers.map(sanitizeCsvCell).join(',')];
  for (const r of rows) {
    const creds = Array.isArray(r.credentials) ? r.credentials : [];
    const primary = creds[0];
    const allCredsSummary = creds
      .map(
        (c) =>
          `${c.portal || 'Primary Portal'}: ID=${c.credentialId || ''} | Pass=${c.credentialPassword || ''}`
      )
      .join(' ; ');

    lines.push(
      [
        r.name,
        CLIENT_TYPE_LABELS[r.clientType || 'CLIENT'],
        r.orgType ? ORG_TYPE_LABELS[r.orgType] : '',
        r.city || '',
        r.registrationNumber || '',
        r.organizationRegDate ? formatUtcDate(r.organizationRegDate) : '',
        r.leadFollowUpDate ? formatUtcDate(r.leadFollowUpDate) : '',
        r.contactPerson || '',
        r.phone || '',
        r.email || '',
        primary?.portal || '',
        primary?.credentialId || '',
        primary?.credentialPassword || '',
        allCredsSummary,
        r.notes || '',
        r.status === 'ACTIVE' ? 'Active' : 'Inactive',
        r.activeTasks,
        r.completedTasks,
      ]
        .map(sanitizeCsvCell)
        .join(',')
    );
  }
  return lines.join('\r\n');
}
