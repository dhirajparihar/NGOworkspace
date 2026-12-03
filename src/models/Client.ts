import mongoose, { Schema, Document, Model } from 'mongoose';
import { ACCOUNT_STATUSES, AccountStatus, ORG_TYPES, OrgType } from './constants';

export interface IClient extends Document {
  name: string;
  orgType: OrgType;
  registrationNumber: string;
  contactPerson: string;
  phone: string;
  email: string;
  address: string;
  notes: string;
  status: AccountStatus;
  portalToken: string;
  portalEnabled: boolean;
  lastActivityAt?: Date | null;
  createdAt: Date;
  updatedAt: Date;
}

const ClientSchema = new Schema<IClient>(
  {
    name: { type: String, required: true, trim: true },
    orgType: { type: String, enum: ORG_TYPES, required: true, default: 'TRUST' },
    registrationNumber: { type: String, trim: true, default: '' },
    contactPerson: { type: String, trim: true, default: '' },
    phone: { type: String, trim: true, default: '' },
    email: { type: String, trim: true, lowercase: true, default: '' },
    address: { type: String, trim: true, default: '' },
    notes: { type: String, trim: true, default: '' },
    status: { type: String, enum: ACCOUNT_STATUSES, required: true, default: 'ACTIVE' },
    portalToken: { type: String, required: true },
    portalEnabled: { type: Boolean, required: true, default: true },
    lastActivityAt: { type: Date, default: () => new Date() },
  },
  { timestamps: true, collection: 'clients' }
);

ClientSchema.index({ name: 1 });
ClientSchema.index({ orgType: 1, status: 1 });
ClientSchema.index({ portalToken: 1 }, { unique: true });

export const Client: Model<IClient> =
  (mongoose.models.Client as Model<IClient>) || mongoose.model<IClient>('Client', ClientSchema);
