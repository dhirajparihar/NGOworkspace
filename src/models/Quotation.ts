import { Schema, Document, Types } from 'mongoose';
import { compileModel } from '@/lib/db';
import {
  QUOTATION_FEE_TYPES,
  QUOTATION_STATUSES,
  QuotationFeeType,
  QuotationStatus,
} from './constants';

export interface IQuotationLineItem {
  _id?: Types.ObjectId;
  serviceCategoryId?: Types.ObjectId | null;
  title: string;
  description: string;
  feeType: QuotationFeeType;
  qty: number;
  rate: number;
  amount: number;
}

export interface IQuotation extends Document {
  code: string;
  clientId: Types.ObjectId;
  title: string;
  status: QuotationStatus;
  issueDate: Date;
  validUntil: Date | null;
  lineItems: IQuotationLineItem[];
  subtotal: number;
  discount: number;
  totalAmount: number;
  includedRequiredDocs: string[];
  notes: string;
  termsAndConditions: string;
  convertedPaymentId: Types.ObjectId | null;
  convertedTaskIds: Types.ObjectId[];
  convertedAt: Date | null;
  createdById: Types.ObjectId;
  createdByName: string;
  lastUpdatedById: Types.ObjectId;
  createdAt: Date;
  updatedAt: Date;
}

const QuotationLineItemSchema = new Schema<IQuotationLineItem>(
  {
    serviceCategoryId: { type: Schema.Types.ObjectId, ref: 'ServiceCategory', default: null },
    title: { type: String, required: true, trim: true },
    description: { type: String, trim: true, default: '' },
    feeType: {
      type: String,
      enum: QUOTATION_FEE_TYPES,
      required: true,
      default: 'PROFESSIONAL',
    },
    qty: { type: Number, required: true, min: 1, default: 1 },
    rate: { type: Number, required: true, min: 0 },
    amount: { type: Number, required: true, min: 0 },
  },
  { _id: true }
);

const QuotationSchema = new Schema<IQuotation>(
  {
    code: { type: String, required: true, unique: true, trim: true },
    clientId: { type: Schema.Types.ObjectId, ref: 'Client', required: true, index: true },
    title: { type: String, required: true, trim: true },
    status: {
      type: String,
      enum: QUOTATION_STATUSES,
      required: true,
      default: 'DRAFT',
      index: true,
    },
    issueDate: { type: Date, required: true, default: Date.now },
    validUntil: { type: Date, default: null, index: true },
    lineItems: { type: [QuotationLineItemSchema], default: [] },
    subtotal: { type: Number, required: true, min: 0 },
    discount: { type: Number, required: true, min: 0, default: 0 },
    totalAmount: { type: Number, required: true, min: 0 },
    includedRequiredDocs: { type: [String], default: [] },
    notes: { type: String, trim: true, default: '' },
    termsAndConditions: { type: String, trim: true, default: '' },
    convertedPaymentId: { type: Schema.Types.ObjectId, ref: 'PaymentRecord', default: null },
    convertedTaskIds: [{ type: Schema.Types.ObjectId, ref: 'Task' }],
    convertedAt: { type: Date, default: null },
    createdById: { type: Schema.Types.ObjectId, ref: 'User', required: true },
    createdByName: { type: String, required: true, trim: true },
    lastUpdatedById: { type: Schema.Types.ObjectId, ref: 'User', required: true },
  },
  { timestamps: true, collection: 'quotations' }
);

QuotationSchema.index({ clientId: 1, createdAt: -1 });
QuotationSchema.index({ createdAt: -1 });
QuotationSchema.index({ status: 1, validUntil: 1 });

export const Quotation = compileModel<IQuotation>('Quotation', QuotationSchema);
