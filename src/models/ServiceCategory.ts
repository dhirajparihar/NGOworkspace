import mongoose, { Schema, Document, Model } from 'mongoose';

export interface IServiceCategory extends Document {
  name: string;
  sortOrder: number;
  isActive: boolean;
  defaultChecklistSteps: string[];
  createdAt: Date;
  updatedAt: Date;
}

const ServiceCategorySchema = new Schema<IServiceCategory>(
  {
    name: { type: String, required: true, trim: true, unique: true },
    sortOrder: { type: Number, required: true, default: 0 },
    isActive: { type: Boolean, required: true, default: true },
    defaultChecklistSteps: { type: [String], default: [] },
  },
  { timestamps: true, collection: 'service_categories' }
);

ServiceCategorySchema.index({ isActive: 1, sortOrder: 1 });

export const ServiceCategory: Model<IServiceCategory> =
  (mongoose.models.ServiceCategory as Model<IServiceCategory>) ||
  mongoose.model<IServiceCategory>('ServiceCategory', ServiceCategorySchema);
