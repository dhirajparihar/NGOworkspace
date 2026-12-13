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
  ServiceCategory,
  Task,
} from '@/models';
import { ApiError } from '@/lib/auth/api-guard';
import { AuthUserDTO } from '@/lib/auth/session';
import { getBillingProfile } from '@/lib/billing/billing-profile';
import { getEffectiveServiceFees } from '@/lib/services/service-fees';
import { escapeRegex } from '@/lib/utils';
import type { PaginationMeta } from '@/components/ui/PaginationControls';
import {
  ClientContactPerson,
  extractClientContacts,
} from '@/lib/clients/contact-helpers';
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
  contacts?: ClientContactPerson[];
  clientType?: ClientType;
  orgType?: OrgType;
  registrationNumber?: string;
  contactPerson?: string;
  email?: string;
  city?: string;
}

const CLIENT_POPULATE_FIELDS =
  'name clientType phone contacts orgType registrationNumber contactPerson email city';

interface PopulatedTaskRef {
  _id: Types.ObjectId;
  code?: string;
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
    clientContacts: clientObj ? extractClientContacts(clientObj) : [],
    clientType: clientObj?.clientType || 'CLIENT',
    clientOrgType: clientObj?.orgType,
    clientRegistrationNumber: clientObj?.registrationNumber || '',
    clientContactPerson: clientObj?.contactPerson || '',
    clientEmail: clientObj?.email || '',
    clientCity: clientObj?.city || '',
    taskId,
    taskCode: taskObj?.code || null,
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
    .populate('taskId', 'code')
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
    lineItems?: Array<{
      title: string;
      description?: string;
      feeType: QuotationFeeType;
      qty: number;
      rate: number;
    }>;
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
          lineItems: Array.isArray(input.lineItems)
            ? input.lineItems.map((li) => ({
                title: li.title,
                description: li.description || '',
                feeType: li.feeType,
                qty: li.qty,
                rate: li.rate,
                amount: Math.round(li.qty * li.rate * 100) / 100,
              }))
            : [],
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

    const existingIsWaived = payment.status === 'WAIVED';
    const wantsWaiveChange =
      (input.status === 'WAIVED' && !existingIsWaived) ||
      (input.status !== undefined && input.status !== 'WAIVED' && existingIsWaived);
    if (wantsWaiveChange && actor.role !== 'ADMIN') {
      throw new ApiError(403, 'FORBIDDEN', 'Only admins can waive or un-waive fee charges.');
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

    const nextTitle = input.title !== undefined ? input.title : payment.title;
    const nextBilled = input.billedAmount !== undefined ? input.billedAmount : payment.billedAmount;
    const nextDueDate = parsedDueDate !== undefined ? parsedDueDate : payment.dueDate;
    const nextNotes = input.notes !== undefined ? input.notes : payment.notes;

    const currentStatus =
      input.status === 'WAIVED'
        ? 'WAIVED'
        : input.status && payment.status === 'WAIVED'
          ? computePaymentStatus(nextBilled, payment.paidAmount)
          : payment.status === 'WAIVED'
            ? 'WAIVED'
            : undefined;

    const nextStatus = computePaymentStatus(nextBilled, payment.paidAmount, currentStatus);

    const updated = await PaymentRecord.findOneAndUpdate(
      {
        _id: paymentId,
        paidAmount: payment.paidAmount,
        ...(payment.__v !== undefined ? { __v: payment.__v } : {}),
      },
      {
        $set: {
          title: nextTitle,
          billedAmount: nextBilled,
          dueDate: nextDueDate,
          notes: nextNotes,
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
        'Payment record was updated concurrently. Please retry.'
      );
    }
  });

  return getPaymentById(paymentId);
}

export async function deleteInstallmentRecord(
  actor: AuthUserDTO,
  paymentId: string,
  installmentId: string
): Promise<PaymentRecordDTO> {
  if (actor.role !== 'ADMIN') {
    throw new ApiError(403, 'FORBIDDEN', 'Only admins can delete recorded payment receipts.');
  }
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

export async function deletePaymentRecord(actor: AuthUserDTO, paymentId: string): Promise<void> {
  if (actor.role !== 'ADMIN') {
    throw new ApiError(403, 'FORBIDDEN', 'Only admins can delete invoices or fee records.');
  }
  if (!Types.ObjectId.isValid(paymentId)) {
    throw new ApiError(404, 'PAYMENT_NOT_FOUND', 'Payment record was not found.');
  }
  await connectDB();
  const deleted = await PaymentRecord.findByIdAndDelete(paymentId);
  if (!deleted) {
    throw new ApiError(404, 'PAYMENT_NOT_FOUND', 'Payment record was not found.');
  }
}

const IST_KEY_FMT = new Intl.DateTimeFormat('en-CA', {
  timeZone: 'Asia/Kolkata',
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
});

export async function listAllPayments(params: PaymentFilterParams = {}): Promise<{
  payments: PaymentRecordDTO[];
  kpis: PaymentSummaryKPI;
  pagination: PaginationMeta;
}> {
  await connectDB();

  const todayIstKey = IST_KEY_FMT.format(new Date());
  const scope = (params.scope || 'all').toLowerCase();
  const clientId = params.clientId || 'all';
  const linked = params.linked || 'all';
  const queryText = (params.q || '').trim();
  const sort = params.sort || 'created_desc';

  const hasPagination = typeof params.limit === 'number' && params.limit > 0;
  const page = hasPagination && params.page && params.page >= 1 ? Math.floor(params.page) : 1;
  const limit = hasPagination ? Math.min(100, Math.floor(params.limit!)) : 0;

  // Compute global KPIs directly in MongoDB
  const [kpiAgg] = await PaymentRecord.aggregate([
    {
      $project: {
        status: 1,
        billedAmount: { $ifNull: ['$billedAmount', 0] },
        paidAmount: { $ifNull: ['$paidAmount', 0] },
        dueIstKey: {
          $cond: [
            { $ne: ['$dueDate', null] },
            { $dateToString: { date: '$dueDate', format: '%Y-%m-%d', timezone: 'Asia/Kolkata' } },
            null,
          ],
        },
      },
    },
    {
      $addFields: {
        balance: {
          $cond: [
            { $eq: ['$status', 'WAIVED'] },
            0,
            { $max: [0, { $subtract: ['$billedAmount', '$paidAmount'] }] },
          ],
        },
        isOverdue: {
          $and: [
            { $in: ['$status', ['UNPAID', 'PARTIAL']] },
            { $ne: ['$dueIstKey', null] },
            { $lt: ['$dueIstKey', todayIstKey] },
          ],
        },
      },
    },
    {
      $group: {
        _id: null,
        totalBilled: {
          $sum: {
            $cond: [
              { $ne: ['$status', 'WAIVED'] },
              '$billedAmount',
              { $cond: [{ $gt: ['$paidAmount', 0] }, '$paidAmount', 0] },
            ],
          },
        },
        totalCollected: { $sum: '$paidAmount' },
        totalPending: { $sum: '$balance' },
        overdueAmount: { $sum: { $cond: ['$isOverdue', '$balance', 0] } },
        overdueCount: { $sum: { $cond: ['$isOverdue', 1, 0] } },
        unpaidCount: { $sum: { $cond: [{ $eq: ['$status', 'UNPAID'] }, 1, 0] } },
        partialCount: { $sum: { $cond: [{ $eq: ['$status', 'PARTIAL'] }, 1, 0] } },
        paidCount: { $sum: { $cond: [{ $eq: ['$status', 'PAID'] }, 1, 0] } },
        waivedCount: { $sum: { $cond: [{ $eq: ['$status', 'WAIVED'] }, 1, 0] } },
        totalCount: { $sum: 1 },
      },
    },
  ]);

  const kpis: PaymentSummaryKPI = {
    totalBilled: kpiAgg?.totalBilled ?? 0,
    totalCollected: kpiAgg?.totalCollected ?? 0,
    totalPending: kpiAgg?.totalPending ?? 0,
    overdueAmount: kpiAgg?.overdueAmount ?? 0,
    overdueCount: kpiAgg?.overdueCount ?? 0,
    unpaidCount: kpiAgg?.unpaidCount ?? 0,
    partialCount: kpiAgg?.partialCount ?? 0,
    paidCount: kpiAgg?.paidCount ?? 0,
    waivedCount: kpiAgg?.waivedCount ?? 0,
    totalCount: kpiAgg?.totalCount ?? 0,
  };

  if (kpis.totalCount === 0) {
    return {
      payments: [],
      kpis,
      pagination: { page: 1, limit: hasPagination ? limit : 25, totalItems: 0, totalPages: 1 },
    };
  }

  if (clientId !== 'all' && !Types.ObjectId.isValid(clientId)) {
    return {
      payments: [],
      kpis,
      pagination: { page: 1, limit: limit || 25, totalItems: 0, totalPages: 1 },
    };
  }

  const andConditions: Record<string, unknown>[] = [];

  if (scope === 'unpaid') andConditions.push({ status: 'UNPAID' });
  else if (scope === 'partial') andConditions.push({ status: 'PARTIAL' });
  else if (scope === 'paid') andConditions.push({ status: 'PAID' });
  else if (scope === 'waived') andConditions.push({ status: 'WAIVED' });
  else if (scope === 'overdue') {
    andConditions.push({
      status: { $in: ['UNPAID', 'PARTIAL'] },
      dueDate: { $ne: null },
      $expr: {
        $lt: [
          { $dateToString: { date: '$dueDate', format: '%Y-%m-%d', timezone: 'Asia/Kolkata' } },
          todayIstKey,
        ],
      },
    });
  }

  if (clientId !== 'all') {
    andConditions.push({ clientId: new Types.ObjectId(clientId) });
  }
  if (linked === 'task') {
    andConditions.push({ taskId: { $ne: null } });
  } else if (linked === 'general') {
    andConditions.push({ taskId: null });
  }

  if (queryText) {
    const rx = new RegExp(escapeRegex(queryText), 'i');
    const [matchedClients, matchedServices] = await Promise.all([
      Client.find({ name: rx }).select('_id').lean(),
      ServiceCategory.find({ name: rx }).select('_id').lean(),
    ]);
    const taskOr: Record<string, unknown>[] = [{ code: rx }];
    if (matchedServices.length > 0) {
      taskOr.push({ serviceCategoryId: { $in: matchedServices.map((s) => s._id) } });
    }
    const matchedTasks = await Task.find({ $or: taskOr }).select('_id').lean();
    const orClauses: Record<string, unknown>[] = [
      { code: rx },
      { title: rx },
      { notes: rx },
      { 'installments.reference': rx },
      { 'installments.receiptNo': rx },
    ];
    if (matchedClients.length > 0) {
      orClauses.push({ clientId: { $in: matchedClients.map((c) => c._id) } });
    }
    if (matchedTasks.length > 0) {
      orClauses.push({ taskId: { $in: matchedTasks.map((t) => t._id) } });
    }
    andConditions.push({ $or: orClauses });
  }

  const matchStage = andConditions.length > 0 ? { $and: andConditions } : {};

  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const pipeline: any[] = [{ $match: matchStage }];

  if (sort === 'due_asc') {
    pipeline.push({
      $addFields: {
        hasDueDate: { $cond: [{ $ne: ['$dueDate', null] }, 0, 1] },
      },
    });
    pipeline.push({ $sort: { hasDueDate: 1, dueDate: 1, createdAt: -1 } });
  } else if (sort === 'balance_desc') {
    pipeline.push({
      $addFields: {
        effectiveBalance: {
          $cond: [
            { $eq: ['$status', 'WAIVED'] },
            0,
            { $max: [0, { $subtract: ['$billedAmount', '$paidAmount'] }] },
          ],
        },
      },
    });
    pipeline.push({ $sort: { effectiveBalance: -1, billedAmount: -1, createdAt: -1 } });
  } else if (sort === 'billed_desc') {
    pipeline.push({
      $addFields: {
        effectiveBalance: {
          $cond: [
            { $eq: ['$status', 'WAIVED'] },
            0,
            { $max: [0, { $subtract: ['$billedAmount', '$paidAmount'] }] },
          ],
        },
      },
    });
    pipeline.push({ $sort: { billedAmount: -1, effectiveBalance: -1, createdAt: -1 } });
  } else {
    pipeline.push({ $sort: { createdAt: -1 } });
  }

  const pagePipeline = hasPagination
    ? [{ $skip: (page - 1) * limit }, { $limit: limit }, { $project: { _id: 1 } }]
    : [{ $project: { _id: 1 } }];

  const [facetResult] = await PaymentRecord.aggregate([
    ...pipeline,
    {
      $facet: {
        total: [{ $count: 'count' }],
        ids: pagePipeline,
      },
    },
  ]);

  const totalItems: number = facetResult?.total?.[0]?.count ?? 0;
  const orderedIds: Types.ObjectId[] = (facetResult?.ids || []).map(
    (d: { _id: Types.ObjectId }) => d._id
  );

  let payments: PaymentRecordDTO[] = [];
  if (orderedIds.length > 0) {
    const docs = await PaymentRecord.find({ _id: { $in: orderedIds } })
      .populate('clientId', CLIENT_POPULATE_FIELDS)
      .populate('taskId', 'code')
      .lean();
    const docMap = new Map(docs.map((d) => [String(d._id), mapPaymentDocToDTO(d)]));
    payments = orderedIds
      .map((id) => docMap.get(String(id)))
      .filter((d): d is PaymentRecordDTO => Boolean(d));
  }

  const effectiveLimit = hasPagination ? limit : Math.max(1, totalItems || 25);
  const totalPages = hasPagination ? Math.max(1, Math.ceil(totalItems / limit)) : 1;

  return {
    payments,
    kpis,
    pagination: {
      page: hasPagination ? Math.min(page, totalPages) : 1,
      limit: effectiveLimit,
      totalItems,
      totalPages,
    },
  };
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
    .populate('taskId', 'code')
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
    .populate('taskId', 'code')
    .sort({ createdAt: -1 })
    .lean();

  const payments = docs.map(mapPaymentDocToDTO);
  return {
    payments,
    kpis: computePaymentKpis(payments),
  };
}

export async function getAdminPaymentsWorkspaceData(
  params: PaymentFilterParams = { page: 1, limit: 25 }
) {
  await connectDB();
  const [{ payments, kpis, pagination }, clientDocs, taskDocs, serviceDocs, billingProfile] =
    await Promise.all([
      listAllPayments({ page: params.page ?? 1, limit: params.limit ?? 25, ...params }),
      Client.find({ status: 'ACTIVE' }).select('name clientType').sort({ name: 1 }).lean(),
      Task.find({ status: { $ne: 'ARCHIVED' } })
        .select('code clientId dueDate serviceCategoryId')
        .sort({ createdAt: -1 })
        .lean(),
      ServiceCategory.find().select('_id name price feeStructure').lean(),
      getBillingProfile(),
    ]);

  const serviceMap = new Map(serviceDocs.map((s) => [String(s._id), s]));

  const clients = clientDocs.map((c) => ({
    id: String(c._id),
    name: c.name,
    clientType: c.clientType,
  }));

  const tasks = taskDocs.map((t) => {
    const svc = t.serviceCategoryId ? serviceMap.get(String(t.serviceCategoryId)) || null : null;
    return {
      id: String(t._id),
      code: t.code,
      clientId: String(t.clientId),
      dueDate: t.dueDate ? new Date(t.dueDate).toISOString() : null,
      serviceName: svc?.name || '',
      servicePrice: typeof svc?.price === 'number' ? svc.price : null,
      serviceFeeStructure: getEffectiveServiceFees(svc || {}),
    };
  });

  return { payments, kpis, pagination, clients, tasks, billingProfile };
}
