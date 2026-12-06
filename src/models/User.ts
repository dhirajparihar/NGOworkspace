import { Schema, Document } from 'mongoose';
import { compileModel } from '@/lib/db';
import { ACCOUNT_STATUSES, AccountStatus, USER_ROLES, UserRole } from './constants';

export interface IUser extends Document {
  name: string;
  email: string;
  phone?: string;
  title: string;
  role: UserRole;
  status: AccountStatus;
  passwordHash: string;
  mustChangePassword: boolean;
  lastActivityAt?: Date;
  passwordUpdatedAt: Date;
  notificationPrefs: {
    onAssigned: boolean;
    onDeadline: boolean;
    onPoolRelease: boolean;
  };
  createdAt: Date;
  updatedAt: Date;
}

const UserSchema = new Schema<IUser>(
  {
    name: { type: String, required: true, trim: true },
    email: { type: String, required: true, trim: true, lowercase: true, unique: true },
    phone: { type: String, trim: true, default: '' },
    title: { type: String, trim: true, default: 'Compliance Consultant' },
    role: { type: String, enum: USER_ROLES, required: true, default: 'EMPLOYEE' },
    status: { type: String, enum: ACCOUNT_STATUSES, required: true, default: 'ACTIVE' },
    passwordHash: { type: String, required: true },
    mustChangePassword: { type: Boolean, required: true, default: false },
    lastActivityAt: { type: Date, default: null },
    passwordUpdatedAt: { type: Date, default: () => new Date() },
    notificationPrefs: {
      onAssigned: { type: Boolean, default: true },
      onDeadline: { type: Boolean, default: true },
      onPoolRelease: { type: Boolean, default: false },
    },
  },
  { timestamps: true, collection: 'users' }
);

UserSchema.index({ role: 1, status: 1 });
UserSchema.index({ status: 1, name: 1 });

export const User = compileModel<IUser>('User', UserSchema);
