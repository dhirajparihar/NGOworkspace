import { Types } from 'mongoose';
import { connectDB, withTransaction } from '@/lib/db';
import {
  Client,
  ClientType,
  getNextPaymentCode,
  getNextQuotationCode,
  getNextReceiptCode,
  OrgType,
  PaymentMode,
  PaymentRecord,
  Quotation,
  QuotationFeeType,
  QuotationStatus,
  ServiceCategory,
  User,
} from '@/models';
import { ApiError } from '@/lib/auth/api-guard';
import { AuthUserDTO } from '@/lib/auth/session';
import { computePaymentStatus } from '@/lib/payments/payment-helpers';
import {
  computeQuotationTotals,
  isQuotationExpired,
  QuotationDTO,
  QuotationFilterParams,
  QuotationLineItemDTO,
  QuotationSummaryKPI,
} from '@/lib/billing/quotation-helpers';
import { getBillingProfile, BillingProfileDTO } from '@/lib/billing/billing-profile';
import { calculateDueDateFromDuration, escapeRegex } from '@/lib/utils';
import type { PaginationMeta } from '@/components/ui/PaginationControls';
import {
  ClientContactPerson,
  extractClientContacts,
} from '@/lib/clients/contact-helpers';
import { createTaskRecord } from './task-service';

export type { QuotationDTO, QuotationFilterParams, QuotationLineItemDTO, QuotationSummaryKPI };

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

interface PopulatedClient {
  _id: Types.ObjectId;
  name?: string;
  clientType?: ClientType;
  orgType?: OrgType;
  registrationNumber?: string;
  contactPerson?: string;
  phone?: string;
  contacts?: ClientContactPerson[];
  email?: string;
  city?: string;
}

interface PopulatedPaymentRef {
  _id: Types.ObjectId;
  code?: string;
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any
export function mapQuotationDocToDTO(doc: any): QuotationDTO {
  const clientObj =
    doc.clientId && typeof doc.clientId === 'object' && 'name' in doc.clientId
      ? (doc.clientId as PopulatedClient)
      : null;

  const paymentObj =
    doc.convertedPaymentId &&
    typeof doc.convertedPaymentId === 'object' &&
    'code' in doc.convertedPaymentId
      ? (doc.convertedPaymentId as PopulatedPaymentRef)
      : null;

  const clientId = clientObj ? String(clientObj._id) : String(doc.clientId);
  const status = doc.status as QuotationStatus;
  const validUntilIso = doc.validUntil ? new Date(doc.validUntil).toISOString() : null;

  const lineItems: QuotationLineItemDTO[] = Array.isArray(doc.lineItems)
    ? doc.lineItems.map(
        (li: {
          _id?: unknown;
          serviceCategoryId?: { _id?: unknown; name?: string } | unknown;
          title?: string;
          description?: string;
          feeType?: QuotationFeeType;
          qty?: number;
          rate?: number;
          amount?: number;
        }) => {
          const svcObj =
            li.serviceCategoryId &&
            typeof li.serviceCategoryId === 'object' &&
            'name' in li.serviceCategoryId
              ? (li.serviceCategoryId as { _id: unknown; name?: string })
              : null;
          return {
            id: li._id ? String(li._id) : undefined,
            serviceCategoryId: svcObj
              ? String(svcObj._id)
              : li.serviceCategoryId
                ? String(li.serviceCategoryId)
                : null,
            serviceName: svcObj?.name || null,
            title: li.title || '',
            description: li.description || '',
            feeType: (li.feeType as QuotationFeeType) || 'PROFESSIONAL',
            qty: Number(li.qty ?? 1),
            rate: Number(li.rate ?? 0),
            amount: Number(li.amount ?? 0),
          };
        }
      )
    : [];

  const totals = computeQuotationTotals(lineItems, Number(doc.discount ?? 0));

  return {
    id: String(doc._id),
    code: doc.code,
    clientId,
    clientName: clientObj?.name || 'Unknown Client',
    clientType: clientObj?.clientType || 'CLIENT',
    clientOrgType: clientObj?.orgType || 'TRUST',
    clientRegistrationNumber: clientObj?.registrationNumber || '',
    clientContactPerson: clientObj?.contactPerson || '',
    clientPhone: clientObj?.phone || '',
    clientContacts: clientObj ? extractClientContacts(clientObj) : [],
    clientEmail: clientObj?.email || '',
    clientCity: clientObj?.city || '',
    title: doc.title,
    status,
    isExpired: isQuotationExpired(status, validUntilIso),
    issueDate: new Date(doc.issueDate || doc.createdAt).toISOString(),
    validUntil: validUntilIso,
    lineItems,
    professionalTotal: totals.professionalTotal,
    statutoryTotal: totals.statutoryTotal,
    subtotal: Number(doc.subtotal ?? totals.subtotal),
    discount: Number(doc.discount ?? totals.discount),
    totalAmount: Number(doc.totalAmount ?? totals.totalAmount),
    includedRequiredDocs: Array.isArray(doc.includedRequiredDocs) ? doc.includedRequiredDocs : [],
    notes: doc.notes || '',
    termsAndConditions: doc.termsAndConditions || '',
    convertedPaymentId: paymentObj
      ? String(paymentObj._id)
      : doc.convertedPaymentId
        ? String(doc.convertedPaymentId)
        : null,
    convertedInvoiceCode: paymentObj?.code || null,
    convertedTaskIds: Array.isArray(doc.convertedTaskIds)
      ? doc.convertedTaskIds.map((t: unknown) => String(t))
      : [],
    convertedAt: doc.convertedAt ? new Date(doc.convertedAt).toISOString() : null,
    createdByName: doc.createdByName || 'Team Member',
    createdAt: new Date(doc.createdAt).toISOString(),
    updatedAt: new Date(doc.updatedAt).toISOString(),
  };
}

export async function getQuotationById(quotationId: string): Promise<QuotationDTO> {
  if (!Types.ObjectId.isValid(quotationId)) {
    throw new ApiError(404, 'QUOTATION_NOT_FOUND', 'Quotation was not found.');
  }
  await connectDB();
  const doc = await Quotation.findById(quotationId)
    .populate(
      'clientId',
      'name clientType orgType registrationNumber contactPerson phone contacts email city'
    )
    .populate('convertedPaymentId', 'code')
    .populate('lineItems.serviceCategoryId', 'name')
    .lean();

  if (!doc) {
    throw new ApiError(404, 'QUOTATION_NOT_FOUND', 'Quotation was not found.');
  }
  return mapQuotationDocToDTO(doc);
}

const IST_KEY_FMT = new Intl.DateTimeFormat('en-CA', {
  timeZone: 'Asia/Kolkata',
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
});

export async function listAllQuotations(params: QuotationFilterParams = {}): Promise<{
  quotations: QuotationDTO[];
  kpis: QuotationSummaryKPI;
  pagination: PaginationMeta;
}> {
  await connectDB();

  const todayIstKey = IST_KEY_FMT.format(new Date());
  const scope = (params.scope || 'all').toLowerCase();
  const clientId = params.clientId || 'all';
  const queryText = (params.q || '').trim();
  const sort = params.sort || 'created_desc';

  const hasPagination = typeof params.limit === 'number' && params.limit > 0;
  const page = hasPagination && params.page && params.page >= 1 ? Math.floor(params.page) : 1;
  const limit = hasPagination ? Math.min(100, Math.floor(params.limit!)) : 0;

  // Global KPIs directly via MongoDB aggregation
  const [kpiAgg] = await Quotation.aggregate([
    {
      $project: {
        status: 1,
        totalAmount: { $ifNull: ['$totalAmount', 0] },
        validIstKey: {
          $cond: [
            { $ne: ['$validUntil', null] },
            { $dateToString: { date: '$validUntil', format: '%Y-%m-%d', timezone: 'Asia/Kolkata' } },
            null,
          ],
        },
      },
    },
    {
      $addFields: {
        isExpired: {
          $or: [
            { $eq: ['$status', 'EXPIRED'] },
            {
              $and: [
                { $in: ['$status', ['DRAFT', 'SENT']] },
                { $ne: ['$validIstKey', null] },
                { $lt: ['$validIstKey', todayIstKey] },
              ],
            },
          ],
        },
      },
    },
    {
      $group: {
        _id: null,
        totalCount: { $sum: 1 },
        draftCount: { $sum: { $cond: [{ $eq: ['$status', 'DRAFT'] }, 1, 0] } },
        sentCount: {
          $sum: {
            $cond: [{ $and: [{ $eq: ['$status', 'SENT'] }, { $not: '$isExpired' }] }, 1, 0],
          },
        },
        acceptedCount: { $sum: { $cond: [{ $eq: ['$status', 'ACCEPTED'] }, 1, 0] } },
        convertedCount: { $sum: { $cond: [{ $eq: ['$status', 'CONVERTED'] }, 1, 0] } },
        declinedOrExpiredCount: {
          $sum: {
            $cond: [
              {
                $or: [
                  { $eq: ['$status', 'DECLINED'] },
                  { $eq: ['$status', 'EXPIRED'] },
                  { $and: [{ $eq: ['$status', 'SENT'] }, '$isExpired'] },
                ],
              },
              1,
              0,
            ],
          },
        },
        pipelineValue: {
          $sum: {
            $cond: [
              {
                $or: [
                  { $eq: ['$status', 'DRAFT'] },
                  { $and: [{ $eq: ['$status', 'SENT'] }, { $not: '$isExpired' }] },
                ],
              },
              '$totalAmount',
              0,
            ],
          },
        },
        acceptedValue: {
          $sum: { $cond: [{ $eq: ['$status', 'ACCEPTED'] }, '$totalAmount', 0] },
        },
        convertedValue: {
          $sum: { $cond: [{ $eq: ['$status', 'CONVERTED'] }, '$totalAmount', 0] },
        },
      },
    },
  ]);

  const kpis: QuotationSummaryKPI = {
    totalCount: kpiAgg?.totalCount ?? 0,
    draftCount: kpiAgg?.draftCount ?? 0,
    sentCount: kpiAgg?.sentCount ?? 0,
    acceptedCount: kpiAgg?.acceptedCount ?? 0,
    convertedCount: kpiAgg?.convertedCount ?? 0,
    declinedOrExpiredCount: kpiAgg?.declinedOrExpiredCount ?? 0,
    pipelineValue: kpiAgg?.pipelineValue ?? 0,
    acceptedValue: kpiAgg?.acceptedValue ?? 0,
    convertedValue: kpiAgg?.convertedValue ?? 0,
  };

  if (clientId !== 'all' && !Types.ObjectId.isValid(clientId)) {
    return {
      quotations: [],
      kpis,
      pagination: { page: 1, limit: limit || 25, totalItems: 0, totalPages: 1 },
    };
  }

  const andConditions: Record<string, unknown>[] = [];
  const validExpiredExpr = {
    $and: [
      { $ne: ['$validUntil', null] },
      {
        $lt: [
          { $dateToString: { date: '$validUntil', format: '%Y-%m-%d', timezone: 'Asia/Kolkata' } },
          todayIstKey,
        ],
      },
    ],
  };

  if (scope === 'draft') andConditions.push({ status: 'DRAFT' });
  else if (scope === 'sent') {
    andConditions.push({
      status: 'SENT',
      $expr: { $not: validExpiredExpr },
    });
  } else if (scope === 'accepted') andConditions.push({ status: 'ACCEPTED' });
  else if (scope === 'converted') andConditions.push({ status: 'CONVERTED' });
  else if (scope === 'declined') andConditions.push({ status: 'DECLINED' });
  else if (scope === 'expired') {
    andConditions.push({
      $or: [
        { status: 'EXPIRED' },
        { status: { $in: ['DRAFT', 'SENT'] }, $expr: validExpiredExpr },
      ],
    });
  }

  if (clientId !== 'all') {
    andConditions.push({ clientId: new Types.ObjectId(clientId) });
  }

  if (queryText) {
    const rx = new RegExp(escapeRegex(queryText), 'i');
    const [matchedClients, matchedInvoices] = await Promise.all([
      Client.find({
        $or: [{ name: rx }, { contactPerson: rx }, { city: rx }],
      })
        .select('_id')
        .lean(),
      PaymentRecord.find({ code: rx }).select('_id').lean(),
    ]);

    const orClauses: Record<string, unknown>[] = [
      { code: rx },
      { title: rx },
      { 'lineItems.title': rx },
    ];
    if (matchedClients.length > 0) {
      orClauses.push({ clientId: { $in: matchedClients.map((c) => c._id) } });
    }
    if (matchedInvoices.length > 0) {
      orClauses.push({ convertedPaymentId: { $in: matchedInvoices.map((inv) => inv._id) } });
    }
    andConditions.push({ $or: orClauses });
  }

  const matchStage = andConditions.length > 0 ? { $and: andConditions } : {};

  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const pipeline: any[] = [{ $match: matchStage }];
  if (sort === 'total_desc') {
    pipeline.push({ $sort: { totalAmount: -1, createdAt: -1 } });
  } else if (sort === 'valid_asc') {
    pipeline.push({
      $addFields: {
        hasValidUntil: { $cond: [{ $ne: ['$validUntil', null] }, 0, 1] },
      },
    });
    pipeline.push({ $sort: { hasValidUntil: 1, validUntil: 1, createdAt: -1 } });
  } else {
    pipeline.push({ $sort: { createdAt: -1 } });
  }

  const pagePipeline = hasPagination
    ? [{ $skip: (page - 1) * limit }, { $limit: limit }, { $project: { _id: 1 } }]
    : [{ $project: { _id: 1 } }];

  const [facetResult] = await Quotation.aggregate([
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

  let quotations: QuotationDTO[] = [];
  if (orderedIds.length > 0) {
    const docs = await Quotation.find({ _id: { $in: orderedIds } })
      .populate(
        'clientId',
        'name clientType orgType registrationNumber contactPerson phone contacts email city'
      )
      .populate('convertedPaymentId', 'code')
      .populate('lineItems.serviceCategoryId', 'name')
      .lean();
    const docMap = new Map(docs.map((d) => [String(d._id), mapQuotationDocToDTO(d)]));
    quotations = orderedIds
      .map((id) => docMap.get(String(id)))
      .filter((d): d is QuotationDTO => Boolean(d));
  }

  const effectiveLimit = hasPagination ? limit : Math.max(1, totalItems || 25);
  const totalPages = hasPagination ? Math.max(1, Math.ceil(totalItems / limit)) : 1;

  return {
    quotations,
    kpis,
    pagination: {
      page: hasPagination ? Math.min(page, totalPages) : 1,
      limit: effectiveLimit,
      totalItems,
      totalPages,
    },
  };
}

export async function getClientQuotations(clientId: string): Promise<QuotationDTO[]> {
  if (!Types.ObjectId.isValid(clientId)) return [];
  await connectDB();
  const docs = await Quotation.find({ clientId })
    .populate(
      'clientId',
      'name clientType orgType registrationNumber contactPerson phone contacts email city'
    )
    .populate('convertedPaymentId', 'code')
    .populate('lineItems.serviceCategoryId', 'name')
    .sort({ createdAt: -1 })
    .lean();
  return docs.map(mapQuotationDocToDTO);
}

export async function createQuotationRecord(
  actor: AuthUserDTO,
  input: {
    clientId: string;
    title: string;
    status?: 'DRAFT' | 'SENT' | 'ACCEPTED' | 'DECLINED' | 'EXPIRED';
    issueDate?: string;
    validUntil?: string | null;
    lineItems: Array<{
      serviceCategoryId?: string | null;
      title: string;
      description?: string;
      feeType?: QuotationFeeType;
      qty: number;
      rate: number;
    }>;
    discount?: number;
    includedRequiredDocs?: string[];
    notes?: string;
    termsAndConditions?: string;
  }
): Promise<QuotationDTO> {
  if (!Types.ObjectId.isValid(input.clientId)) {
    throw new ApiError(404, 'CLIENT_NOT_FOUND', 'Selected NGO client or lead was not found.');
  }

  const issueDate = input.issueDate
    ? parseRequiredDate(input.issueDate, 'issue date')
    : new Date();
  const validUntil = parseOptionalDate(input.validUntil ?? null, 'validity date');

  const normalizedItems = input.lineItems.map((li) => {
    const qty = Math.max(1, Number(li.qty) || 1);
    const rate = Math.max(0, Number(li.rate) || 0);
    return {
      serviceCategoryId:
        li.serviceCategoryId && Types.ObjectId.isValid(li.serviceCategoryId)
          ? new Types.ObjectId(li.serviceCategoryId)
          : null,
      title: li.title.trim(),
      description: (li.description || '').trim(),
      feeType: li.feeType || ('PROFESSIONAL' as QuotationFeeType),
      qty,
      rate,
      amount: Math.round(qty * rate * 100) / 100,
    };
  });

  const totals = computeQuotationTotals(normalizedItems, input.discount ?? 0);

  const createdId = await withTransaction(async (session) => {
    const client = await Client.findById(input.clientId).session(session);
    if (!client) {
      throw new ApiError(404, 'CLIENT_NOT_FOUND', 'Selected NGO client or lead was not found.');
    }

    const code = await getNextQuotationCode(session);

    const [created] = await Quotation.create(
      [
        {
          code,
          clientId: client._id,
          title: input.title.trim(),
          status: input.status || 'DRAFT',
          issueDate,
          validUntil,
          lineItems: normalizedItems,
          subtotal: totals.subtotal,
          discount: totals.discount,
          totalAmount: totals.totalAmount,
          includedRequiredDocs: (input.includedRequiredDocs || [])
            .map((d) => d.trim())
            .filter(Boolean),
          notes: (input.notes || '').trim(),
          termsAndConditions: (input.termsAndConditions || '').trim(),
          convertedPaymentId: null,
          convertedTaskIds: [],
          convertedAt: null,
          createdById: new Types.ObjectId(actor.id),
          createdByName: actor.name,
          lastUpdatedById: new Types.ObjectId(actor.id),
        },
      ],
      { session: session ?? undefined }
    );

    return String(created._id);
  });

  return getQuotationById(createdId);
}

export async function updateQuotationRecord(
  actor: AuthUserDTO,
  quotationId: string,
  input: {
    clientId?: string;
    title?: string;
    status?: QuotationStatus;
    issueDate?: string;
    validUntil?: string | null;
    lineItems?: Array<{
      serviceCategoryId?: string | null;
      title: string;
      description?: string;
      feeType?: QuotationFeeType;
      qty: number;
      rate: number;
    }>;
    discount?: number;
    includedRequiredDocs?: string[];
    notes?: string;
    termsAndConditions?: string;
  }
): Promise<QuotationDTO> {
  if (!Types.ObjectId.isValid(quotationId)) {
    throw new ApiError(404, 'QUOTATION_NOT_FOUND', 'Quotation was not found.');
  }

  await withTransaction(async (session) => {
    const existing = await Quotation.findById(quotationId).session(session);
    if (!existing) {
      throw new ApiError(404, 'QUOTATION_NOT_FOUND', 'Quotation was not found.');
    }
    if (existing.status === 'CONVERTED') {
      throw new ApiError(
        400,
        'QUOTATION_LOCKED',
        'Converted quotations are locked and cannot be edited.'
      );
    }

    if (input.status === 'CONVERTED') {
      throw new ApiError(
        400,
        'USE_CONVERT_ENDPOINT',
        'Use the Convert action to generate Tasks and Invoice from this quotation.'
      );
    }

    const patch: Record<string, unknown> = {
      lastUpdatedById: new Types.ObjectId(actor.id),
    };

    if (input.clientId !== undefined) {
      if (!Types.ObjectId.isValid(input.clientId)) {
        throw new ApiError(404, 'CLIENT_NOT_FOUND', 'Selected NGO client or lead was not found.');
      }
      const c = await Client.findById(input.clientId).session(session);
      if (!c) {
        throw new ApiError(404, 'CLIENT_NOT_FOUND', 'Selected NGO client or lead was not found.');
      }
      patch.clientId = c._id;
    }

    if (input.title !== undefined) patch.title = input.title.trim();
    if (input.status !== undefined) patch.status = input.status;
    if (input.issueDate !== undefined) {
      patch.issueDate = parseRequiredDate(input.issueDate, 'issue date');
    }
    if (input.validUntil !== undefined) {
      patch.validUntil = parseOptionalDate(input.validUntil, 'validity date');
    }
    if (input.includedRequiredDocs !== undefined) {
      patch.includedRequiredDocs = input.includedRequiredDocs.map((d) => d.trim()).filter(Boolean);
    }
    if (input.notes !== undefined) patch.notes = input.notes.trim();
    if (input.termsAndConditions !== undefined) {
      patch.termsAndConditions = input.termsAndConditions.trim();
    }

    const nextItems = input.lineItems
      ? input.lineItems.map((li) => {
          const qty = Math.max(1, Number(li.qty) || 1);
          const rate = Math.max(0, Number(li.rate) || 0);
          return {
            serviceCategoryId:
              li.serviceCategoryId && Types.ObjectId.isValid(li.serviceCategoryId)
                ? new Types.ObjectId(li.serviceCategoryId)
                : null,
            title: li.title.trim(),
            description: (li.description || '').trim(),
            feeType: li.feeType || ('PROFESSIONAL' as QuotationFeeType),
            qty,
            rate,
            amount: Math.round(qty * rate * 100) / 100,
          };
        })
      : existing.lineItems;

    const nextDiscount = input.discount !== undefined ? input.discount : existing.discount;
    const totals = computeQuotationTotals(nextItems, nextDiscount);

    if (nextDiscount > totals.subtotal) {
      throw new ApiError(
        400,
        'VALIDATION_ERROR',
        'Discount cannot exceed quotation subtotal.'
      );
    }

    if (input.lineItems) {
      patch.lineItems = nextItems;
    }
    if (input.lineItems || input.discount !== undefined) {
      patch.subtotal = totals.subtotal;
      patch.discount = totals.discount;
      patch.totalAmount = totals.totalAmount;
    }

    await Quotation.updateOne(
      { _id: quotationId },
      { $set: patch },
      { session: session ?? undefined }
    );
  });

  return getQuotationById(quotationId);
}

export async function deleteQuotationRecord(actor: AuthUserDTO, quotationId: string): Promise<void> {
  if (actor.role !== 'ADMIN') {
    throw new ApiError(403, 'FORBIDDEN', 'Only admins can delete quotations.');
  }
  if (!Types.ObjectId.isValid(quotationId)) {
    throw new ApiError(404, 'QUOTATION_NOT_FOUND', 'Quotation was not found.');
  }
  await connectDB();
  const existing = await Quotation.findById(quotationId).lean();
  if (!existing) {
    throw new ApiError(404, 'QUOTATION_NOT_FOUND', 'Quotation was not found.');
  }
  if (existing.status === 'CONVERTED') {
    throw new ApiError(
      400,
      'QUOTATION_CONVERTED',
      'Converted quotations cannot be deleted because linked tasks or invoice exist.'
    );
  }
  await Quotation.findByIdAndDelete(quotationId);
}

export async function convertQuotationRecord(
  actor: AuthUserDTO,
  quotationId: string,
  input: {
    createTasks: boolean;
    createInvoice: boolean;
    convertLeadToClient: boolean;
    taskDueDate?: string | null;
    invoiceDueDate?: string | null;
    initialOwnerId?: string | null;
    initialInstallment?: {
      amount: number;
      mode: PaymentMode;
      reference?: string;
      paidAt: string;
      note?: string;
    };
  }
): Promise<{
  quotation: QuotationDTO;
  createdTaskIds: string[];
  createdInvoiceId: string | null;
  createdInvoiceCode: string | null;
}> {
  if (!Types.ObjectId.isValid(quotationId)) {
    throw new ApiError(404, 'QUOTATION_NOT_FOUND', 'Quotation was not found.');
  }

  if (!input.createTasks && !input.createInvoice) {
    throw new ApiError(
      400,
      'NOTHING_TO_CONVERT',
      'Select at least one conversion target (Create Tasks or Create Invoice).'
    );
  }

  const parsedInvoiceDue = parseOptionalDate(input.invoiceDueDate ?? null, 'invoice due date');
  const parsedTaskDue = input.taskDueDate
    ? parseRequiredDate(input.taskDueDate, 'task due date')
    : null;
  const initialPaidDate = input.initialInstallment
    ? parseRequiredDate(input.initialInstallment.paidAt, 'payment date')
    : null;

  const result = await withTransaction(async (session) => {
    const quotation = await Quotation.findById(quotationId).session(session);
    if (!quotation) {
      throw new ApiError(404, 'QUOTATION_NOT_FOUND', 'Quotation was not found.');
    }
    if (quotation.status === 'CONVERTED') {
      throw new ApiError(409, 'ALREADY_CONVERTED', 'This quotation has already been converted.');
    }
    if (quotation.status === 'DECLINED') {
      throw new ApiError(
        400,
        'QUOTATION_DECLINED',
        'Declined quotations cannot be converted. Re-open to Draft or Sent first.'
      );
    }

    const client = await Client.findById(quotation.clientId).session(session);
    if (!client) {
      throw new ApiError(404, 'CLIENT_NOT_FOUND', 'Client associated with quotation not found.');
    }

    const now = new Date();
    if (client.clientType === 'LEAD' && input.convertLeadToClient) {
      await Client.updateOne(
        { _id: client._id },
        { $set: { clientType: 'CLIENT', lastActivityAt: now } },
        { session: session ?? undefined }
      );
      client.clientType = 'CLIENT';
    }

    if (input.createTasks && client.clientType === 'LEAD') {
      throw new ApiError(
        400,
        'CLIENT_IS_LEAD',
        'Enable "Convert Lead to Active Client" to create workflow tasks.'
      );
    }

    const createdTaskIds: Types.ObjectId[] = [];
    if (input.createTasks) {
      const taskItems = quotation.lineItems.filter((li) => Boolean(li.serviceCategoryId));
      const serviceDocs =
        taskItems.length > 0
          ? await ServiceCategory.find({
              _id: { $in: taskItems.map((li) => li.serviceCategoryId) },
            })
              .session(session)
              .lean()
          : [];
      const serviceMap = new Map(serviceDocs.map((s) => [String(s._id), s]));

      for (const li of taskItems) {
        if (!li.serviceCategoryId) continue;
        const svc = serviceMap.get(String(li.serviceCategoryId));
        if (!svc) continue;
        const dueDateStr = parsedTaskDue
          ? parsedTaskDue.toISOString()
          : calculateDueDateFromDuration(svc.durationDays, 7);

        const createdTask = await createTaskRecord(
          actor,
          {
            description: li.description
              ? `${li.title} — ${li.description} (From Quotation ${quotation.code})`
              : `Converted from Quotation ${quotation.code}: ${li.title}`,
            clientId: String(client._id),
            serviceCategoryId: String(svc._id),
            initialOwnerId: input.initialOwnerId || null,
            dueDate: dueDateStr,
          },
          { session }
        );
        createdTaskIds.push(createdTask._id as Types.ObjectId);
      }
    }

    if (createdTaskIds.length === 0 && !input.createInvoice) {
      throw new ApiError(
        400,
        'NOTHING_TO_CONVERT',
        'No linked catalog services were found to create tasks. Enable "Create Invoice" to convert this quotation.'
      );
    }

    let createdInvoiceId: Types.ObjectId | null = null;
    let createdInvoiceCode: string | null = null;

    if (input.createInvoice) {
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
                note: input.initialInstallment.note || `Advance against ${quotation.code}`,
                recordedById: new Types.ObjectId(actor.id),
                recordedByName: actor.name,
              },
            ]
          : [];

      const paidAmount = installments.reduce((sum, item) => sum + item.amount, 0);
      if (paidAmount > quotation.totalAmount) {
        throw new ApiError(
          400,
          'OVERPAYMENT',
          'Initial payment cannot exceed the quotation total.'
        );
      }
      const status = computePaymentStatus(quotation.totalAmount, paidAmount);

      const [inv] = await PaymentRecord.create(
        [
          {
            code,
            clientId: client._id,
            taskId: createdTaskIds[0] ?? null,
            quotationId: quotation._id,
            title: quotation.title,
            lineItems: quotation.lineItems.map((li) => ({
              title: li.title,
              description: li.description,
              feeType: li.feeType,
              qty: li.qty,
              rate: li.rate,
              amount: li.amount,
            })),
            discount: quotation.discount,
            billedAmount: quotation.totalAmount,
            paidAmount,
            status,
            dueDate: parsedInvoiceDue,
            notes: quotation.notes || `Converted from Quotation ${quotation.code}`,
            installments,
            createdById: new Types.ObjectId(actor.id),
            createdByName: actor.name,
            lastUpdatedById: new Types.ObjectId(actor.id),
          },
        ],
        { session: session ?? undefined }
      );

      createdInvoiceId = inv._id as Types.ObjectId;
      createdInvoiceCode = inv.code;
    }

    const updated = await Quotation.findOneAndUpdate(
      { _id: quotationId, status: { $nin: ['CONVERTED', 'DECLINED'] } },
      {
        $set: {
          status: 'CONVERTED',
          convertedPaymentId: createdInvoiceId,
          convertedTaskIds: createdTaskIds,
          convertedAt: now,
          lastUpdatedById: new Types.ObjectId(actor.id),
        },
      },
      { new: true, session: session ?? undefined }
    );

    if (!updated) {
      throw new ApiError(
        409,
        'QUOTATION_CONFLICT',
        'Quotation was modified concurrently. Please refresh and try again.'
      );
    }

    return {
      createdTaskIds: createdTaskIds.map((id) => String(id)),
      createdInvoiceId: createdInvoiceId ? String(createdInvoiceId) : null,
      createdInvoiceCode,
    };
  });

  const quotation = await getQuotationById(quotationId);
  return {
    quotation,
    ...result,
  };
}

export async function getQuotationsWorkspaceData(
  params: QuotationFilterParams = { page: 1, limit: 25 }
): Promise<{
  quotations: QuotationDTO[];
  kpis: QuotationSummaryKPI;
  pagination: PaginationMeta;
  clients: Array<{
    id: string;
    name: string;
    clientType: ClientType;
    orgType: OrgType;
    registrationNumber: string;
    contactPerson: string;
    phone: string;
    email: string;
    city: string;
  }>;
  services: Array<{
    id: string;
    name: string;
    price: number | null;
    durationDays: number | null;
    requiredDocuments: string[];
    defaultChecklistSteps: string[];
  }>;
  employees: Array<{ id: string; name: string }>;
  billingProfile: BillingProfileDTO;
}> {
  await connectDB();

  const [{ quotations, kpis, pagination }, clientDocs, serviceDocs, employeeDocs, billingProfile] =
    await Promise.all([
      listAllQuotations({ page: params.page ?? 1, limit: params.limit ?? 25, ...params }),
      Client.find({ status: 'ACTIVE' })
        .select('name clientType orgType registrationNumber contactPerson phone contacts email city')
        .sort({ name: 1 })
        .lean(),
      ServiceCategory.find({ isActive: true })
        .select('name price feeStructure durationDays requiredDocuments defaultChecklistSteps')
        .sort({ sortOrder: 1, name: 1 })
        .lean(),
      User.find({ status: 'ACTIVE' }).select('name').sort({ name: 1 }).lean(),
      getBillingProfile(),
    ]);

  return {
    quotations,
    kpis,
    pagination,
    clients: clientDocs.map((c) => ({
      id: String(c._id),
      name: c.name,
      clientType: c.clientType || 'CLIENT',
      orgType: c.orgType || 'TRUST',
      registrationNumber: c.registrationNumber || '',
      contactPerson: c.contactPerson || '',
      phone: c.phone || '',
      email: c.email || '',
      city: c.city || '',
    })),
    services: serviceDocs.map((s) => ({
      id: String(s._id),
      name: s.name,
      price: typeof s.price === 'number' ? s.price : null,
      feeStructure: Array.isArray(s.feeStructure) ? s.feeStructure : [],
      durationDays: typeof s.durationDays === 'number' ? s.durationDays : null,
      requiredDocuments: Array.isArray(s.requiredDocuments) ? s.requiredDocuments : [],
      defaultChecklistSteps: Array.isArray(s.defaultChecklistSteps) ? s.defaultChecklistSteps : [],
    })),
    employees: employeeDocs.map((u) => ({
      id: String(u._id),
      name: u.name,
    })),
    billingProfile,
  };
}
