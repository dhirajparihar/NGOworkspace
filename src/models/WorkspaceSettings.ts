import mongoose, { Schema, Document, Model } from 'mongoose';
import { TASK_PRIORITIES, TaskPriority } from './constants';

export interface IWorkspaceSettings extends Document {
  key: string;
  consultancyName: string;
  contactEmail: string;
  phone: string;
  address: string;
  timezone: string;
  defaultPriority: TaskPriority;
  allowEmployeePickup: boolean;
  requireHandoverNote: boolean;
  allowEmployeeTransfer: boolean;
  requireAdminApprovalForCompletion: boolean;
  deadlineReminderHours: 24 | 48 | 72;
  sessionTimeoutMinutes: 30 | 60 | 240 | 480;
  updatedAt: Date;
}

const WorkspaceSettingsSchema = new Schema<IWorkspaceSettings>(
  {
    key: { type: String, required: true, unique: true, default: 'default' },
    consultancyName: { type: String, required: true, default: 'NGO Workspace Advisory' },
    contactEmail: { type: String, required: true, default: 'operations@ngoworkspace.org' },
    phone: { type: String, default: '+91 22 4890 1200' },
    address: { type: String, default: '402 Civic Chambers, Nariman Point, Mumbai 400021' },
    timezone: { type: String, default: 'Asia/Kolkata' },
    defaultPriority: { type: String, enum: TASK_PRIORITIES, default: 'MEDIUM' },
    allowEmployeePickup: { type: Boolean, default: true },
    requireHandoverNote: { type: Boolean, default: true },
    allowEmployeeTransfer: { type: Boolean, default: true },
    requireAdminApprovalForCompletion: { type: Boolean, default: false },
    deadlineReminderHours: { type: Number, enum: [24, 48, 72], default: 24 },
    sessionTimeoutMinutes: { type: Number, enum: [30, 60, 240, 480], default: 60 },
  },
  { timestamps: true, collection: 'workspace_settings' }
);

export const WorkspaceSettings: Model<IWorkspaceSettings> =
  (mongoose.models.WorkspaceSettings as Model<IWorkspaceSettings>) ||
  mongoose.model<IWorkspaceSettings>('WorkspaceSettings', WorkspaceSettingsSchema);
