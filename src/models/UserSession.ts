import mongoose, { Schema, Document, Model, Types } from 'mongoose';

export interface IUserSession extends Document {
  userId: Types.ObjectId;
  tokenHash: string;
  userAgent: string;
  ipAddress: string;
  deviceLabel: string;
  rememberMe: boolean;
  expiresAt: Date;
  lastSeenAt: Date;
  revokedAt?: Date | null;
  createdAt: Date;
}

const UserSessionSchema = new Schema<IUserSession>(
  {
    userId: { type: Schema.Types.ObjectId, ref: 'User', required: true },
    tokenHash: { type: String, required: true, unique: true },
    userAgent: { type: String, default: 'Unknown browser' },
    ipAddress: { type: String, default: '127.0.0.1' },
    deviceLabel: { type: String, default: 'Web Session' },
    rememberMe: { type: Boolean, default: false },
    expiresAt: { type: Date, required: true },
    lastSeenAt: { type: Date, required: true, default: () => new Date() },
    revokedAt: { type: Date, default: null },
  },
  { timestamps: { createdAt: true, updatedAt: false }, collection: 'user_sessions' }
);

UserSessionSchema.index({ userId: 1, revokedAt: 1 });
UserSessionSchema.index({ expiresAt: 1 }, { expireAfterSeconds: 0 });

export const UserSession: Model<IUserSession> =
  (mongoose.models.UserSession as Model<IUserSession>) ||
  mongoose.model<IUserSession>('UserSession', UserSessionSchema);
