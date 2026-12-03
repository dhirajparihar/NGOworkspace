import mongoose, { Schema, Document, Model, Types } from 'mongoose';
import {
  RECURRENCE_CADENCES,
  RecurrenceCadence,
  TASK_PRIORITIES,
  TaskPriority,
} from './constants';

export interface IRecurringComplianceRule extends Document {
  name: string;
  clientId?: Types.ObjectId | null;
  serviceCategoryId: Types.ObjectId;
  cadence: RecurrenceCadence;
  leadTimeDays: number;
  defaultOwnerId?: Types.ObjectId | null;
  priority: TaskPriority;
  checklistTemplate: string[];
  nextSpawnAt: Date;
  isActive: boolean;
  createdAt: Date;
  updatedAt: Date;
}

const RecurringComplianceRuleSchema = new Schema<IRecurringComplianceRule>(
  {
    name: { type: String, required: true, trim: true },
    clientId: { type: Schema.Types.ObjectId, ref: 'Client', default: null },
    serviceCategoryId: { type: Schema.Types.ObjectId, ref: 'ServiceCategory', required: true },
    cadence: { type: String, enum: RECURRENCE_CADENCES, required: true },
    leadTimeDays: { type: Number, required: true, min: 1, max: 90, default: 14 },
    defaultOwnerId: { type: Schema.Types.ObjectId, ref: 'User', default: null },
    priority: { type: String, enum: TASK_PRIORITIES, required: true, default: 'HIGH' },
    checklistTemplate: { type: [String], default: [] },
    nextSpawnAt: { type: Date, required: true },
    isActive: { type: Boolean, required: true, default: true },
  },
  { timestamps: true, collection: 'recurring_compliance_rules' }
);

RecurringComplianceRuleSchema.index({ isActive: 1, nextSpawnAt: 1 });

export const RecurringComplianceRule: Model<IRecurringComplianceRule> =
  (mongoose.models.RecurringComplianceRule as Model<IRecurringComplianceRule>) ||
  mongoose.model<IRecurringComplianceRule>(
    'RecurringComplianceRule',
    RecurringComplianceRuleSchema
  );

export interface IRecurringSpawnLog extends Document {
  ruleId: Types.ObjectId;
  periodKey: string;
  taskId: Types.ObjectId;
  spawnedAt: Date;
}

const RecurringSpawnLogSchema = new Schema<IRecurringSpawnLog>(
  {
    ruleId: { type: Schema.Types.ObjectId, ref: 'RecurringComplianceRule', required: true },
    periodKey: { type: String, required: true },
    taskId: { type: Schema.Types.ObjectId, ref: 'Task', required: true },
    spawnedAt: { type: Date, required: true, default: () => new Date() },
  },
  { collection: 'recurring_spawn_logs' }
);

RecurringSpawnLogSchema.index({ ruleId: 1, periodKey: 1 }, { unique: true });

export const RecurringSpawnLog: Model<IRecurringSpawnLog> =
  (mongoose.models.RecurringSpawnLog as Model<IRecurringSpawnLog>) ||
  mongoose.model<IRecurringSpawnLog>('RecurringSpawnLog', RecurringSpawnLogSchema);
