import mongoose, { Schema, Document, Model, Types } from 'mongoose';

export interface IDocumentFile extends Document {
  taskId: Types.ObjectId;
  clientId: Types.ObjectId;
  fileName: string;
  mimeType: string;
  sizeBytes: number;
  storageProvider: 'gridfs' | 'local' | 's3';
  storageKey: string;
  docType: string;
  uploadedByUserId?: Types.ObjectId | null;
  uploadedByLabel: string;
  uploadedViaPortal: boolean;
  createdAt: Date;
}

const DocumentFileSchema = new Schema<IDocumentFile>(
  {
    taskId: { type: Schema.Types.ObjectId, ref: 'Task', required: true },
    clientId: { type: Schema.Types.ObjectId, ref: 'Client', required: true },
    fileName: { type: String, required: true, trim: true },
    mimeType: { type: String, required: true },
    sizeBytes: { type: Number, required: true },
    storageProvider: { type: String, enum: ['gridfs', 'local', 's3'], required: true },
    storageKey: { type: String, required: true },
    docType: { type: String, default: 'Compliance Document' },
    uploadedByUserId: { type: Schema.Types.ObjectId, ref: 'User', default: null },
    uploadedByLabel: { type: String, required: true },
    uploadedViaPortal: { type: Boolean, required: true, default: false },
  },
  { timestamps: { createdAt: true, updatedAt: false }, collection: 'documents' }
);

DocumentFileSchema.index({ taskId: 1, createdAt: -1 });
DocumentFileSchema.index({ clientId: 1, createdAt: -1 });

export const DocumentFile: Model<IDocumentFile> =
  (mongoose.models.DocumentFile as Model<IDocumentFile>) ||
  mongoose.model<IDocumentFile>('DocumentFile', DocumentFileSchema);
