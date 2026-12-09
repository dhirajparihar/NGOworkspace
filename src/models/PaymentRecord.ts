import { Schema, Document, Types } from 'mongoose';
import { compileModel } from '@/lib/db';
import {
  PAYMENT_MODES,
  PAYMENT_STATUSES,
  PaymentMode,
  PaymentStatus,
  QUOTATION_FEE_TYPES,
  QuotationFeeType,
} from './constants';

export interface IPaymentLineItem {
  _id?: Types.ObjectId;
  title: string;
  description: string;
  feeType: QuotationFeeType;
  qty: number;
  rate: number;
  amount: number;
}

export interface IPaymentInstallment {
  _id: Types.ObjectId;
  receiptNo?: string;
  amount: number;
  mode: PaymentMode;
  reference: string;
  paidAt: Date;
  note: string;
  recordedById: Types.ObjectId;
  recordedByName: string;
}

export interface IPaymentRecord extends Document {
  code: string;
  clientId: Types.ObjectId;
  taskId: Types.ObjectId | null;
  quotationId: Types.ObjectId | null;
  title: string;
  lineItems: IPaymentLineItem[];
  discount: number;
  billedAmount: number;
  paidAmount: number;
  status: PaymentStatus;
  dueDate: Date | null;
  notes: string;
  installments: IPaymentInstallment[];
  createdById: Types.ObjectId;
  createdByName: string;
  lastUpdatedById: Types.ObjectId;
  createdAt: Date;
  updatedAt: Date;
}

const PaymentLineItemSchema = new Schema<IPaymentLineItem>(
  {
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

const PaymentInstallmentSchema = new Schema<IPaymentInstallment>(
  {
    receiptNo: { type: String, trim: true, default: '' },
    amount: { type: Number, required: true, min: 1 },
    mode: { type: String, enum: PAYMENT_MODES, required: true },
    reference: { type: String, trim: true, default: '' },
    paidAt: { type: Date, required: true },
    note: { type: String, trim: true, default: '' },
    recordedById: { type: Schema.Types.ObjectId, ref: 'User', required: true },
    recordedByName: { type: String, required: true, trim: true },
  },
  { _id: true }
);

const PaymentRecordSchema = new Schema<IPaymentRecord>(
  {
    code: { type: String, required: true, unique: true, trim: true },
    clientId: { type: Schema.Types.ObjectId, ref: 'Client', required: true, index: true },
    taskId: { type: Schema.Types.ObjectId, ref: 'Task', default: null, index: true },
    quotationId: { type: Schema.Types.ObjectId, ref: 'Quotation', default: null, index: true },
    title: { type: String, required: true, trim: true },
    lineItems: { type: [PaymentLineItemSchema], default: [] },
    discount: { type: Number, required: true, min: 0, default: 0 },
    billedAmount: { type: Number, required: true, min: 0 },
    paidAmount: { type: Number, required: true, min: 0, default: 0 },
    status: {
      type: String,
      enum: PAYMENT_STATUSES,
      required: true,
      default: 'UNPAID',
      index: true,
    },
    dueDate: { type: Date, default: null, index: true },
    notes: { type: String, trim: true, default: '' },
    installments: { type: [PaymentInstallmentSchema], default: [] },
    createdById: { type: Schema.Types.ObjectId, ref: 'User', required: true },
    createdByName: { type: String, required: true, trim: true },
    lastUpdatedById: { type: Schema.Types.ObjectId, ref: 'User', required: true },
  },
  { timestamps: true }
);

PaymentRecordSchema.index({ clientId: 1, status: 1 });
PaymentRecordSchema.index({ clientId: 1, createdAt: -1 });
PaymentRecordSchema.index({ taskId: 1, createdAt: -1 });
PaymentRecordSchema.index({ status: 1, dueDate: 1 });
PaymentRecordSchema.index({ createdAt: -1 });

export const PaymentRecord = compileModel<IPaymentRecord>('PaymentRecord', PaymentRecordSchema);
