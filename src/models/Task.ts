import { Schema, Document, Types } from 'mongoose';
import { compileModel } from '@/lib/db';
import {
  TASK_PRIORITIES,
  TASK_STATUSES,
  TaskPriority,
  TaskStatus,
} from './constants';

export interface ITaskChecklistItem {
  _id: Types.ObjectId;
  label: string;
  sortOrder: number;
  isVerified: boolean;
  verifiedById?: Types.ObjectId | null;
  verifiedByName?: string | null;
  verifiedAt?: Date | null;
}

export interface ILatestHandoverNote {
  authorId: Types.ObjectId;
  authorName: string;
  note: string;
  releasedAt: Date;
}

export interface ITask extends Document {
  code: string;
  title: string;
  description: string;
  clientId: Types.ObjectId;
  serviceCategoryId: Types.ObjectId;
  createdById: Types.ObjectId;
  currentOwnerId: Types.ObjectId | null;
  contributorIds: Types.ObjectId[];
  status: TaskStatus;
  priority: TaskPriority;
  progressPercent: number;
  dueDate: Date;
  completedAt?: Date | null;
  lastUpdatedById: Types.ObjectId;
  lastUpdatedAt: Date;
  latestProgressNote?: string;
  latestHandoverNote?: ILatestHandoverNote | null;
  checklist: ITaskChecklistItem[];
  recurringRuleId?: Types.ObjectId | null;
  version: number;
  createdAt: Date;
  updatedAt: Date;
}

const TaskChecklistItemSchema = new Schema<ITaskChecklistItem>(
  {
    label: { type: String, required: true, trim: true },
    sortOrder: { type: Number, required: true, default: 0 },
    isVerified: { type: Boolean, required: true, default: false },
    verifiedById: { type: Schema.Types.ObjectId, ref: 'User', default: null },
    verifiedByName: { type: String, default: null },
    verifiedAt: { type: Date, default: null },
  },
  { _id: true }
);

const LatestHandoverNoteSchema = new Schema<ILatestHandoverNote>(
  {
    authorId: { type: Schema.Types.ObjectId, ref: 'User', required: true },
    authorName: { type: String, required: true },
    note: { type: String, required: true },
    releasedAt: { type: Date, required: true },
  },
  { _id: false }
);

const TaskSchema = new Schema<ITask>(
  {
    code: { type: String, required: true, unique: true, trim: true },
    title: { type: String, required: true, trim: true },
    description: { type: String, default: '' },
    clientId: { type: Schema.Types.ObjectId, ref: 'Client', required: true },
    serviceCategoryId: { type: Schema.Types.ObjectId, ref: 'ServiceCategory', required: true },
    createdById: { type: Schema.Types.ObjectId, ref: 'User', required: true },
    currentOwnerId: { type: Schema.Types.ObjectId, ref: 'User', default: null },
    contributorIds: [{ type: Schema.Types.ObjectId, ref: 'User' }],
    status: { type: String, enum: TASK_STATUSES, required: true, default: 'AVAILABLE' },
    priority: { type: String, enum: TASK_PRIORITIES, required: true, default: 'MEDIUM' },
    progressPercent: { type: Number, min: 0, max: 100, default: 0 },
    dueDate: { type: Date, required: true },
    completedAt: { type: Date, default: null },
    lastUpdatedById: { type: Schema.Types.ObjectId, ref: 'User', required: true },
    lastUpdatedAt: { type: Date, required: true, default: () => new Date() },
    latestProgressNote: { type: String, default: '' },
    latestHandoverNote: { type: LatestHandoverNoteSchema, default: null },
    checklist: { type: [TaskChecklistItemSchema], default: [] },
    recurringRuleId: { type: Schema.Types.ObjectId, ref: 'RecurringComplianceRule', default: null },
    version: { type: Number, required: true, default: 1 },
  },
  { timestamps: true, collection: 'tasks' }
);

TaskSchema.index({ status: 1, dueDate: 1 });
TaskSchema.index({ status: 1, lastUpdatedAt: -1 });
TaskSchema.index({ status: 1, completedAt: -1 });
TaskSchema.index({ currentOwnerId: 1, status: 1, dueDate: 1 });
TaskSchema.index({ currentOwnerId: 1, status: 1, completedAt: -1 });
TaskSchema.index({ clientId: 1, status: 1 });
TaskSchema.index({ contributorIds: 1, status: 1 });
TaskSchema.index({ serviceCategoryId: 1 });

export const Task = compileModel<ITask>('Task', TaskSchema);
