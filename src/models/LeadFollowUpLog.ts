import { Schema, Document, Model, Types } from 'mongoose';
import { compileModel } from '@/lib/db';
import {
  FOLLOWUP_CHANNELS,
  FollowUpChannel,
  FOLLOWUP_OUTCOMES,
  FollowUpOutcome,
} from './constants';

export interface ILeadFollowUpLog extends Document {
  clientId: Types.ObjectId;
  channel: FollowUpChannel;
  outcome: FollowUpOutcome;
  note: string;
  nextFollowUpDate?: Date | null;
  loggedById: Types.ObjectId;
  loggedByName: string;
  createdAt: Date;
  updatedAt: Date;
}

const LeadFollowUpLogSchema = new Schema<ILeadFollowUpLog>(
  {
    clientId: { type: Schema.Types.ObjectId, ref: 'Client', required: true },
    channel: { type: String, enum: FOLLOWUP_CHANNELS, required: true, default: 'CALL' },
    outcome: { type: String, enum: FOLLOWUP_OUTCOMES, required: true, default: 'CONNECTED' },
    note: { type: String, trim: true, default: '' },
    nextFollowUpDate: { type: Date, default: null },
    loggedById: { type: Schema.Types.ObjectId, ref: 'User', required: true },
    loggedByName: { type: String, required: true, trim: true },
  },
  { timestamps: true, collection: 'lead_followup_logs' }
);

LeadFollowUpLogSchema.index({ clientId: 1, createdAt: -1 });

export const LeadFollowUpLog: Model<ILeadFollowUpLog> = compileModel<ILeadFollowUpLog>(
  'LeadFollowUpLog',
  LeadFollowUpLogSchema
);
