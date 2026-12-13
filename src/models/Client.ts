import { Schema, Document, Model } from 'mongoose';
import { compileModel } from '@/lib/db';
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

export interface IClientContactPhone {
  number: string;
  isCall: boolean;
  isWhatsApp: boolean;
}

export interface IClientContact {
  name: string;
  role: string;
  phones: IClientContactPhone[];
}

export interface IClient extends Document {
  name: string;
  clientType: ClientType;
  orgType?: OrgType | null;
  registrationNumber: string;
  organizationRegDate?: Date | null;
  leadFollowUpDate?: Date | null;
  contactPerson: string;
  phone: string;
  contacts: IClientContact[];
  email: string;
  city: string;
  credentialId: string;
  credentialPassword: string;
  credentials: IClientCredential[];
  notes: string;
  status: AccountStatus;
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

const ClientContactPhoneSchema = new Schema<IClientContactPhone>(
  {
    number: { type: String, trim: true, default: '' },
    isCall: { type: Boolean, default: true },
    isWhatsApp: { type: Boolean, default: true },
  },
  { _id: false }
);

const ClientContactSchema = new Schema<IClientContact>(
  {
    name: { type: String, trim: true, default: '' },
    role: { type: String, trim: true, default: '' },
    phones: { type: [ClientContactPhoneSchema], default: [] },
  },
  { _id: false }
);

const ClientSchema = new Schema<IClient>(
  {
    name: { type: String, required: true, trim: true },
    clientType: { type: String, enum: CLIENT_TYPES, required: true, default: 'CLIENT' },
    orgType: { type: String, enum: [...ORG_TYPES, null], default: null },
    registrationNumber: { type: String, trim: true, default: '' },
    organizationRegDate: { type: Date, default: null },
    leadFollowUpDate: { type: Date, default: null },
    contactPerson: { type: String, trim: true, default: '' },
    phone: { type: String, trim: true, default: '' },
    contacts: { type: [ClientContactSchema], default: [] },
    email: { type: String, trim: true, lowercase: true, default: '' },
    city: { type: String, trim: true, default: '' },
    credentialId: { type: String, trim: true, default: '' },
    credentialPassword: { type: String, default: '' },
    credentials: { type: [ClientCredentialSchema], default: [] },
    notes: { type: String, trim: true, default: '' },
    status: { type: String, enum: ACCOUNT_STATUSES, required: true, default: 'ACTIVE' },
    lastActivityAt: { type: Date, default: () => new Date() },
  },
  { timestamps: true, collection: 'clients' }
);

ClientSchema.index({ name: 1 });
ClientSchema.index({ orgType: 1, status: 1 });
ClientSchema.index({ clientType: 1, status: 1 });
ClientSchema.index({ city: 1 });
ClientSchema.index({ organizationRegDate: 1 });
ClientSchema.index({ phone: 1 });
ClientSchema.index({ 'contacts.phones.number': 1 });

export const Client: Model<IClient> = compileModel('Client', ClientSchema);
