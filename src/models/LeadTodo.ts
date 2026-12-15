import { Schema, Document, Model, Types } from 'mongoose';
import { compileModel } from '@/lib/db';

export interface ILeadTodo extends Document {
  code: string;
  clientId: Types.ObjectId;
  title: string;
  isDone: boolean;
  dueDate?: Date | null;
  assignedToId?: Types.ObjectId | null;
  createdById: Types.ObjectId;
  completedAt?: Date | null;
  completedById?: Types.ObjectId | null;
  createdAt: Date;
  updatedAt: Date;
}

const LeadTodoSchema = new Schema<ILeadTodo>(
  {
    code: { type: String, required: true, unique: true, trim: true },
    clientId: { type: Schema.Types.ObjectId, ref: 'Client', required: true },
    title: { type: String, required: true, trim: true },
    isDone: { type: Boolean, required: true, default: false },
    dueDate: { type: Date, default: null },
    assignedToId: { type: Schema.Types.ObjectId, ref: 'User', default: null },
    createdById: { type: Schema.Types.ObjectId, ref: 'User', required: true },
    completedAt: { type: Date, default: null },
    completedById: { type: Schema.Types.ObjectId, ref: 'User', default: null },
  },
  { timestamps: true, collection: 'lead_todos' }
);

LeadTodoSchema.index({ clientId: 1, isDone: 1, createdAt: -1 });
LeadTodoSchema.index({ isDone: 1, dueDate: 1 });
LeadTodoSchema.index({ assignedToId: 1, isDone: 1, dueDate: 1 });

export const LeadTodo: Model<ILeadTodo> = compileModel<ILeadTodo>('LeadTodo', LeadTodoSchema);
