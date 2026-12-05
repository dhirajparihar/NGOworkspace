import { Schema, Document, Model } from 'mongoose';
import { compileModel } from '@/lib/db';

export interface IServiceCategory extends Document {
  name: string;
  price?: number | null;
  durationDays?: number | null;
  requiredDocuments: string[];
  defaultChecklistSteps: string[];
  sortOrder: number;
  isActive: boolean;
  createdAt: Date;
  updatedAt: Date;
}

const ServiceCategorySchema = new Schema<IServiceCategory>(
  {
    name: { type: String, required: true, trim: true, unique: true },
    price: { type: Number, min: 0, default: null },
    durationDays: { type: Number, min: 1, default: null },
    requiredDocuments: { type: [String], default: [] },
    defaultChecklistSteps: { type: [String], default: [] },
    sortOrder: { type: Number, required: true, default: 0 },
    isActive: { type: Boolean, required: true, default: true },
  },
  { timestamps: true, collection: 'service_categories' }
);

ServiceCategorySchema.index({ isActive: 1, sortOrder: 1 });

export const ServiceCategory: Model<IServiceCategory> = compileModel(
  'ServiceCategory',
  ServiceCategorySchema
);
