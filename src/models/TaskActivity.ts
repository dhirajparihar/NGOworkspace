import { Schema, Document, Types } from 'mongoose';
import { compileModel } from '@/lib/db';
import { TASK_ACTION_TYPES, TaskActionType } from './constants';

export interface ITaskActivity extends Document {
  taskId: Types.ObjectId;
  actorId?: Types.ObjectId | null;
  actorName: string;
  actorRoleSnapshot: 'Current Owner' | 'Previous Contributor' | 'Admin' | 'Client Portal';
  actionType: TaskActionType;
  note: string;
  metadata?: Record<string, unknown>;
  createdAt: Date;
}

const TaskActivitySchema = new Schema<ITaskActivity>(
  {
    taskId: { type: Schema.Types.ObjectId, ref: 'Task', required: true },
    actorId: { type: Schema.Types.ObjectId, ref: 'User', default: null },
    actorName: { type: String, required: true },
    actorRoleSnapshot: {
      type: String,
      enum: ['Current Owner', 'Previous Contributor', 'Admin', 'Client Portal'],
      required: true,
    },
    actionType: { type: String, enum: TASK_ACTION_TYPES, required: true },
    note: { type: String, default: '' },
    metadata: { type: Schema.Types.Mixed, default: {} },
  },
  { timestamps: { createdAt: true, updatedAt: false }, collection: 'task_activities' }
);

TaskActivitySchema.index({ taskId: 1, createdAt: -1 });
TaskActivitySchema.index({ actorId: 1, actionType: 1, createdAt: -1 });
TaskActivitySchema.index({ actionType: 1, createdAt: -1 });
TaskActivitySchema.index({ createdAt: -1 });

export const TaskActivity = compileModel<ITaskActivity>('TaskActivity', TaskActivitySchema);
