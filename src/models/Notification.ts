import { Schema, Document, Types } from 'mongoose';
import { compileModel } from '@/lib/db';
import { NOTIFICATION_CATEGORIES, NotificationCategory } from './constants';

export interface INotification extends Document {
  userId: Types.ObjectId;
  category: NotificationCategory;
  title: string;
  body: string;
  taskId?: Types.ObjectId | null;
  taskCode?: string;
  clientId?: Types.ObjectId | null;
  isRead: boolean;
  createdAt: Date;
}

const NotificationSchema = new Schema<INotification>(
  {
    userId: { type: Schema.Types.ObjectId, ref: 'User', required: true },
    category: { type: String, enum: NOTIFICATION_CATEGORIES, required: true },
    title: { type: String, required: true },
    body: { type: String, required: true },
    taskId: { type: Schema.Types.ObjectId, ref: 'Task', default: null },
    taskCode: { type: String, default: '' },
    clientId: { type: Schema.Types.ObjectId, ref: 'Client', default: null },
    isRead: { type: Boolean, required: true, default: false },
  },
  { timestamps: { createdAt: true, updatedAt: false }, collection: 'notifications' }
);

NotificationSchema.index({ userId: 1, createdAt: -1 });
NotificationSchema.index({ userId: 1, isRead: 1, createdAt: -1 });
NotificationSchema.index({ userId: 1, taskId: 1, isRead: 1 });
NotificationSchema.index({ userId: 1, taskId: 1, category: 1, createdAt: -1 });
NotificationSchema.index({ userId: 1, clientId: 1, category: 1, createdAt: -1 });
NotificationSchema.index({ createdAt: 1 }, { expireAfterSeconds: 60 * 60 * 24 * 90 });

export const Notification = compileModel<INotification>('Notification', NotificationSchema);
