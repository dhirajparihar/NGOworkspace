import mongoose, { Schema, Document, Model } from 'mongoose';
import {
  ACCOUNT_STATUSES,
  AccountStatus,
  CLIENT_TYPES,
  ClientType,
  ORG_TYPES,
  OrgType,
} from './constants';

export interface IClientCredential {
  portal: string;
  credentialId: string;
  credentialPassword: string;
}

export interface IClient extends Document {
  name: string;
  clientType: ClientType;
  orgType: OrgType;
  registrationNumber: string;
  organizationRegDate?: Date | null;
  leadFollowUpDate?: Date | null;
  contactPerson: string;
  phone: string;
  email: string;
  city: string;
  credentialId: string;
  credentialPassword: string;
  credentials: IClientCredential[];
  notes: string;
  status: AccountStatus;
  portalToken: string;
  portalEnabled: boolean;
  lastActivityAt?: Date | null;
  createdAt: Date;
  updatedAt: Date;
}

const ClientCredentialSchema = new Schema<IClientCredential>(
  {
    portal: { type: String, trim: true, default: 'Primary Portal' },
    credentialId: { type: String, trim: true, default: '' },
    credentialPassword: { type: String, default: '' },
  },
  { _id: false }
);

const ClientSchema = new Schema<IClient>(
  {
    name: { type: String, required: true, trim: true },
    clientType: { type: String, enum: CLIENT_TYPES, required: true, default: 'CLIENT' },
    orgType: { type: String, enum: ORG_TYPES, required: true, default: 'TRUST' },
    registrationNumber: { type: String, trim: true, default: '' },
    organizationRegDate: { type: Date, default: null },
    leadFollowUpDate: { type: Date, default: null },
    contactPerson: { type: String, trim: true, default: '' },
    phone: { type: String, trim: true, default: '' },
    email: { type: String, trim: true, lowercase: true, default: '' },
    city: { type: String, trim: true, default: '' },
    credentialId: { type: String, trim: true, default: '' },
    credentialPassword: { type: String, default: '' },
    credentials: { type: [ClientCredentialSchema], default: [] },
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
ClientSchema.index({ clientType: 1, status: 1 });
ClientSchema.index({ city: 1 });
ClientSchema.index({ organizationRegDate: 1 });
ClientSchema.index({ portalToken: 1 }, { unique: true });

export const Client: Model<IClient> =
  (mongoose.models.Client as Model<IClient>) || mongoose.model<IClient>('Client', ClientSchema);
