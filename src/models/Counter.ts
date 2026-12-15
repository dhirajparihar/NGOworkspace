import mongoose, { Schema, Model, ClientSession } from 'mongoose';

export interface ICounter {
  _id: string;
  seq: number;
}

const CounterSchema = new Schema<ICounter>(
  {
    _id: { type: String, required: true },
    seq: { type: Number, required: true, default: 0 },
  },
  { collection: 'counters' }
);

export const Counter: Model<ICounter> =
  (mongoose.models.Counter as Model<ICounter>) || mongoose.model<ICounter>('Counter', CounterSchema);

export async function getNextTaskCode(session?: ClientSession | null): Promise<string> {
  const updated = await Counter.findOneAndUpdate(
    { _id: 'task_code' },
    { $inc: { seq: 1 } },
    { upsert: true, new: true, session: session ?? undefined }
  );
  const num = String(updated.seq).padStart(3, '0');
  return `TSK-${num}`;
}

export async function getNextPaymentCode(session?: ClientSession | null): Promise<string> {
  const updated = await Counter.findOneAndUpdate(
    { _id: 'payment_code' },
    { $inc: { seq: 1 } },
    { upsert: true, new: true, session: session ?? undefined }
  );
  const num = String(100 + updated.seq).padStart(3, '0');
  return `INV-${num}`;
}

export async function getNextQuotationCode(session?: ClientSession | null): Promise<string> {
  const updated = await Counter.findOneAndUpdate(
    { _id: 'quotation_code' },
    { $inc: { seq: 1 } },
    { upsert: true, new: true, session: session ?? undefined }
  );
  const num = String(100 + updated.seq).padStart(3, '0');
  return `QT-${num}`;
}

export async function getNextReceiptCode(session?: ClientSession | null): Promise<string> {
  const updated = await Counter.findOneAndUpdate(
    { _id: 'receipt_code' },
    { $inc: { seq: 1 } },
    { upsert: true, new: true, session: session ?? undefined }
  );
  const num = String(100 + updated.seq).padStart(3, '0');
  return `RCP-${num}`;
}

export async function getNextLeadTodoCode(session?: ClientSession | null): Promise<string> {
  const updated = await Counter.findOneAndUpdate(
    { _id: 'lead_todo_code' },
    { $inc: { seq: 1 } },
    { upsert: true, new: true, session: session ?? undefined }
  );
  const num = String(100 + updated.seq).padStart(3, '0');
  return `TODO-${num}`;
}
