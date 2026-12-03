export const USER_ROLES = ['ADMIN', 'EMPLOYEE'] as const;
export type UserRole = (typeof USER_ROLES)[number];

export const ACCOUNT_STATUSES = ['ACTIVE', 'INACTIVE'] as const;
export type AccountStatus = (typeof ACCOUNT_STATUSES)[number];

export const ORG_TYPES = ['TRUST', 'SOCIETY', 'SECTION_8'] as const;
export type OrgType = (typeof ORG_TYPES)[number];

export const ORG_TYPE_LABELS: Record<OrgType, string> = {
  TRUST: 'Trust',
  SOCIETY: 'Society',
  SECTION_8: 'Section 8',
};

export const TASK_STATUSES = [
  'AVAILABLE',
  'IN_PROGRESS',
  'AWAITING_CLIENT',
  'RELEASED',
  'PENDING_APPROVAL',
  'COMPLETED',
  'ARCHIVED',
] as const;
export type TaskStatus = (typeof TASK_STATUSES)[number];

export const TASK_STATUS_LABELS: Record<TaskStatus, string> = {
  AVAILABLE: 'Available',
  IN_PROGRESS: 'In Progress',
  AWAITING_CLIENT: 'Awaiting Client',
  RELEASED: 'Released',
  PENDING_APPROVAL: 'Pending Approval',
  COMPLETED: 'Completed',
  ARCHIVED: 'Archived',
};

export const TASK_PRIORITIES = ['LOW', 'MEDIUM', 'HIGH', 'URGENT'] as const;
export type TaskPriority = (typeof TASK_PRIORITIES)[number];

export const TASK_PRIORITY_LABELS: Record<TaskPriority, string> = {
  LOW: 'Low',
  MEDIUM: 'Medium',
  HIGH: 'High',
  URGENT: 'Urgent',
};

export const TASK_ACTION_TYPES = [
  'CREATED',
  'PICKED_UP',
  'RELEASED',
  'TRANSFERRED',
  'REASSIGNED',
  'STATUS_CHANGED',
  'PROGRESS_UPDATED',
  'REMARK_ADDED',
  'CHECKLIST_VERIFIED',
  'DOCUMENT_UPLOADED',
  'COMPLETED',
  'ARCHIVED',
] as const;
export type TaskActionType = (typeof TASK_ACTION_TYPES)[number];

export const RECURRENCE_CADENCES = ['MONTHLY', 'QUARTERLY', 'ANNUAL'] as const;
export type RecurrenceCadence = (typeof RECURRENCE_CADENCES)[number];

export const NOTIFICATION_CATEGORIES = [
  'HANDOVER',
  'DEADLINE',
  'ASSIGNMENT',
  'DOCUMENT',
] as const;
export type NotificationCategory = (typeof NOTIFICATION_CATEGORIES)[number];

export const DEFAULT_SERVICES: Array<{ name: string; defaultChecklistSteps: string[] }> = [
  {
    name: 'Legal Compliances',
    defaultChecklistSteps: [
      'Verify statutory registration certificate & PAN',
      'Review governing body resolution',
      'Upload compliance filing acknowledgement',
    ],
  },
  {
    name: 'FCRA',
    defaultChecklistSteps: [
      'Reconcile foreign contribution bank statement',
      'Verify donor-wise receipt schedules',
      'Confirm quarterly/annual FCRA portal upload',
    ],
  },
  {
    name: 'Permanent 12A',
    defaultChecklistSteps: [
      'Verify certified Trust Deed and NGO PAN card',
      'Reconcile 3 years of audited financial statements',
      'Cross-check Form 10AB activity annexures',
      'Obtain signed Trustee resolution & DSC confirmation',
    ],
  },
  {
    name: '80G',
    defaultChecklistSteps: [
      'Verify active 12A registration certificate',
      'Check Form 10G / 10AB donor exemption annexures',
      'Confirm portal submission receipt',
    ],
  },
  {
    name: 'Sanshodhan',
    defaultChecklistSteps: [
      'Review amendment deed / resolution draft',
      'Verify trustee KYC documents',
      'Upload Charity Commissioner filing receipt',
    ],
  },
  {
    name: 'Members Name Change',
    defaultChecklistSteps: [
      'Verify outgoing/incoming member ID & consent',
      'Check updated governing body minutes',
      'Confirm Change Report filing receipt',
    ],
  },
  {
    name: 'Dhara 28',
    defaultChecklistSteps: [
      'Verify statutory application & supporting affidavit',
      'Confirm trustee signatories',
    ],
  },
  {
    name: 'Trust RC',
    defaultChecklistSteps: [
      'Verify original Trust Registration Certificate details',
      'Confirm certified copy issuance',
    ],
  },
  {
    name: 'Trust Compliance',
    defaultChecklistSteps: [
      'Verify annual audit report & balance sheet',
      'Check Schedule IX-C / Charity Commissioner return',
      'Upload filing acknowledgement',
    ],
  },
  {
    name: 'Copy of Inspection',
    defaultChecklistSteps: [
      'Submit inspection copy request',
      'Verify & archive certified inspection extract',
    ],
  },
  {
    name: 'Member Certified Copy',
    defaultChecklistSteps: [
      'Verify member register extract',
      'Upload certified copy PDF',
    ],
  },
  {
    name: 'Org PAN Card',
    defaultChecklistSteps: [
      'Verify Trust Deed / Incorporation certificate',
      'Submit PAN application or correction',
      'Deliver verified e-PAN copy',
    ],
  },
  {
    name: 'Other Support',
    defaultChecklistSteps: ['Confirm scope of advisory deliverable', 'Deliver final client summary'],
  },
];
