import { Schema, Document, Model, Types } from 'mongoose';
import { compileModel } from '@/lib/db';

export interface IDocumentFile extends Document {
  taskId?: Types.ObjectId | null;
  clientId: Types.ObjectId;
  fileName: string;
  url: string;
  docType: string;
  uploadedByUserId?: Types.ObjectId | null;
  uploadedByLabel: string;
  createdAt: Date;
}

const DocumentFileSchema = new Schema<IDocumentFile>(
  {
    taskId: { type: Schema.Types.ObjectId, ref: 'Task', default: null },
    clientId: { type: Schema.Types.ObjectId, ref: 'Client', required: true },
    fileName: { type: String, required: true, trim: true },
    url: { type: String, required: true, trim: true },
    docType: { type: String, default: 'Document Link' },
    uploadedByUserId: { type: Schema.Types.ObjectId, ref: 'User', default: null },
    uploadedByLabel: { type: String, required: true },
  },
  { timestamps: { createdAt: true, updatedAt: false }, collection: 'documents' }
);

DocumentFileSchema.index({ taskId: 1, createdAt: -1 });
DocumentFileSchema.index({ clientId: 1, createdAt: -1 });

export const DocumentFile: Model<IDocumentFile> = compileModel(
  'DocumentFile',
  DocumentFileSchema
);
