import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import mongoose from 'mongoose';
import { MongoMemoryReplSet } from 'mongodb-memory-server';
import {
  Client,
  Counter,
  PaymentRecord,
  ServiceCategory,
  Task,
  User,
  WorkspaceSettings,
} from '@/models';
import { hashPassword } from '@/lib/auth/password';
import {
  convertQuotationRecord,
  createQuotationRecord,
  deleteQuotationRecord,
  listAllQuotations,
  updateQuotationRecord,
} from '@/lib/services/quotation-service';
import { getPaymentById } from '@/lib/services/payment-service';
import { AuthUserDTO } from '@/lib/auth/session';

let replset: MongoMemoryReplSet;

beforeAll(async () => {
  replset = await MongoMemoryReplSet.create({ replSet: { count: 1 } });
  process.env.MONGODB_URI = replset.getUri();
  await mongoose.connect(replset.getUri());
  await WorkspaceSettings.create({ key: 'default' });
  await Counter.create({ _id: 'task_code', seq: 200 });
});

afterAll(async () => {
  await mongoose.disconnect();
  if (replset) await replset.stop();
});

describe('NGO Quotation Lifecycle & Atomic Conversion', () => {
  it('creates QT-### quotations, updates line items, promotes Lead -> Client, and converts into Tasks + INV-### + RCP-###', async () => {
    const pwHash = await hashPassword('Secret123!');
    const [adminDoc, empDoc] = await User.create([
      {
        name: 'Elena Admin',
        email: 'elena.qt@ngo.org',
        role: 'ADMIN',
        passwordHash: pwHash,
      },
      {
        name: 'Neha Consultant',
        email: 'neha.qt@ngo.org',
        role: 'EMPLOYEE',
        passwordHash: pwHash,
      },
    ]);

    const admin: AuthUserDTO = {
      id: String(adminDoc._id),
      name: adminDoc.name,
      email: adminDoc.email,
      phone: '',
      title: 'Director',
      role: 'ADMIN',
      mustChangePassword: false,
    };

    const employee: AuthUserDTO = {
      id: String(empDoc._id),
      name: empDoc.name,
      email: empDoc.email,
      phone: '',
      title: 'Consultant',
      role: 'EMPLOYEE',
      mustChangePassword: false,
    };

    const lead = await Client.create({
      name: 'Gramoday Seva Trust',
      clientType: 'LEAD',
      orgType: 'TRUST',
      contactPerson: 'Ramesh',
      phone: '9826012345',
      city: 'Indore',
      status: 'ACTIVE',
    });

    const svc12A = await ServiceCategory.create({
      name: 'Permanent 12A',
      price: 12000,
      durationDays: 14,
      requiredDocuments: ['Trust Deed', 'PAN Card'],
      defaultChecklistSteps: ['Check Form 10AB'],
    });

    // 1. Employee creates Quotation with catalog service + statutory challan
    const qt1 = await createQuotationRecord(employee, {
      clientId: String(lead._id),
      title: '12A Registration & Challan Proposal',
      status: 'SENT',
      lineItems: [
        {
          serviceCategoryId: String(svc12A._id),
          title: 'Permanent 12A Filing',
          description: 'Complete Form 10AB submission',
          feeType: 'PROFESSIONAL',
          qty: 1,
          rate: 12000,
        },
        {
          serviceCategoryId: null,
          title: 'Statutory Stamp / Govt Challan',
          description: 'Payable at actuals',
          feeType: 'STATUTORY',
          qty: 1,
          rate: 3000,
        },
      ],
      discount: 1000,
      includedRequiredDocs: ['Trust Deed', 'PAN Card'],
    });

    expect(qt1.code).toBe('QT-101');
    expect(qt1.subtotal).toBe(15000);
    expect(qt1.totalAmount).toBe(14000);
    expect(qt1.professionalTotal).toBe(12000);
    expect(qt1.statutoryTotal).toBe(3000);
    expect(qt1.clientType).toBe('LEAD');

    // 2. Update status to ACCEPTED
    const qtAccepted = await updateQuotationRecord(employee, qt1.id, { status: 'ACCEPTED' });
    expect(qtAccepted.status).toBe('ACCEPTED');

    // 3. Atomic Conversion: Lead -> Client + 1 Task (since 1 item links ServiceCategory) + INV-101 + RCP-101 advance
    const converted = await convertQuotationRecord(employee, qt1.id, {
      createTasks: true,
      createInvoice: true,
      convertLeadToClient: true,
      initialOwnerId: employee.id,
      invoiceDueDate: '2026-12-30',
      initialInstallment: {
        amount: 5000,
        mode: 'UPI',
        reference: 'UPI/ADV/777',
        paidAt: '2026-12-06',
      },
    });

    expect(converted.quotation.status).toBe('CONVERTED');
    expect(converted.createdTaskIds).toHaveLength(1);
    expect(converted.createdInvoiceCode).toBe('INV-101');

    // Lead should now be promoted to CLIENT
    const refreshedClient = await Client.findById(lead._id).lean();
    expect(refreshedClient?.clientType).toBe('CLIENT');

    // Task was created with description & checklist
    const task = await Task.findById(converted.createdTaskIds[0]).lean();
    expect(task?.description).toContain('Permanent 12A Filing');
    expect(task?.checklist).toHaveLength(1);

    // Invoice carries lineItems, discount, quotationId, and RCP-101 receipt
    const invoice = await getPaymentById(converted.createdInvoiceId!);
    expect(invoice.code).toBe('INV-101');
    expect(invoice.billedAmount).toBe(14000);
    expect(invoice.paidAmount).toBe(5000);
    expect(invoice.balanceAmount).toBe(9000);
    expect(invoice.lineItems).toHaveLength(2);
    expect(invoice.discount).toBe(1000);
    expect(invoice.quotationId).toBe(qt1.id);
    expect(invoice.installments[0].receiptNo).toBe('RCP-101');

    // 4. Re-converting or editing converted quotation must fail cleanly
    await expect(
      convertQuotationRecord(employee, qt1.id, {
        createTasks: true,
        createInvoice: true,
        convertLeadToClient: false,
      })
    ).rejects.toMatchObject({ status: 409, code: 'ALREADY_CONVERTED' });

    await expect(deleteQuotationRecord(admin, qt1.id)).rejects.toMatchObject({
      status: 400,
      code: 'QUOTATION_CONVERTED',
    });

    // 5. Employee cannot delete quotations, but Admin can delete draft quotation cleanly
    const qt2 = await createQuotationRecord(employee, {
      clientId: String(lead._id),
      title: 'Draft Only',
      lineItems: [{ title: 'Consultation', feeType: 'PROFESSIONAL', qty: 1, rate: 1000 }],
    });
    expect(qt2.code).toBe('QT-102');
    await expect(deleteQuotationRecord(employee, qt2.id)).rejects.toMatchObject({
      status: 403,
      code: 'FORBIDDEN',
    });
    await deleteQuotationRecord(admin, qt2.id);

    const list = await listAllQuotations();
    expect(list.quotations).toHaveLength(1);
    expect(list.kpis.convertedValue).toBe(14000);
    expect(await PaymentRecord.countDocuments()).toBe(1);

    // 6. Server-side pagination + search + sorting
    const qt3 = await createQuotationRecord(employee, {
      clientId: String(lead._id),
      title: 'FCRA Advisory Quote',
      status: 'SENT',
      lineItems: [{ title: 'FCRA Consulting', feeType: 'PROFESSIONAL', qty: 1, rate: 25000 }],
    });
    const qt4 = await createQuotationRecord(employee, {
      clientId: String(lead._id),
      title: 'CSR-1 Filing Quote',
      status: 'DRAFT',
      lineItems: [{ title: 'CSR-1 Registration', feeType: 'PROFESSIONAL', qty: 1, rate: 4500 }],
    });

    const p1 = await listAllQuotations({ sort: 'total_desc', page: 1, limit: 2 });
    expect(p1.quotations).toHaveLength(2);
    expect(p1.quotations[0].code).toBe(qt3.code); // 25000 first
    expect(p1.quotations[1].code).toBe(qt1.code); // 14000 second
    expect(p1.pagination).toEqual({ page: 1, limit: 2, totalItems: 3, totalPages: 2 });
    expect(p1.kpis.totalCount).toBe(3);

    const p2 = await listAllQuotations({ sort: 'total_desc', page: 2, limit: 2 });
    expect(p2.quotations).toHaveLength(1);
    expect(p2.quotations[0].code).toBe(qt4.code);

    const qSearch = await listAllQuotations({ q: 'CSR-1', page: 1, limit: 10 });
    expect(qSearch.quotations).toHaveLength(1);
    expect(qSearch.quotations[0].code).toBe(qt4.code);

    // 7. Partial PATCH discount > subtotal fails with 400 VALIDATION_ERROR (does not silently clamp)
    await expect(
      updateQuotationRecord(employee, qt3.id, { discount: 30000 })
    ).rejects.toMatchObject({ status: 400, code: 'VALIDATION_ERROR' });

    // 8. Custom-only quotation cannot lock as CONVERTED with 0 tasks and createInvoice: false
    const qtCustomOnly = await createQuotationRecord(employee, {
      clientId: String(lead._id),
      title: 'Custom Advisory Quote',
      lineItems: [{ title: 'Custom Advisory', feeType: 'PROFESSIONAL', qty: 1, rate: 5000 }],
    });
    await expect(
      convertQuotationRecord(employee, qtCustomOnly.id, {
        createTasks: true,
        createInvoice: false,
        convertLeadToClient: false,
      })
    ).rejects.toMatchObject({ status: 400, code: 'NOTHING_TO_CONVERT' });
  });
});
