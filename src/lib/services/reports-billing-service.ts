import { Types } from 'mongoose';
import { connectDB } from '@/lib/db';
import { PaymentRecord, Quotation, ServiceCategory, Task } from '@/models';
import {
  PAYMENT_MODE_LABELS,
  PAYMENT_MODES,
  PaymentMode,
  QuotationStatus,
} from '@/models/constants';
import { isPaymentOverdue } from '@/lib/payments/payment-helpers';
import { isQuotationExpired } from '@/lib/billing/quotation-helpers';

export interface BillingAnalyticsDTO {
  kpis: {
    invoicedInPeriod: number;
    invoicesCountInPeriod: number;
    collectedInPeriod: number;
    receiptsCountInPeriod: number;
    collectionRatePct: number;
    outstandingTotal: number;
    overdueAmount: number;
    overdueCount: number;
    quoteConversionRatePct: number;
    convertedQuotesCount: number;
    openPipelineValue: number;
  };
  monthlyTrend: Array<{
    key: string;
    label: string;
    billed: number;
    collected: number;
  }>;
  quotationFunnel: Array<{
    status: string;
    label: string;
    count: number;
    value: number;
    href: string;
    toneClass: string;
  }>;
  collectionsByMode: Array<{
    mode: PaymentMode;
    label: string;
    amount: number;
    count: number;
    sharePct: number;
  }>;
  overdueAging: Array<{
    bucket: string;
    label: string;
    count: number;
    amount: number;
  }>;
  serviceRevenue: Array<{
    name: string;
    invoiceCount: number;
    billed: number;
    collected: number;
    pending: number;
  }>;
}

const IST_DATE_KEY_FMT = new Intl.DateTimeFormat('en-CA', {
  timeZone: 'Asia/Kolkata',
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
});

const IST_MONTH_SHORT_FMT = new Intl.DateTimeFormat('en-IN', {
  timeZone: 'Asia/Kolkata',
  month: 'short',
  year: '2-digit',
});

function toIstDateKey(date: Date): string {
  return IST_DATE_KEY_FMT.format(date);
}

function toIstMonthKey(date: Date): string {
  return IST_DATE_KEY_FMT.format(date).slice(0, 7);
}

function istKeyDayDiff(earlierKey: string, laterKey: string): number {
  const [y1, m1, d1] = earlierKey.split('-').map(Number);
  const [y2, m2, d2] = laterKey.split('-').map(Number);
  const ms1 = Date.UTC(y1, m1 - 1, d1);
  const ms2 = Date.UTC(y2, m2 - 1, d2);
  return Math.round((ms2 - ms1) / 86_400_000);
}

function getLastSixIstMonths(now: Date): Array<{ key: string; label: string }> {
  const todayKey = toIstDateKey(now);
  const [yStr, mStr] = todayKey.split('-');
  const currentYear = Number(yStr);
  const currentMonth = Number(mStr); // 1-12

  const months: Array<{ key: string; label: string }> = [];
  for (let offset = 5; offset >= 0; offset--) {
    const totalMonths = currentYear * 12 + (currentMonth - 1) - offset;
    const yr = Math.floor(totalMonths / 12);
    const mo = (totalMonths % 12) + 1;
    const key = `${yr}-${String(mo).padStart(2, '0')}`;
    const sampleDate = new Date(`${key}-15T12:00:00.000+05:30`);
    months.push({
      key,
      label: IST_MONTH_SHORT_FMT.format(sampleDate),
    });
  }
  return months;
}

export async function getBillingAnalytics(params: {
  since: Date;
  now?: Date;
  serviceId?: string;
  preloadedServices?: Array<{ _id: unknown; name: string }>;
}): Promise<BillingAnalyticsDTO> {
  await connectDB();

  const now = params.now ?? new Date();
  const since = params.since;
  const serviceObjectId =
    params.serviceId && params.serviceId !== 'all' && Types.ObjectId.isValid(params.serviceId)
      ? new Types.ObjectId(params.serviceId)
      : null;

  const sixMonthWindowStart = new Date(`${getLastSixIstMonths(now)[0].key}-01T00:00:00.000+05:30`);

  const [services, allPayments, allQuotations] = await Promise.all([
    params.preloadedServices
      ? Promise.resolve(params.preloadedServices)
      : ServiceCategory.find({}).select('_id name').lean(),
    PaymentRecord.find({})
      .select('taskId quotationId title billedAmount paidAmount status dueDate installments createdAt')
      .lean(),
    Quotation.find({})
      .select('status validUntil totalAmount lineItems createdAt')
      .lean(),
  ]);

  const paymentTaskIds = Array.from(
    new Set(allPayments.map((p) => (p.taskId ? String(p.taskId) : '')).filter(Boolean))
  );
  const linkedTasks =
    paymentTaskIds.length > 0
      ? await Task.find({
          _id: { $in: paymentTaskIds.map((id) => new Types.ObjectId(id)) },
          status: { $ne: 'ARCHIVED' },
        })
          .select('_id serviceCategoryId')
          .lean()
      : [];

  const serviceNameMap = new Map(services.map((s) => [String(s._id), s.name]));
  const taskServiceMap = new Map(
    linkedTasks.map((t) => [String(t._id), String(t.serviceCategoryId)])
  );

  // Map quotationId -> first serviceCategoryId (and set of all serviceCategoryIds)
  const quoteServiceSetMap = new Map<string, Set<string>>();
  const quotePrimaryServiceMap = new Map<string, string>();
  for (const q of allQuotations) {
    const set = new Set<string>();
    for (const li of q.lineItems || []) {
      if (li.serviceCategoryId) {
        const sid = String(li.serviceCategoryId);
        set.add(sid);
        if (!quotePrimaryServiceMap.has(String(q._id))) {
          quotePrimaryServiceMap.set(String(q._id), sid);
        }
      }
    }
    quoteServiceSetMap.set(String(q._id), set);
  }

  const filteredQuotations = serviceObjectId
    ? allQuotations.filter((q) => quoteServiceSetMap.get(String(q._id))?.has(String(serviceObjectId)))
    : allQuotations;

  const filteredPayments = serviceObjectId
    ? allPayments.filter((p) => {
        const taskSvc = p.taskId ? taskServiceMap.get(String(p.taskId)) : null;
        if (taskSvc === String(serviceObjectId)) return true;
        if (p.quotationId && quoteServiceSetMap.get(String(p.quotationId))?.has(String(serviceObjectId))) {
          return true;
        }
        return false;
      })
    : allPayments;

  const nowMs = now.getTime();
  const todayIstKey = toIstDateKey(now);

  // 1. Period Billing & Cashflow Collections KPIs
  let invoicedInPeriod = 0;
  let invoicesCountInPeriod = 0;
  let collectedInPeriod = 0;
  let receiptsCountInPeriod = 0;
  let outstandingTotal = 0;
  let overdueAmount = 0;
  let overdueCount = 0;

  const modeAgg = new Map<PaymentMode, { amount: number; count: number }>(
    PAYMENT_MODES.map((m) => [m, { amount: 0, count: 0 }])
  );

  const agingBuckets = {
    b1_15: { count: 0, amount: 0 },
    b16_30: { count: 0, amount: 0 },
    b31plus: { count: 0, amount: 0 },
  };

  const last6Months = getLastSixIstMonths(now);
  const monthlyMap = new Map(
    last6Months.map((m) => [m.key, { key: m.key, label: m.label, billed: 0, collected: 0 }])
  );

  const serviceRevMap = new Map<
    string,
    { name: string; invoiceCount: number; billed: number; collected: number; pending: number }
  >();

  for (const p of filteredPayments) {
    const isWaived = p.status === 'WAIVED';
    const billed = Number(p.billedAmount ?? 0);
    const paid = Number(p.paidAmount ?? 0);
    const balance = isWaived ? 0 : Math.max(0, billed - paid);

    if (!isWaived && p.createdAt >= since && p.createdAt <= now) {
      invoicedInPeriod += billed;
      invoicesCountInPeriod += 1;
    }

    if (!isWaived && balance > 0) {
      outstandingTotal += balance;
      if (isPaymentOverdue(p.status, p.dueDate, nowMs) && p.dueDate) {
        overdueAmount += balance;
        overdueCount += 1;
        const dueKey = toIstDateKey(new Date(p.dueDate));
        const daysLate = istKeyDayDiff(dueKey, todayIstKey);
        if (daysLate <= 15) {
          agingBuckets.b1_15.count += 1;
          agingBuckets.b1_15.amount += balance;
        } else if (daysLate <= 30) {
          agingBuckets.b16_30.count += 1;
          agingBuckets.b16_30.amount += balance;
        } else {
          agingBuckets.b31plus.count += 1;
          agingBuckets.b31plus.amount += balance;
        }
      }
    }

    if (!isWaived && p.createdAt >= sixMonthWindowStart && p.createdAt <= now) {
      const mKey = toIstMonthKey(new Date(p.createdAt));
      const slot = monthlyMap.get(mKey);
      if (slot) slot.billed += billed;
    }

    // Installments collected in period & monthly cashflow
    for (const inst of p.installments || []) {
      const paidAt = new Date(inst.paidAt);
      const amt = Number(inst.amount ?? 0);

      if (paidAt >= since && paidAt <= now) {
        collectedInPeriod += amt;
        receiptsCountInPeriod += 1;
        const m = modeAgg.get(inst.mode as PaymentMode);
        if (m) {
          m.amount += amt;
          m.count += 1;
        }
      }

      if (paidAt >= sixMonthWindowStart && paidAt <= now) {
        const mKey = toIstMonthKey(paidAt);
        const slot = monthlyMap.get(mKey);
        if (slot) slot.collected += amt;
      }
    }

    // Service revenue grouping
    if (!isWaived) {
      const svcId =
        (p.taskId ? taskServiceMap.get(String(p.taskId)) : undefined) ||
        (p.quotationId ? quotePrimaryServiceMap.get(String(p.quotationId)) : undefined) ||
        'general';
      const svcName =
        svcId === 'general'
          ? 'General / Retainer'
          : serviceNameMap.get(svcId) || 'Other NGO Service';

      const prev = serviceRevMap.get(svcId) || {
        name: svcName,
        invoiceCount: 0,
        billed: 0,
        collected: 0,
        pending: 0,
      };
      prev.invoiceCount += 1;
      prev.billed += billed;
      prev.collected += paid;
      prev.pending += balance;
      serviceRevMap.set(svcId, prev);
    }
  }

  const collectionRatePct =
    invoicedInPeriod > 0 ? Math.min(100, Math.round((collectedInPeriod / invoicedInPeriod) * 100)) : 0;

  // 2. Quotation Funnel & Conversion Rate
  const funnelBuckets = {
    DRAFT: { count: 0, value: 0 },
    SENT: { count: 0, value: 0 },
    ACCEPTED: { count: 0, value: 0 },
    CONVERTED: { count: 0, value: 0 },
    CLOSED_LOST: { count: 0, value: 0 },
  };

  let quotesEvaluatedInPeriod = 0;
  let convertedInPeriod = 0;
  let openPipelineValue = 0;

  for (const q of filteredQuotations) {
    const val = Number(q.totalAmount ?? 0);
    const expired = isQuotationExpired(q.status as QuotationStatus, q.validUntil, nowMs);

    if (q.status === 'DRAFT') {
      funnelBuckets.DRAFT.count += 1;
      funnelBuckets.DRAFT.value += val;
      openPipelineValue += val;
    } else if (q.status === 'SENT' && !expired) {
      funnelBuckets.SENT.count += 1;
      funnelBuckets.SENT.value += val;
      openPipelineValue += val;
    } else if (q.status === 'ACCEPTED') {
      funnelBuckets.ACCEPTED.count += 1;
      funnelBuckets.ACCEPTED.value += val;
      openPipelineValue += val;
    } else if (q.status === 'CONVERTED') {
      funnelBuckets.CONVERTED.count += 1;
      funnelBuckets.CONVERTED.value += val;
    } else {
      funnelBuckets.CLOSED_LOST.count += 1;
      funnelBuckets.CLOSED_LOST.value += val;
    }

    if (q.createdAt >= since && q.createdAt <= now && q.status !== 'DRAFT') {
      quotesEvaluatedInPeriod += 1;
      if (q.status === 'CONVERTED') {
        convertedInPeriod += 1;
      }
    }
  }

  const quoteConversionRatePct =
    quotesEvaluatedInPeriod > 0
      ? Math.round((convertedInPeriod / quotesEvaluatedInPeriod) * 100)
      : 0;

  const totalCollectedModes = Math.max(1, collectedInPeriod);
  const collectionsByMode = PAYMENT_MODES.map((m) => {
    const entry = modeAgg.get(m) || { amount: 0, count: 0 };
    return {
      mode: m,
      label: PAYMENT_MODE_LABELS[m],
      amount: entry.amount,
      count: entry.count,
      sharePct: collectedInPeriod > 0 ? Math.round((entry.amount / totalCollectedModes) * 100) : 0,
    };
  })
    .filter((m) => m.amount > 0 || m.count > 0)
    .sort((a, b) => b.amount - a.amount);

  return {
    kpis: {
      invoicedInPeriod,
      invoicesCountInPeriod,
      collectedInPeriod,
      receiptsCountInPeriod,
      collectionRatePct,
      outstandingTotal,
      overdueAmount,
      overdueCount,
      quoteConversionRatePct,
      convertedQuotesCount: convertedInPeriod,
      openPipelineValue,
    },
    monthlyTrend: last6Months.map((m) => monthlyMap.get(m.key)!),
    quotationFunnel: [
      {
        status: 'DRAFT',
        label: 'Draft Proposals',
        count: funnelBuckets.DRAFT.count,
        value: funnelBuckets.DRAFT.value,
        href: '/admin/quotations',
        toneClass: 'text-on-surface-variant',
      },
      {
        status: 'SENT',
        label: 'Sent to Client',
        count: funnelBuckets.SENT.count,
        value: funnelBuckets.SENT.value,
        href: '/admin/quotations',
        toneClass: 'text-info',
      },
      {
        status: 'ACCEPTED',
        label: 'Accepted (Ready)',
        count: funnelBuckets.ACCEPTED.count,
        value: funnelBuckets.ACCEPTED.value,
        href: '/admin/quotations',
        toneClass: 'text-success',
      },
      {
        status: 'CONVERTED',
        label: 'Converted to Work',
        count: funnelBuckets.CONVERTED.count,
        value: funnelBuckets.CONVERTED.value,
        href: '/admin/quotations',
        toneClass: 'text-primary',
      },
      {
        status: 'CLOSED_LOST',
        label: 'Declined / Expired',
        count: funnelBuckets.CLOSED_LOST.count,
        value: funnelBuckets.CLOSED_LOST.value,
        href: '/admin/quotations',
        toneClass: 'text-error',
      },
    ],
    collectionsByMode,
    overdueAging: [
      {
        bucket: '1-15',
        label: '1–15 days overdue',
        count: agingBuckets.b1_15.count,
        amount: agingBuckets.b1_15.amount,
      },
      {
        bucket: '16-30',
        label: '16–30 days overdue',
        count: agingBuckets.b16_30.count,
        amount: agingBuckets.b16_30.amount,
      },
      {
        bucket: '31+',
        label: '31+ days overdue',
        count: agingBuckets.b31plus.count,
        amount: agingBuckets.b31plus.amount,
      },
    ],
    serviceRevenue: Array.from(serviceRevMap.values()).sort((a, b) => b.billed - a.billed),
  };
}
