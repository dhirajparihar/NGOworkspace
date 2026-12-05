import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import mongoose from 'mongoose';
import { MongoMemoryReplSet } from 'mongodb-memory-server';
import { Client, Counter, ServiceCategory, Task, User, WorkspaceSettings } from '@/models';
import { hashPassword } from '@/lib/auth/password';
import {
  addInstallmentRecord,
  createPaymentRecord,
  deleteInstallmentRecord,
  deletePaymentRecord,
  getTaskPayments,
  listAllPayments,
  updatePaymentRecord,
} from '@/lib/services/payment-service';
import { getClientDetailPageData } from '@/lib/services/client-view-service';
import { AuthUserDTO } from '@/lib/auth/session';

let replset: MongoMemoryReplSet;

beforeAll(async () => {
  replset = await MongoMemoryReplSet.create({ replSet: { count: 1 } });
  process.env.MONGODB_URI = replset.getUri();
  await mongoose.connect(replset.getUri());
  await WorkspaceSettings.create({ key: 'default' });
  await Counter.create({ _id: 'task_code', seq: 100 });
});

afterAll(async () => {
  await mongoose.disconnect();
  if (replset) await replset.stop();
});

describe('Payment Ledger Workflows & Role-Based Scoping', () => {
  it('tracks multi-installment transitions, KPIs, filtering, and enforces Admin vs Employee boundaries', async () => {
    const pwHash = await hashPassword('Secret123!');
    const [adminDoc, empDoc] = await User.create([
      { name: 'Elena Admin', email: 'elena.pay@ngo.org', role: 'ADMIN', passwordHash: pwHash },
      { name: 'Dhiraj Staff', email: 'dhiraj.pay@ngo.org', role: 'EMPLOYEE', passwordHash: pwHash },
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

    const [clientA, clientB] = await Client.create([
      {
        name: 'Jal Dhara Trust',
        orgType: 'TRUST',
        contactPerson: 'Suresh',
        phone: '9876543210',
        status: 'ACTIVE',
      },
      {
        name: 'Asha Welfare Society',
        orgType: 'SOCIETY',
        contactPerson: 'Meena',
        phone: '9876543211',
        status: 'ACTIVE',
      },
    ]);

    const service = await ServiceCategory.create({
      name: '12A Registration',
      price: 15000,
      durationDays: 10,
      defaultChecklistSteps: ['Verify Trust Deed'],
    });

    const [task1, task2] = await Task.create([
      {
        code: 'TSK-101',
        title: '12A Registration Filing',
        clientId: clientA._id,
        serviceCategoryId: service._id,
        createdById: adminDoc._id,
        currentOwnerId: empDoc._id,
        status: 'IN_PROGRESS',
        priority: 'MEDIUM',
        dueDate: new Date('2026-12-20T00:00:00.000Z'),
        lastUpdatedById: adminDoc._id,
      },
      {
        code: 'TSK-102',
        title: '80G Consultation',
        clientId: clientB._id,
        serviceCategoryId: service._id,
        createdById: adminDoc._id,
        currentOwnerId: empDoc._id,
        status: 'IN_PROGRESS',
        priority: 'LOW',
        dueDate: new Date('2026-12-25T00:00:00.000Z'),
        lastUpdatedById: adminDoc._id,
      },
    ]);

    // 1. Employee CAN record a fee on a specific task in 1 click (with advance installment)
    const pay1 = await createPaymentRecord(employee, {
      clientId: String(clientA._id),
      taskId: String(task1._id),
      title: '12A Registration Fee',
      billedAmount: 15000,
      dueDate: '2026-12-20',
      initialInstallment: {
        amount: 5000,
        mode: 'UPI',
        reference: 'UPI/10001',
        paidAt: '2026-12-05',
        note: 'Advance received',
      },
    });

    expect(pay1.code).toBe('PAY-101');
    expect(pay1.status).toBe('PARTIAL');
    expect(pay1.paidAmount).toBe(5000);
    expect(pay1.balanceAmount).toBe(10000);
    expect(pay1.installments).toHaveLength(1);

    // 2. Employee CANNOT create a general retainer charge without a linked task
    await expect(
      createPaymentRecord(employee, {
        clientId: String(clientA._id),
        title: 'General Annual Retainer',
        billedAmount: 12000,
      })
    ).rejects.toMatchObject({ status: 403, code: 'FORBIDDEN' });

    // 3. Admin creates an overdue general retainer charge for Client A
    const pay2 = await createPaymentRecord(admin, {
      clientId: String(clientA._id),
      title: 'Annual Retainer Q4',
      billedAmount: 12000,
      dueDate: '2020-01-01',
    });
    expect(pay2.code).toBe('PAY-102');
    expect(pay2.status).toBe('UNPAID');
    expect(pay2.isOverdue).toBe(true);

    // 4. Employee CANNOT add an installment onto Admin's general charge (taskId === null)
    await expect(
      addInstallmentRecord(employee, pay2.id, {
        amount: 2000,
        mode: 'CASH',
        paidAt: '2026-12-05',
      })
    ).rejects.toMatchObject({ status: 403, code: 'FORBIDDEN' });

    // 5. Employee CAN record second installment on task-linked pay1 -> transitions to PAID
    const pay1Settled = await addInstallmentRecord(employee, pay1.id, {
      amount: 10000,
      mode: 'BANK_TRANSFER',
      reference: 'NEFT/884422',
      paidAt: '2026-12-06',
      note: 'Final settlement',
    });
    expect(pay1Settled.status).toBe('PAID');
    expect(pay1Settled.paidAmount).toBe(15000);
    expect(pay1Settled.balanceAmount).toBe(0);

    // 6. Employee CANNOT waive/edit, delete an installment, or delete a payment record
    await expect(
      updatePaymentRecord(employee, pay1.id, { status: 'WAIVED' })
    ).rejects.toMatchObject({ status: 403, code: 'FORBIDDEN' });

    await expect(
      deleteInstallmentRecord(employee, pay1.id, pay1Settled.installments[0].id)
    ).rejects.toMatchObject({ status: 403, code: 'FORBIDDEN' });

    await expect(deletePaymentRecord(employee, pay1.id)).rejects.toMatchObject({
      status: 403,
      code: 'FORBIDDEN',
    });

    // 7. Admin removes the second installment -> pay1 returns to PARTIAL
    const neftTx = pay1Settled.installments.find((i) => i.reference === 'NEFT/884422')!;
    const pay1Reverted = await deleteInstallmentRecord(admin, pay1.id, neftTx.id);
    expect(pay1Reverted.status).toBe('PARTIAL');
    expect(pay1Reverted.paidAmount).toBe(5000);
    expect(pay1Reverted.balanceAmount).toBe(10000);

    // 8. Admin creates a charge on task2 and marks it WAIVED (excluded from pending/billed KPIs)
    const pay3 = await createPaymentRecord(admin, {
      clientId: String(clientB._id),
      taskId: String(task2._id),
      title: 'Pro Bono Consultation',
      billedAmount: 3000,
    });
    const pay3Waived = await updatePaymentRecord(admin, pay3.id, { status: 'WAIVED' });
    expect(pay3Waived.status).toBe('WAIVED');
    expect(pay3Waived.balanceAmount).toBe(0);

    // 9. Verify KPI aggregation & search/scope filters
    const allView = await listAllPayments();
    expect(allView.kpis.totalCount).toBe(3);
    expect(allView.kpis.totalBilled).toBe(27000); // 15000 + 12000 (waived 3000 excluded)
    expect(allView.kpis.totalCollected).toBe(5000);
    expect(allView.kpis.totalPending).toBe(22000);
    expect(allView.kpis.overdueAmount).toBe(12000);
    expect(allView.kpis.overdueCount).toBe(1);

    const utrMatch = await listAllPayments({ q: 'UPI/10001' });
    expect(utrMatch.payments).toHaveLength(1);
    expect(utrMatch.payments[0].code).toBe('PAY-101');

    const overdueOnly = await listAllPayments({ scope: 'overdue' });
    expect(overdueOnly.payments).toHaveLength(1);
    expect(overdueOnly.payments[0].code).toBe('PAY-102');

    // 10. Verify Task & Client visibility scoping
    const task1Payments = await getTaskPayments(String(task1._id));
    expect(task1Payments.payments).toHaveLength(1);
    expect(task1Payments.summary).toEqual({
      totalBilled: 15000,
      totalPaid: 5000,
      totalBalance: 10000,
    });

    const empClientDetail = await getClientDetailPageData(String(clientA._id), {
      isAdmin: false,
    });
    expect(empClientDetail?.payments).toEqual([]);

    const adminClientDetail = await getClientDetailPageData(String(clientA._id), {
      isAdmin: true,
    });
    expect(adminClientDetail?.payments).toHaveLength(2);
  });
});
