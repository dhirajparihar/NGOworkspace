import { Types } from 'mongoose';
import { connectDB, withTransaction } from '@/lib/db';
import {
  Client,
  ClientType,
  getNextPaymentCode,
  getNextReceiptCode,
  OrgType,
  PaymentMode,
  PaymentRecord,
  PaymentStatus,
  QuotationFeeType,
  Task,
} from '@/models';
import { ApiError } from '@/lib/auth/api-guard';
import { AuthUserDTO } from '@/lib/auth/session';
import { getBillingProfile } from '@/lib/billing/billing-profile';
import {
  computePaymentKpis,
  computePaymentStatus,
  filterAndSortPayments,
  isPaymentOverdue,
  PaymentFilterParams,
  PaymentInstallmentDTO,
  PaymentLineItemDTO,
  PaymentRecordDTO,
  PaymentScopeFilter,
  PaymentSortOption,
  PaymentSummaryKPI,
} from '@/lib/payments/payment-helpers';

export type {
  PaymentFilterParams,
  PaymentInstallmentDTO,
  PaymentRecordDTO,
  PaymentScopeFilter,
  PaymentSortOption,
  PaymentSummaryKPI,
};
export { computePaymentKpis, computePaymentStatus, filterAndSortPayments, isPaymentOverdue };

function parseOptionalDate(value: string | null | undefined, fieldLabel: string): Date | null {
  if (!value) return null;
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) {
    throw new ApiError(400, 'INVALID_DATE', `Invalid ${fieldLabel}.`);
  }
  return d;
}

function parseRequiredDate(value: string, fieldLabel: string): Date {
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) {
    throw new ApiError(400, 'INVALID_DATE', `Invalid ${fieldLabel}.`);
  }
  return d;
}

interface PopulatedClientRef {
  _id: Types.ObjectId;
  name?: string;
  phone?: string;
  clientType?: ClientType;
  orgType?: OrgType;
  registrationNumber?: string;
  contactPerson?: string;
  email?: string;
  city?: string;
}

const CLIENT_POPULATE_FIELDS =
  'name clientType phone orgType registrationNumber contactPerson email city';

interface PopulatedTaskRef {
  _id: Types.ObjectId;
  code?: string;
  title?: string;
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any
export function mapPaymentDocToDTO(doc: any): PaymentRecordDTO {
  const clientObj =
    doc.clientId && typeof doc.clientId === 'object' && 'name' in doc.clientId
      ? (doc.clientId as PopulatedClientRef)
      : null;
  const taskObj =
    doc.taskId && typeof doc.taskId === 'object' && 'code' in doc.taskId
      ? (doc.taskId as PopulatedTaskRef)
      : null;

  const clientId = clientObj ? String(clientObj._id) : String(doc.clientId);
  const taskId = taskObj ? String(taskObj._id) : doc.taskId ? String(doc.taskId) : null;

  const billedAmount = Number(doc.billedAmount ?? 0);
  const paidAmount = Number(doc.paidAmount ?? 0);
  const status = doc.status as PaymentStatus;
  const balanceAmount = status === 'WAIVED' ? 0 : Math.max(0, billedAmount - paidAmount);

  const installments: PaymentInstallmentDTO[] = Array.isArray(doc.installments)
    ? [...doc.installments]
        .sort((a, b) => new Date(b.paidAt).getTime() - new Date(a.paidAt).getTime())
        .map((inst, idx, arr) => ({
          id: String(inst._id),
          receiptNo: inst.receiptNo || `RCP-${doc.code}-${arr.length - idx}`,
          amount: Number(inst.amount),
          mode: inst.mode as PaymentMode,
          reference: inst.reference || '',
          paidAt: new Date(inst.paidAt).toISOString(),
          note: inst.note || '',
          recordedById: String(inst.recordedById),
          recordedByName: inst.recordedByName || 'Team Member',
        }))
    : [];

  const lineItems: PaymentLineItemDTO[] = Array.isArray(doc.lineItems)
    ? doc.lineItems.map(
        (li: {
          _id?: unknown;
          title?: string;
          description?: string;
          feeType?: QuotationFeeType;
          qty?: number;
          rate?: number;
          amount?: number;
        }) => ({
          id: li._id ? String(li._id) : undefined,
          title: li.title || '',
          description: li.description || '',
          feeType: (li.feeType as QuotationFeeType) || 'PROFESSIONAL',
          qty: Number(li.qty ?? 1),
          rate: Number(li.rate ?? 0),
          amount: Number(li.amount ?? 0),
        })
      )
    : [];

  const lastPaidAt = installments.length > 0 ? installments[0].paidAt : null;
  const dueDateIso = doc.dueDate ? new Date(doc.dueDate).toISOString() : null;

  return {
    id: String(doc._id),
    code: doc.code,
    clientId,
    clientName: clientObj?.name || 'Unknown Client',
    clientPhone: clientObj?.phone || '',
    clientType: clientObj?.clientType || 'CLIENT',
    clientOrgType: clientObj?.orgType,
    clientRegistrationNumber: clientObj?.registrationNumber || '',
    clientContactPerson: clientObj?.contactPerson || '',
    clientEmail: clientObj?.email || '',
    clientCity: clientObj?.city || '',
    taskId,
    taskCode: taskObj?.code || null,
    taskTitle: taskObj?.title || null,
    quotationId: doc.quotationId ? String(doc.quotationId) : null,
    title: doc.title,
    lineItems,
    discount: Number(doc.discount ?? 0),
    billedAmount,
    paidAmount,
    balanceAmount,
    status,
    isOverdue: isPaymentOverdue(status, dueDateIso),
    dueDate: dueDateIso,
    lastPaidAt,
    notes: doc.notes || '',
    installments,
    createdByName: doc.createdByName || 'Team Member',
    createdAt: new Date(doc.createdAt).toISOString(),
    updatedAt: new Date(doc.updatedAt).toISOString(),
  };
}

export async function getPaymentById(paymentId: string): Promise<PaymentRecordDTO> {
  if (!Types.ObjectId.isValid(paymentId)) {
    throw new ApiError(404, 'PAYMENT_NOT_FOUND', 'Payment record was not found.');
  }
  await connectDB();
  const doc = await PaymentRecord.findById(paymentId)
    .populate('clientId', CLIENT_POPULATE_FIELDS)
    .populate('taskId', 'code title')
    .lean();
  if (!doc) {
    throw new ApiError(404, 'PAYMENT_NOT_FOUND', 'Payment record was not found.');
  }
  return mapPaymentDocToDTO(doc);
}

export async function createPaymentRecord(
  actor: AuthUserDTO,
  input: {
    clientId: string;
    taskId?: string | null;
    title: string;
    billedAmount: number;
    dueDate?: string | null;
    notes?: string;
    initialInstallment?: {
      amount: number;
      mode: PaymentMode;
      reference?: string;
      paidAt: string;
      note?: string;
    };
  }
): Promise<PaymentRecordDTO> {
  if (!Types.ObjectId.isValid(input.clientId)) {
    throw new ApiError(404, 'CLIENT_NOT_FOUND', 'Selected NGO client was not found.');
  }

  const parsedDueDate = parseOptionalDate(input.dueDate ?? null, 'due date');
  const initialPaidDate = input.initialInstallment
    ? parseRequiredDate(input.initialInstallment.paidAt, 'payment date')
    : null;

  const createdId = await withTransaction(async (session) => {
    const client = await Client.findById(input.clientId).session(session);
    if (!client) {
      throw new ApiError(404, 'CLIENT_NOT_FOUND', 'Selected NGO client was not found.');
    }

    let linkedTask = null;
    if (input.taskId) {
      if (!Types.ObjectId.isValid(input.taskId)) {
        throw new ApiError(404, 'TASK_NOT_FOUND', 'Linked task was not found.');
      }
      linkedTask = await Task.findById(input.taskId).session(session);
      if (!linkedTask) {
        throw new ApiError(404, 'TASK_NOT_FOUND', 'Linked task was not found.');
      }
      if (String(linkedTask.clientId) !== String(client._id)) {
        throw new ApiError(
          400,
          'CLIENT_TASK_MISMATCH',
          'Linked task does not belong to the selected client.'
        );
      }
    }

    const code = await getNextPaymentCode(session);
    const installments =
      input.initialInstallment && initialPaidDate
        ? [
            {
              _id: new Types.ObjectId(),
              receiptNo: await getNextReceiptCode(session),
              amount: input.initialInstallment.amount,
              mode: input.initialInstallment.mode,
              reference: input.initialInstallment.reference || '',
              paidAt: initialPaidDate,
              note: input.initialInstallment.note || '',
              recordedById: new Types.ObjectId(actor.id),
              recordedByName: actor.name,
            },
          ]
        : [];

    const paidAmount = installments.reduce((sum, item) => sum + item.amount, 0);
    if (paidAmount > input.billedAmount) {
      throw new ApiError(
        400,
        'OVERPAYMENT',
        'Initial payment cannot exceed the billed fee amount.'
      );
    }
    const status = computePaymentStatus(input.billedAmount, paidAmount);

    const [created] = await PaymentRecord.create(
      [
        {
          code,
          clientId: client._id,
          taskId: linkedTask ? linkedTask._id : null,
          title: input.title,
          billedAmount: input.billedAmount,
          paidAmount,
          status,
          dueDate: parsedDueDate,
          notes: input.notes || '',
          installments,
          createdById: actor.id,
          createdByName: actor.name,
          lastUpdatedById: actor.id,
        },
      ],
      { session: session ?? undefined }
    );

    return String(created._id);
  });

  return getPaymentById(createdId);
}

export async function addInstallmentRecord(
  actor: AuthUserDTO,
  paymentId: string,
  input: {
    amount: number;
    mode: PaymentMode;
    reference?: string;
    paidAt: string;
    note?: string;
  }
): Promise<PaymentRecordDTO> {
  if (!Types.ObjectId.isValid(paymentId)) {
    throw new ApiError(404, 'PAYMENT_NOT_FOUND', 'Payment record was not found.');
  }

  const paidAtDate = parseRequiredDate(input.paidAt, 'payment date');

  await withTransaction(async (session) => {
    const payment = await PaymentRecord.findById(paymentId).session(session);
    if (!payment) {
      throw new ApiError(404, 'PAYMENT_NOT_FOUND', 'Payment record was not found.');
    }

    if (payment.status === 'WAIVED') {
      throw new ApiError(
        400,
        'PAYMENT_WAIVED',
        'Cannot record an installment on a waived charge.'
      );
    }

    if (payment.status === 'PAID') {
      throw new ApiError(
        400,
        'ALREADY_PAID',
        'This charge is already settled in full.'
      );
    }

    const newPaidAmount = payment.paidAmount + input.amount;
    if (newPaidAmount > payment.billedAmount) {
      const remaining = Math.max(0, payment.billedAmount - payment.paidAmount);
      throw new ApiError(
        400,
        'OVERPAYMENT',
        `Payment exceeds remaining balance (₹${remaining}).`
      );
    }

    const receiptNo = await getNextReceiptCode(session);
    const nextStatus = computePaymentStatus(payment.billedAmount, newPaidAmount);
    const newInstallment = {
      _id: new Types.ObjectId(),
      receiptNo,
      amount: input.amount,
      mode: input.mode,
      reference: input.reference || '',
      paidAt: paidAtDate,
      note: input.note || '',
      recordedById: new Types.ObjectId(actor.id),
      recordedByName: actor.name,
    };

    const updated = await PaymentRecord.findOneAndUpdate(
      {
        _id: paymentId,
        status: { $nin: ['PAID', 'WAIVED'] },
        paidAmount: payment.paidAmount,
        billedAmount: payment.billedAmount,
      },
      {
        $push: { installments: newInstallment },
        $set: {
          paidAmount: newPaidAmount,
          status: nextStatus,
          lastUpdatedById: new Types.ObjectId(actor.id),
        },
        $inc: { __v: 1 },
      },
      { new: true, session: session ?? undefined }
    );

    if (!updated) {
      throw new ApiError(
        409,
        'PAYMENT_CONFLICT',
        'Payment record was updated concurrently. Please refresh and try again.'
      );
    }
  });

  return getPaymentById(paymentId);
}

export async function updatePaymentRecord(
  actor: AuthUserDTO,
  paymentId: string,
  input: {
    title?: string;
    billedAmount?: number;
    dueDate?: string | null;
    notes?: string;
    status?: PaymentStatus;
  }
): Promise<PaymentRecordDTO> {
  if (!Types.ObjectId.isValid(paymentId)) {
    throw new ApiError(404, 'PAYMENT_NOT_FOUND', 'Payment record was not found.');
  }

  const parsedDueDate =
    input.dueDate !== undefined ? parseOptionalDate(input.dueDate, 'due date') : undefined;

  await withTransaction(async (session) => {
    const payment = await PaymentRecord.findById(paymentId).session(session);
    if (!payment) {
      throw new ApiError(404, 'PAYMENT_NOT_FOUND', 'Payment record was not found.');
    }

    if (
      input.billedAmount !== undefined &&
      input.billedAmount < payment.paidAmount
    ) {
      throw new ApiError(
        400,
        'BILLED_BELOW_PAID',
        'Billed amount cannot be less than the amount already collected.'
      );
    }

    if (input.title !== undefined) payment.title = input.title;
    if (input.billedAmount !== undefined) payment.billedAmount = input.billedAmount;
    if (parsedDueDate !== undefined) payment.dueDate = parsedDueDate;
    if (input.notes !== undefined) payment.notes = input.notes;

    const currentStatus =
      input.status === 'WAIVED'
        ? 'WAIVED'
        : input.status && payment.status === 'WAIVED'
          ? computePaymentStatus(payment.billedAmount, payment.paidAmount)
          : payment.status === 'WAIVED'
            ? 'WAIVED'
            : undefined;

    payment.status = computePaymentStatus(payment.billedAmount, payment.paidAmount, currentStatus);
    payment.lastUpdatedById = new Types.ObjectId(actor.id);

    await payment.save({ session: session ?? undefined });
  });

  return getPaymentById(paymentId);
}

export async function deleteInstallmentRecord(
  actor: AuthUserDTO,
  paymentId: string,
  installmentId: string
): Promise<PaymentRecordDTO> {
  if (!Types.ObjectId.isValid(paymentId) || !Types.ObjectId.isValid(installmentId)) {
    throw new ApiError(404, 'INSTALLMENT_NOT_FOUND', 'Payment or installment was not found.');
  }

  await withTransaction(async (session) => {
    const payment = await PaymentRecord.findById(paymentId).session(session);
    if (!payment) {
      throw new ApiError(404, 'PAYMENT_NOT_FOUND', 'Payment record was not found.');
    }

    if (payment.status === 'WAIVED') {
      throw new ApiError(
        400,
        'PAYMENT_WAIVED',
        'Un-waive this charge before modifying its installments.'
      );
    }

    const removedItem = payment.installments.find(
      (item) => String(item._id) === installmentId
    );
    if (!removedItem) {
      throw new ApiError(404, 'INSTALLMENT_NOT_FOUND', 'Installment entry was not found.');
    }

    const remainingPaid = payment.installments
      .filter((item) => String(item._id) !== installmentId)
      .reduce((sum, item) => sum + item.amount, 0);
    const nextStatus = computePaymentStatus(payment.billedAmount, remainingPaid);

    const updated = await PaymentRecord.findOneAndUpdate(
      {
        _id: paymentId,
        status: { $ne: 'WAIVED' },
        paidAmount: payment.paidAmount,
      },
      {
        $pull: { installments: { _id: new Types.ObjectId(installmentId) } },
        $set: {
          paidAmount: remainingPaid,
          status: nextStatus,
          lastUpdatedById: new Types.ObjectId(actor.id),
        },
        $inc: { __v: 1 },
      },
      { new: true, session: session ?? undefined }
    );

    if (!updated) {
      throw new ApiError(
        409,
        'PAYMENT_CONFLICT',
        'Payment record was modified concurrently. Please refresh and try again.'
      );
    }
  });

  return getPaymentById(paymentId);
}

export async function deletePaymentRecord(_actor: AuthUserDTO, paymentId: string): Promise<void> {
  if (!Types.ObjectId.isValid(paymentId)) {
    throw new ApiError(404, 'PAYMENT_NOT_FOUND', 'Payment record was not found.');
  }
  await connectDB();
  const deleted = await PaymentRecord.findByIdAndDelete(paymentId);
  if (!deleted) {
    throw new ApiError(404, 'PAYMENT_NOT_FOUND', 'Payment record was not found.');
  }
}

export async function listAllPayments(params: PaymentFilterParams = {}): Promise<{
  payments: PaymentRecordDTO[];
  kpis: PaymentSummaryKPI;
}> {
  await connectDB();
  const docs = await PaymentRecord.find({})
    .populate('clientId', CLIENT_POPULATE_FIELDS)
    .populate('taskId', 'code title')
    .sort({ createdAt: -1 })
    .lean();

  const allDtos = docs.map(mapPaymentDocToDTO);
  const kpis = computePaymentKpis(allDtos);
  const payments = filterAndSortPayments(allDtos, params);
  return { payments, kpis };
}

export async function getTaskPayments(taskId: string): Promise<{
  payments: PaymentRecordDTO[];
  summary: { totalBilled: number; totalPaid: number; totalBalance: number };
}> {
  if (!Types.ObjectId.isValid(taskId)) {
    return { payments: [], summary: { totalBilled: 0, totalPaid: 0, totalBalance: 0 } };
  }
  await connectDB();
  const docs = await PaymentRecord.find({ taskId })
    .populate('clientId', CLIENT_POPULATE_FIELDS)
    .populate('taskId', 'code title')
    .sort({ createdAt: -1 })
    .lean();

  const payments = docs.map(mapPaymentDocToDTO);
  const kpis = computePaymentKpis(payments);
  return {
    payments,
    summary: {
      totalBilled: kpis.totalBilled,
      totalPaid: kpis.totalCollected,
      totalBalance: kpis.totalPending,
    },
  };
}

export async function getClientPayments(clientId: string): Promise<{
  payments: PaymentRecordDTO[];
  kpis: PaymentSummaryKPI;
}> {
  if (!Types.ObjectId.isValid(clientId)) {
    return {
      payments: [],
      kpis: computePaymentKpis([]),
    };
  }
  await connectDB();
  const docs = await PaymentRecord.find({ clientId })
    .populate('clientId', CLIENT_POPULATE_FIELDS)
    .populate('taskId', 'code title')
    .sort({ createdAt: -1 })
    .lean();

  const payments = docs.map(mapPaymentDocToDTO);
  return {
    payments,
    kpis: computePaymentKpis(payments),
  };
}

export async function getAdminPaymentsWorkspaceData() {
  await connectDB();
  const [{ payments, kpis }, clientDocs, taskDocs, billingProfile] = await Promise.all([
    listAllPayments(),
    Client.find({ status: 'ACTIVE' }).select('name clientType').sort({ name: 1 }).lean(),
    Task.find({ status: { $ne: 'ARCHIVED' } })
      .populate('serviceCategoryId', 'name price')
      .select('code title clientId dueDate serviceCategoryId')
      .sort({ createdAt: -1 })
      .lean(),
    getBillingProfile(),
  ]);

  const clients = clientDocs.map((c) => ({
    id: String(c._id),
    name: c.name,
    clientType: c.clientType,
  }));

  const tasks = taskDocs.map((t) => {
    const svc =
      t.serviceCategoryId && typeof t.serviceCategoryId === 'object'
        ? (t.serviceCategoryId as unknown as { name?: string; price?: number })
        : null;
    return {
      id: String(t._id),
      code: t.code,
      title: t.title,
      clientId: String(t.clientId),
      dueDate: t.dueDate ? new Date(t.dueDate).toISOString() : null,
      serviceName: svc?.name || '',
      servicePrice: typeof svc?.price === 'number' ? svc.price : null,
    };
  });

  return { payments, kpis, clients, tasks, billingProfile };
}
