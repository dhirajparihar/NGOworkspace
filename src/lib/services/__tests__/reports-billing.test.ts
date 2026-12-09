import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import mongoose from 'mongoose';
import { MongoMemoryReplSet } from 'mongodb-memory-server';
import {
  Client,
  Counter,
  PaymentRecord,
  Quotation,
  ServiceCategory,
  Task,
  User,
  WorkspaceSettings,
} from '@/models';
import { hashPassword } from '@/lib/auth/password';
import { getBillingAnalytics } from '@/lib/services/reports-billing-service';

let replset: MongoMemoryReplSet;

beforeAll(async () => {
  replset = await MongoMemoryReplSet.create({ replSet: { count: 1 } });
  process.env.MONGODB_URI = replset.getUri();
  await mongoose.connect(replset.getUri());
  await WorkspaceSettings.create({ key: 'default' });
  await Counter.create({ _id: 'task_code', seq: 300 });
});

afterAll(async () => {
  await mongoose.disconnect();
  if (replset) await replset.stop();
});

describe('Reports Revenue & Billing Analytics', () => {
  it('aggregates invoiced revenue, collections by mode, quote funnel, overdue aging, and service revenue', async () => {
    const pwHash = await hashPassword('Secret123!');
    const admin = await User.create({
      name: 'Report Admin',
      email: 'reports@ngojankari.in',
      role: 'ADMIN',
      passwordHash: pwHash,
    });

    const client = await Client.create({
      name: 'Narmada Foundation',
      clientType: 'CLIENT',
      orgType: 'TRUST',
      contactPerson: 'Vikram',
      phone: '9826011122',
      status: 'ACTIVE',
    });

    const [svc12A, svcFcra] = await ServiceCategory.create([
      { name: 'Permanent 12A', price: 15000, durationDays: 10 },
      { name: 'FCRA Filing', price: 20000, durationDays: 15 },
    ]);

    const task1 = await Task.create({
      code: 'TSK-301',
      title: '12A Filing',
      clientId: client._id,
      serviceCategoryId: svc12A._id,
      createdById: admin._id,
      currentOwnerId: admin._id,
      status: 'IN_PROGRESS',
      priority: 'MEDIUM',
      dueDate: new Date('2026-12-20T00:00:00.000Z'),
      lastUpdatedById: admin._id,
    });

    const now = new Date('2026-12-09T12:00:00.000+05:30');
    const since = new Date('2026-11-09T12:00:00.000+05:30');

    await Quotation.create([
      {
        code: 'QT-101',
        clientId: client._id,
        title: '12A Proposal',
        status: 'CONVERTED',
        issueDate: now,
        lineItems: [
          {
            serviceCategoryId: svc12A._id,
            title: '12A',
            feeType: 'PROFESSIONAL',
            qty: 1,
            rate: 15000,
            amount: 15000,
          },
        ],
        subtotal: 15000,
        discount: 0,
        totalAmount: 15000,
        createdById: admin._id,
        createdByName: admin.name,
        lastUpdatedById: admin._id,
        createdAt: now,
      },
      {
        code: 'QT-102',
        clientId: client._id,
        title: 'FCRA Proposal',
        status: 'SENT',
        issueDate: now,
        validUntil: new Date('2026-12-25T00:00:00.000Z'),
        lineItems: [
          {
            serviceCategoryId: svcFcra._id,
            title: 'FCRA',
            feeType: 'PROFESSIONAL',
            qty: 1,
            rate: 20000,
            amount: 20000,
          },
        ],
        subtotal: 20000,
        discount: 0,
        totalAmount: 20000,
        createdById: admin._id,
        createdByName: admin.name,
        lastUpdatedById: admin._id,
        createdAt: now,
      },
    ]);

    await PaymentRecord.create([
      {
        code: 'INV-101',
        clientId: client._id,
        taskId: task1._id,
        title: '12A Fee',
        billedAmount: 15000,
        paidAmount: 10000,
        status: 'PARTIAL',
        dueDate: new Date('2026-12-01T00:00:00.000+05:30'), // 8 days overdue -> 1-15 bucket
        installments: [
          {
            _id: new mongoose.Types.ObjectId(),
            receiptNo: 'RCP-101',
            amount: 6000,
            mode: 'UPI',
            reference: 'UPI/1',
            paidAt: new Date('2026-12-02T10:00:00.000+05:30'),
            recordedById: admin._id,
            recordedByName: admin.name,
          },
          {
            _id: new mongoose.Types.ObjectId(),
            receiptNo: 'RCP-102',
            amount: 4000,
            mode: 'BANK_TRANSFER',
            reference: 'NEFT/2',
            paidAt: new Date('2026-12-05T10:00:00.000+05:30'),
            recordedById: admin._id,
            recordedByName: admin.name,
          },
        ],
        createdById: admin._id,
        createdByName: admin.name,
        lastUpdatedById: admin._id,
        createdAt: now,
      },
      {
        code: 'INV-102',
        clientId: client._id,
        title: 'Retainer Overdue Long',
        billedAmount: 8000,
        paidAmount: 0,
        status: 'UNPAID',
        dueDate: new Date('2026-10-15T00:00:00.000+05:30'), // 55 days overdue -> 31+ bucket
        createdById: admin._id,
        createdByName: admin.name,
        lastUpdatedById: admin._id,
        createdAt: now,
      },
    ]);

    const analytics = await getBillingAnalytics({ since, now });

    expect(analytics.kpis.invoicedInPeriod).toBe(23000);
    expect(analytics.kpis.invoicesCountInPeriod).toBe(2);
    expect(analytics.kpis.collectedInPeriod).toBe(10000);
    expect(analytics.kpis.receiptsCountInPeriod).toBe(2);
    expect(analytics.kpis.outstandingTotal).toBe(13000);
    expect(analytics.kpis.overdueAmount).toBe(13000);
    expect(analytics.kpis.overdueCount).toBe(2);
    expect(analytics.kpis.quoteConversionRatePct).toBe(50);
    expect(analytics.kpis.openPipelineValue).toBe(20000);

    expect(analytics.collectionsByMode).toHaveLength(2);
    expect(analytics.collectionsByMode[0]).toMatchObject({ mode: 'UPI', amount: 6000, sharePct: 60 });
    expect(analytics.collectionsByMode[1]).toMatchObject({
      mode: 'BANK_TRANSFER',
      amount: 4000,
      sharePct: 40,
    });

    expect(analytics.overdueAging[0]).toMatchObject({ bucket: '1-15', count: 1, amount: 5000 });
    expect(analytics.overdueAging[2]).toMatchObject({ bucket: '31+', count: 1, amount: 8000 });

    expect(analytics.serviceRevenue).toHaveLength(2);
    expect(analytics.serviceRevenue[0].name).toBe('Permanent 12A');

    // Service-filtered query isolates Permanent 12A cleanly
    const filtered = await getBillingAnalytics({
      since,
      now,
      serviceId: String(svc12A._id),
    });
    expect(filtered.kpis.invoicedInPeriod).toBe(15000);
    expect(filtered.kpis.collectedInPeriod).toBe(10000);
    expect(filtered.kpis.quoteConversionRatePct).toBe(100);
  });

  it('splits multi-service quotation revenue proportionally across services and filters', async () => {
    await Promise.all([
      PaymentRecord.deleteMany({}),
      Quotation.deleteMany({}),
      Task.deleteMany({}),
    ]);

    const admin = (await User.findOne({ email: 'reports@ngojankari.in' }).lean())!;
    const client = (await Client.findOne({ name: 'Narmada Foundation' }).lean())!;
    const svc12A = (await ServiceCategory.findOne({ name: 'Permanent 12A' }).lean())!;
    const svcFCRA = (await ServiceCategory.findOne({ name: 'FCRA Filing' }).lean())!;

    const since = new Date('2026-12-01T00:00:00.000+05:30');
    const now = new Date('2026-12-09T12:00:00.000+05:30');

    const primary12ATask = await Task.create({
      code: 'TSK-399',
      title: '12A Task from Combined Quote',
      clientId: client._id,
      serviceCategoryId: svc12A._id,
      createdById: admin._id,
      currentOwnerId: admin._id,
      status: 'IN_PROGRESS',
      priority: 'HIGH',
      dueDate: now,
      lastUpdatedById: admin._id,
      createdAt: now,
    });

    // Multi-service quotation: 12A (₹10,000 = 1/3) + FCRA (₹20,000 = 2/3) = ₹30,000 total
    const comboQuote = await Quotation.create({
      code: 'QT-399',
      clientId: client._id,
      title: '12A + FCRA Combo Proposal',
      status: 'CONVERTED',
      issueDate: now,
      lineItems: [
        {
          serviceCategoryId: svc12A._id,
          title: 'Permanent 12A',
          feeType: 'PROFESSIONAL',
          qty: 1,
          rate: 10000,
          amount: 10000,
        },
        {
          serviceCategoryId: svcFCRA._id,
          title: 'FCRA Filing',
          feeType: 'PROFESSIONAL',
          qty: 1,
          rate: 20000,
          amount: 20000,
        },
      ],
      subtotal: 30000,
      discount: 0,
      totalAmount: 30000,
      linkedTaskId: primary12ATask._id,
      createdById: admin._id,
      createdByName: admin.name,
      lastUpdatedById: admin._id,
      createdAt: now,
    });

    await PaymentRecord.create({
      code: 'INV-399',
      clientId: client._id,
      taskId: primary12ATask._id,
      quotationId: comboQuote._id,
      title: '12A + FCRA Combined Invoice',
      billedAmount: 30000,
      paidAmount: 15000,
      status: 'PARTIAL',
      installments: [
        {
          _id: new mongoose.Types.ObjectId(),
          receiptNo: 'RCP-399',
          amount: 15000,
          mode: 'UPI',
          reference: 'UPI/399',
          paidAt: new Date('2026-12-06T12:00:00.000+05:30'),
          recordedById: admin._id,
          recordedByName: admin.name,
        },
      ],
      createdById: admin._id,
      createdByName: admin.name,
      lastUpdatedById: admin._id,
      createdAt: now,
    });

    const overall = await getBillingAnalytics({ since, now });
    const row12A = overall.serviceRevenue.find((r) => r.name === 'Permanent 12A');
    const rowFCRA = overall.serviceRevenue.find((r) => r.name === 'FCRA Filing');

    expect(row12A).toMatchObject({ billed: 10000, collected: 5000, pending: 5000 });
    expect(rowFCRA).toMatchObject({ billed: 20000, collected: 10000, pending: 10000 });

    const onlyFCRA = await getBillingAnalytics({
      since,
      now,
      serviceId: String(svcFCRA._id),
    });
    expect(onlyFCRA.kpis.invoicedInPeriod).toBe(20000);
    expect(onlyFCRA.kpis.collectedInPeriod).toBe(10000);
    expect(onlyFCRA.kpis.outstandingTotal).toBe(10000);
    expect(onlyFCRA.serviceRevenue).toHaveLength(1);
    expect(onlyFCRA.serviceRevenue[0].name).toBe('FCRA Filing');
  });
});
