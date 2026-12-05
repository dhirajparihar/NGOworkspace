import { Types } from 'mongoose';
import { withTransaction } from '@/lib/db';
import {
  Client,
  ClientType,
  getNextPaymentCode,
  PaymentMode,
  PaymentRecord,
  PaymentStatus,
  Task,
} from '@/models';
import { ApiError } from '@/lib/auth/api-guard';
import { AuthUserDTO } from '@/lib/auth/session';

export interface PaymentInstallmentDTO {
  id: string;
  amount: number;
  mode: PaymentMode;
  reference: string;
  paidAt: string;
  note: string;
  recordedById: string;
  recordedByName: string;
}

export interface PaymentRecordDTO {
  id: string;
  code: string;
  clientId: string;
  clientName: string;
  clientType: ClientType;
  taskId: string | null;
  taskCode: string | null;
  taskTitle: string | null;
  title: string;
  billedAmount: number;
  paidAmount: number;
  balanceAmount: number;
  status: PaymentStatus;
  isOverdue: boolean;
  dueDate: string | null;
  lastPaidAt: string | null;
  notes: string;
  installments: PaymentInstallmentDTO[];
  createdByName: string;
  createdAt: string;
  updatedAt: string;
}

export interface PaymentSummaryKPI {
  totalBilled: number;
  totalCollected: number;
  totalPending: number;
  overdueAmount: number;
  overdueCount: number;
  unpaidCount: number;
  partialCount: number;
  paidCount: number;
  waivedCount: number;
  totalCount: number;
}

export type PaymentScopeFilter = 'all' | 'unpaid' | 'partial' | 'paid' | 'overdue' | 'waived';
export type PaymentSortOption = 'created_desc' | 'due_asc' | 'balance_desc' | 'billed_desc';

export interface PaymentFilterParams {
  scope?: string;
  clientId?: string;
  linked?: string;
  q?: string;
  sort?: string;
}

function toIstDateKey(date: Date): string {
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Kolkata',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(date);
}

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

export function computePaymentStatus(
  billedAmount: number,
  paidAmount: number,
  currentStatus?: PaymentStatus
): PaymentStatus {
  if (currentStatus === 'WAIVED') return 'WAIVED';
  if (paidAmount >= billedAmount && (billedAmount > 0 || paidAmount > 0)) return 'PAID';
  if (billedAmount === 0 && paidAmount === 0) return 'PAID';
  if (paidAmount > 0) return 'PARTIAL';
  return 'UNPAID';
}

export function isPaymentOverdue(
  status: PaymentStatus,
  dueDate: Date | string | null | undefined,
  nowMs: number = Date.now()
): boolean {
  if (status !== 'UNPAID' && status !== 'PARTIAL') return false;
  if (!dueDate) return false;
  const parsed = typeof dueDate === 'string' ? new Date(dueDate) : dueDate;
  if (Number.isNaN(parsed.getTime())) return false;
  return toIstDateKey(parsed) < toIstDateKey(new Date(nowMs));
}

export function computePaymentKpis(records: PaymentRecordDTO[]): PaymentSummaryKPI {
  let totalBilled = 0;
  let totalCollected = 0;
  let totalPending = 0;
  let overdueAmount = 0;
  let overdueCount = 0;
  let unpaidCount = 0;
  let partialCount = 0;
  let paidCount = 0;
  let waivedCount = 0;

  for (const r of records) {
    if (r.status !== 'WAIVED') {
      totalBilled += r.billedAmount;
      totalPending += r.balanceAmount;
    }
    totalCollected += r.paidAmount;

    if (r.isOverdue) {
      overdueAmount += r.balanceAmount;
      overdueCount += 1;
    }
    if (r.status === 'UNPAID') unpaidCount += 1;
    else if (r.status === 'PARTIAL') partialCount += 1;
    else if (r.status === 'PAID') paidCount += 1;
    else if (r.status === 'WAIVED') waivedCount += 1;
  }

  return {
    totalBilled,
    totalCollected,
    totalPending,
    overdueAmount,
    overdueCount,
    unpaidCount,
    partialCount,
    paidCount,
    waivedCount,
    totalCount: records.length,
  };
}

export function filterAndSortPayments(
  records: PaymentRecordDTO[],
  params: PaymentFilterParams
): PaymentRecordDTO[] {
  const scope = (params.scope || 'all').toLowerCase();
  const clientId = params.clientId || 'all';
  const linked = params.linked || 'all';
  const query = (params.q || '').trim().toLowerCase();
  const sort = params.sort || 'created_desc';

  const filtered = records.filter((r) => {
    if (scope === 'unpaid' && r.status !== 'UNPAID') return false;
    if (scope === 'partial' && r.status !== 'PARTIAL') return false;
    if (scope === 'paid' && r.status !== 'PAID') return false;
    if (scope === 'waived' && r.status !== 'WAIVED') return false;
    if (scope === 'overdue' && !r.isOverdue) return false;

    if (clientId !== 'all' && r.clientId !== clientId) return false;
    if (linked === 'task' && !r.taskId) return false;
    if (linked === 'general' && r.taskId) return false;

    if (query) {
      const hay = [
        r.code,
        r.title,
        r.clientName,
        r.taskCode || '',
        r.taskTitle || '',
        r.notes || '',
        ...r.installments.map((inst) => inst.reference || ''),
      ]
        .join(' ')
        .toLowerCase();
      if (!hay.includes(query)) return false;
    }

    return true;
  });

  filtered.sort((a, b) => {
    if (sort === 'due_asc') {
      const aTime = a.dueDate ? new Date(a.dueDate).getTime() : Number.MAX_SAFE_INTEGER;
      const bTime = b.dueDate ? new Date(b.dueDate).getTime() : Number.MAX_SAFE_INTEGER;
      if (aTime !== bTime) return aTime - bTime;
      return new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime();
    }
    if (sort === 'balance_desc') {
      if (b.balanceAmount !== a.balanceAmount) return b.balanceAmount - a.balanceAmount;
      return b.billedAmount - a.billedAmount;
    }
    if (sort === 'billed_desc') {
      if (b.billedAmount !== a.billedAmount) return b.billedAmount - a.billedAmount;
      return b.balanceAmount - a.balanceAmount;
    }
    return new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime();
  });

  return filtered;
}

interface PopulatedClientRef {
  _id: Types.ObjectId;
  name?: string;
  clientType?: ClientType;
}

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
        .map((inst) => ({
          id: String(inst._id),
          amount: Number(inst.amount),
          mode: inst.mode as PaymentMode,
          reference: inst.reference || '',
          paidAt: new Date(inst.paidAt).toISOString(),
          note: inst.note || '',
          recordedById: String(inst.recordedById),
          recordedByName: inst.recordedByName || 'Team Member',
        }))
    : [];

  const lastPaidAt = installments.length > 0 ? installments[0].paidAt : null;
  const dueDateIso = doc.dueDate ? new Date(doc.dueDate).toISOString() : null;

  return {
    id: String(doc._id),
    code: doc.code,
    clientId,
    clientName: clientObj?.name || 'Unknown Client',
    clientType: clientObj?.clientType || 'CLIENT',
    taskId,
    taskCode: taskObj?.code || null,
    taskTitle: taskObj?.title || null,
    title: doc.title,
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
  const doc = await PaymentRecord.findById(paymentId)
    .populate('clientId', 'name clientType')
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
  if (actor.role !== 'ADMIN' && !input.taskId) {
    throw new ApiError(
      403,
      'FORBIDDEN',
      'Only Admins can create client-level charges without a linked task.'
    );
  }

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

    if (actor.role !== 'ADMIN' && !payment.taskId) {
      throw new ApiError(
        403,
        'FORBIDDEN',
        'Only Admins can record installments on general client charges.'
      );
    }

    if (payment.status === 'WAIVED') {
      throw new ApiError(
        400,
        'PAYMENT_WAIVED',
        'Cannot record an installment on a waived charge.'
      );
    }

    payment.installments.push({
      _id: new Types.ObjectId(),
      amount: input.amount,
      mode: input.mode,
      reference: input.reference || '',
      paidAt: paidAtDate,
      note: input.note || '',
      recordedById: new Types.ObjectId(actor.id),
      recordedByName: actor.name,
    });

    const newPaidAmount = payment.installments.reduce((sum, item) => sum + item.amount, 0);
    payment.paidAmount = newPaidAmount;
    payment.status = computePaymentStatus(payment.billedAmount, newPaidAmount);
    payment.lastUpdatedById = new Types.ObjectId(actor.id);

    await payment.save({ session: session ?? undefined });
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
  if (actor.role !== 'ADMIN') {
    throw new ApiError(403, 'FORBIDDEN', 'Only Admins can edit or waive payment records.');
  }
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
  if (actor.role !== 'ADMIN') {
    throw new ApiError(403, 'FORBIDDEN', 'Only Admins can delete recorded installments.');
  }
  if (!Types.ObjectId.isValid(paymentId) || !Types.ObjectId.isValid(installmentId)) {
    throw new ApiError(404, 'INSTALLMENT_NOT_FOUND', 'Payment or installment was not found.');
  }

  await withTransaction(async (session) => {
    const payment = await PaymentRecord.findById(paymentId).session(session);
    if (!payment) {
      throw new ApiError(404, 'PAYMENT_NOT_FOUND', 'Payment record was not found.');
    }

    const beforeLen = payment.installments.length;
    payment.installments = payment.installments.filter(
      (item) => String(item._id) !== installmentId
    );
    if (payment.installments.length === beforeLen) {
      throw new ApiError(404, 'INSTALLMENT_NOT_FOUND', 'Installment entry was not found.');
    }

    const newPaidAmount = payment.installments.reduce((sum, item) => sum + item.amount, 0);
    payment.paidAmount = newPaidAmount;
    payment.status = computePaymentStatus(
      payment.billedAmount,
      newPaidAmount,
      payment.status === 'WAIVED' ? 'WAIVED' : undefined
    );
    payment.lastUpdatedById = new Types.ObjectId(actor.id);

    await payment.save({ session: session ?? undefined });
  });

  return getPaymentById(paymentId);
}

export async function deletePaymentRecord(actor: AuthUserDTO, paymentId: string): Promise<void> {
  if (actor.role !== 'ADMIN') {
    throw new ApiError(403, 'FORBIDDEN', 'Only Admins can delete payment records.');
  }
  if (!Types.ObjectId.isValid(paymentId)) {
    throw new ApiError(404, 'PAYMENT_NOT_FOUND', 'Payment record was not found.');
  }
  const deleted = await PaymentRecord.findByIdAndDelete(paymentId);
  if (!deleted) {
    throw new ApiError(404, 'PAYMENT_NOT_FOUND', 'Payment record was not found.');
  }
}

export async function listAllPayments(params: PaymentFilterParams = {}): Promise<{
  payments: PaymentRecordDTO[];
  kpis: PaymentSummaryKPI;
}> {
  const docs = await PaymentRecord.find({})
    .populate('clientId', 'name clientType')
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
  const docs = await PaymentRecord.find({ taskId })
    .populate('clientId', 'name clientType')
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
  const docs = await PaymentRecord.find({ clientId })
    .populate('clientId', 'name clientType')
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
  const [{ payments, kpis }, clientDocs, taskDocs] = await Promise.all([
    listAllPayments(),
    Client.find({ status: 'ACTIVE' }).select('name clientType').sort({ name: 1 }).lean(),
    Task.find({ status: { $ne: 'ARCHIVED' } })
      .populate('serviceCategoryId', 'name price')
      .select('code title clientId dueDate serviceCategoryId')
      .sort({ createdAt: -1 })
      .lean(),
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

  return { payments, kpis, clients, tasks };
}
