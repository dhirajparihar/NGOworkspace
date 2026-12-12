import mongoose, { Schema, Document, Model } from 'mongoose';
import { TASK_PRIORITIES, TaskPriority } from './constants';

export interface IWorkspaceSettings extends Document {
  key: string;
  consultancyName: string;
  tagline: string;
  website: string;
  contactEmail: string;
  phone: string;
  secondaryPhone: string;
  address: string;
  workingHours: string;
  mapUrl: string;
  timezone: string;
  defaultPriority: TaskPriority;
  allowEmployeePickup: boolean;
  requireHandoverNote: boolean;
  allowEmployeeTransfer: boolean;
  requireAdminApprovalForCompletion: boolean;
  deadlineReminderHours: 24 | 48 | 72;
  sessionTimeoutMinutes: 30 | 60 | 240 | 480;
  bankName: string;
  accountName: string;
  accountNumber: string;
  ifscCode: string;
  upiId: string;
  defaultQuoteNotes: string;
  defaultQuoteTerms: string;
  defaultInvoiceTerms: string;
  updatedAt: Date;
}

const WorkspaceSettingsSchema = new Schema<IWorkspaceSettings>(
  {
    key: { type: String, required: true, unique: true, default: 'default' },
    consultancyName: { type: String, required: true, default: 'NGOJankari' },
    tagline: {
      type: String,
      default: 'NGO Registration & Compliance Consultancy',
    },
    website: { type: String, default: 'https://ngojankari.in' },
    contactEmail: { type: String, required: true, default: 'sangeeta@ngojankari.in' },
    phone: { type: String, default: '+91 9826863307' },
    secondaryPhone: { type: String, default: '' },
    address: { type: String, default: 'Indore, Madhya Pradesh, India' },
    workingHours: { type: String, default: 'Mon–Sat, 10:00 AM – 6:30 PM IST' },
    mapUrl: { type: String, default: '' },
    timezone: { type: String, default: 'Asia/Kolkata' },
    defaultPriority: { type: String, enum: TASK_PRIORITIES, default: 'MEDIUM' },
    allowEmployeePickup: { type: Boolean, default: true },
    requireHandoverNote: { type: Boolean, default: true },
    allowEmployeeTransfer: { type: Boolean, default: true },
    requireAdminApprovalForCompletion: { type: Boolean, default: false },
    deadlineReminderHours: { type: Number, enum: [24, 48, 72], default: 24 },
    sessionTimeoutMinutes: { type: Number, enum: [30, 60, 240, 480], default: 480 },
    bankName: { type: String, default: '' },
    accountName: { type: String, default: '' },
    accountNumber: { type: String, default: '' },
    ifscCode: { type: String, default: '' },
    upiId: { type: String, default: '' },
    defaultQuoteNotes: {
      type: String,
      default: 'Thank you for considering our consultancy for your NGO compliance and registration needs.',
    },
    defaultQuoteTerms: {
      type: String,
      default:
        'The nature of services, deliverables, and timelines are specified in this proposal. Statutory / Government fees and challans are payable on an actual basis.',
    },
    defaultInvoiceTerms: {
      type: String,
      default:
        'Please settle balance fees on or before the due date via UPI or Bank Transfer. Mention the Invoice number in payment remarks.',
    },
  },
  { timestamps: true, collection: 'workspace_settings' }
);

export const WorkspaceSettings: Model<IWorkspaceSettings> =
  (mongoose.models.WorkspaceSettings as Model<IWorkspaceSettings>) ||
  mongoose.model<IWorkspaceSettings>('WorkspaceSettings', WorkspaceSettingsSchema);
