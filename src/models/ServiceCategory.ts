import { Schema, Document, Model } from 'mongoose';
import { compileModel } from '@/lib/db';
import { QUOTATION_FEE_TYPES, QuotationFeeType } from './constants';

export interface IServiceFeeItem {
  label: string;
  feeType: QuotationFeeType;
  amount: number;
}

export interface IServiceCategory extends Document {
  name: string;
  price?: number | null;
  feeStructure: IServiceFeeItem[];
  durationDays?: number | null;
  requiredDocuments: string[];
  defaultChecklistSteps: string[];
  sortOrder: number;
  isActive: boolean;
  createdAt: Date;
  updatedAt: Date;
}

const ServiceFeeItemSchema = new Schema<IServiceFeeItem>(
  {
    label: { type: String, required: true, trim: true },
    feeType: { type: String, enum: QUOTATION_FEE_TYPES, required: true, default: 'PROFESSIONAL' },
    amount: { type: Number, required: true, min: 0 },
  },
  { _id: false }
);

const ServiceCategorySchema = new Schema<IServiceCategory>(
  {
    name: { type: String, required: true, trim: true, unique: true },
    price: { type: Number, min: 0, default: null },
    feeStructure: { type: [ServiceFeeItemSchema], default: [] },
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
