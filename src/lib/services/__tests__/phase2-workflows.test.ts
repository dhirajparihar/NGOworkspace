import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import mongoose from 'mongoose';
import { MongoMemoryReplSet } from 'mongodb-memory-server';
import {
  Client,
  Counter,
  ServiceCategory,
  TaskActivity,
  User,
  UserSession,
  WorkspaceSettings,
} from '@/models';
import { hashPassword, verifyPassword } from '@/lib/auth/password';
import {
  addTaskProgressUpdate,
  changeTaskStatus,
  createBatchTaskRecords,
  createTaskRecord,
  formatTasksCsv,
  pickUpTask,
  reassignTask,
  releaseTaskWithHandover,
  toggleChecklistStep,
} from '@/lib/services/task-service';
import { getTasksWorkspaceData } from '@/lib/services/task-view-service';
import { getShellCounts } from '@/lib/services/shell-counts';
import {
  createEmployeeAccount,
  deactivateEmployeeAccount,
  getEmployeeWorkloadMap,
  resetEmployeePassword,
} from '@/lib/services/employee-service';
import { encryptCredentialList } from '@/lib/auth/credentials-crypto';
import { getClientDetailPageData } from '@/lib/services/client-view-service';
import { assertNoDuplicateClient } from '@/lib/services/client-duplicate-service';

let replset: MongoMemoryReplSet;

beforeAll(async () => {
  replset = await MongoMemoryReplSet.create({ replSet: { count: 1 } });
  process.env.MONGODB_URI = replset.getUri();
  await mongoose.connect(replset.getUri());
  await WorkspaceSettings.create({
    key: 'default',
    requireHandoverNote: true,
    requireAdminApprovalForCompletion: false,
  });
  await Counter.create({ _id: 'task_code', seq: 100 });
});

afterAll(async () => {
  await mongoose.disconnect();
  if (replset) await replset.stop();
  vi.restoreAllMocks();
});

describe('Phase 2 Task Handover, Checklist Gate & Deactivation', () => {
  it('preserves history across handovers and enforces the checklist sign-off gate', async () => {
    const pwHash = await hashPassword('Secret123!');
    const [adminDoc, empADoc, empBDoc] = await User.create([
      { name: 'Elena Rostova', email: 'elena2@ngo.org', role: 'ADMIN', passwordHash: pwHash },
      { name: 'Maya Lin', email: 'maya2@ngo.org', role: 'EMPLOYEE', passwordHash: pwHash },
      { name: 'Arjun Patel', email: 'arjun2@ngo.org', role: 'EMPLOYEE', passwordHash: pwHash },
    ]);

    const admin = {
      id: String(adminDoc._id),
      name: adminDoc.name,
      email: adminDoc.email,
      phone: '',
      title: 'Director',
      role: 'ADMIN' as const,
      mustChangePassword: false,
    };
    const empA = { ...admin, id: String(empADoc._id), name: empADoc.name, email: empADoc.email, role: 'EMPLOYEE' as const };
    const empB = { ...admin, id: String(empBDoc._id), name: empBDoc.name, email: empBDoc.email, role: 'EMPLOYEE' as const };

    const client = await Client.create({
      name: 'Global Water Relief',
      orgType: 'TRUST',
    });
    const service = await ServiceCategory.create({
      name: 'Permanent 12A',
      sortOrder: 1,
      defaultChecklistSteps: ['Verify Trust Deed', 'Verify Trustee DSC'],
    });

    const task = await createTaskRecord(admin, {
      clientId: String(client._id),
      serviceCategoryId: String(service._id),
      initialOwnerId: null,
      dueDate: '2026-12-20',
    });

    expect(task.code).toBe('TSK-101');
    expect(task.status).toBe('AVAILABLE');
    expect(task.checklist).toHaveLength(2);

    // Emp A picks up and updates progress
    const claimed = await pickUpTask(empA, String(task._id));
    expect(claimed.status).toBe('IN_PROGRESS');

    await addTaskProgressUpdate(empA, String(task._id), 50, 'Verified Trust Deed');
    await toggleChecklistStep(empA, String(task._id), String(task.checklist[0]._id), true);

    // Releasing without handover note fails
    await expect(releaseTaskWithHandover(empA, String(task._id), '   ')).rejects.toThrow(
      /handover note/i
    );

    // Releasing with handover note succeeds and preserves progress
    const released = await releaseTaskWithHandover(
      empA,
      String(task._id),
      'Verified Trust Deed; Trustee DSC remains.'
    );
    expect(released.status).toBe('RELEASED');
    expect(released.currentOwnerId).toBeNull();
    expect(released.progressPercent).toBe(50);

    // Emp B picks up and tries to complete before verifying step 2 -> blocked (422)
    await pickUpTask(empB, String(task._id));
    await expect(changeTaskStatus(empB, String(task._id), 'COMPLETED')).rejects.toThrow(
      /Sign-off locked/i
    );

    // Verify step 2 -> completion succeeds
    await toggleChecklistStep(empB, String(task._id), String(task.checklist[1]._id), true);
    const completed = await changeTaskStatus(empB, String(task._id), 'COMPLETED');
    expect(completed.status).toBe('COMPLETED');
    expect(completed.progressPercent).toBe(100);
    expect(completed.contributorIds.map(String)).toEqual(
      expect.arrayContaining([empA.id, empB.id])
    );

    const timeline = await TaskActivity.find({ taskId: task._id });
    expect(timeline.length).toBeGreaterThanOrEqual(6);
  });

  it('atomically reassigns tasks and revokes sessions when deactivating an employee', async () => {
    const pwHash = await hashPassword('Secret123!');
    const [adminDoc, leavingDoc, targetDoc] = await User.create([
      { name: 'Admin User', email: 'adm3@ngo.org', role: 'ADMIN', passwordHash: pwHash },
      { name: 'Leaving Emp', email: 'leave3@ngo.org', role: 'EMPLOYEE', passwordHash: pwHash },
      { name: 'Target Emp', email: 'target3@ngo.org', role: 'EMPLOYEE', passwordHash: pwHash },
    ]);

    const admin = {
      id: String(adminDoc._id),
      name: adminDoc.name,
      email: adminDoc.email,
      phone: '',
      title: 'Director',
      role: 'ADMIN' as const,
      mustChangePassword: false,
    };

    const client = await Client.create({
      name: 'Civic Youth Alliance',
      orgType: 'SECTION_8',
    });
    const service = await ServiceCategory.create({ name: 'FCRA', sortOrder: 2 });

    const task = await createTaskRecord(admin, {
      clientId: String(client._id),
      serviceCategoryId: String(service._id),
      initialOwnerId: String(leavingDoc._id),
      dueDate: '2026-12-28',
    });

    await UserSession.create({
      userId: leavingDoc._id,
      tokenHash: 'tok-hash-deactivate-test',
      expiresAt: new Date(Date.now() + 3600_000),
      lastSeenAt: new Date(),
    });

    const result = await deactivateEmployeeAccount(
      admin,
      String(leavingDoc._id),
      'REASSIGN',
      String(targetDoc._id)
    );

    expect(result.affectedTaskCount).toBe(1);
    expect(result.employee.status).toBe('INACTIVE');

    const activeSession = await UserSession.findOne({ tokenHash: 'tok-hash-deactivate-test' });
    expect(activeSession?.revokedAt).toBeInstanceOf(Date);

    const updatedTask = await mongoose.model('Task').findById(task._id);
    expect(String(updatedTask.currentOwnerId)).toBe(String(targetDoc._id));
  });

  it('sanitizes formula-like CSV cells', () => {
    const csv = formatTasksCsv([
      {
        code: 'TSK-101',
        clientName: '+Global Water',
        serviceName: '=CMD("calc")',
        ownerName: 'Maya Lin',
        status: 'IN_PROGRESS',
        priority: 'HIGH',
        progressPercent: 50,
        dueDate: '2026-12-18',
      },
    ]);
    expect(csv).toContain(`"'=CMD(""calc"")"`);
    expect(csv).toContain(`"'+Global Water"`);
  });

  it('allows task creation for LEAD clients, creates batch tasks atomically, and filters org reg month', async () => {
    const adminDoc = await User.findOne({ role: 'ADMIN' });
    const service = await ServiceCategory.findOne();
    const service2 = await ServiceCategory.create({ name: 'CSR-1 Batch Test', sortOrder: 9 });
    const admin = {
      id: String(adminDoc!._id),
      name: adminDoc!.name,
      email: adminDoc!.email,
      phone: '',
      title: 'Director',
      role: 'ADMIN' as const,
      mustChangePassword: false,
    };

    const [leadOrg, clientNov2022, clientNov2025] = await Client.create([
      {
        name: 'Indore Lead Org',
        clientType: 'LEAD',
        orgType: 'TRUST',
        city: 'Indore',
        organizationRegDate: new Date('2024-12-10T00:00:00.000Z'),
        credentialId: 'lead-id',
        credentialPassword: 'lead-password',
      },
      {
        name: 'Bhopal Nov 2022 Client',
        clientType: 'CLIENT',
        orgType: 'SOCIETY',
        city: 'Bhopal',
        organizationRegDate: new Date('2022-11-05T00:00:00.000Z'),
      },
      {
        name: 'Ujjain Nov 2025 Client',
        clientType: 'CLIENT',
        orgType: 'SECTION_8',
        city: 'Ujjain',
        organizationRegDate: new Date('2025-11-28T00:00:00.000Z'),
      },
    ]);

    const batchForLead = await createBatchTaskRecords(admin, {
      clientId: String(leadOrg._id),
      initialOwnerId: null,
      items: [
        { serviceCategoryId: String(service!._id), dueDate: '2026-12-25' },
        { serviceCategoryId: String(service2._id), dueDate: '2026-12-28' },
      ],
    });
    expect(batchForLead).toHaveLength(2);
    expect(String(batchForLead[0].clientId)).toBe(String(leadOrg._id));
    expect(String(batchForLead[1].serviceCategoryId)).toBe(String(service2._id));

    const createdForClient = await createTaskRecord(admin, {
      clientId: String(clientNov2022._id),
      serviceCategoryId: String(service!._id),
      initialOwnerId: null,
      dueDate: '2026-12-25',
    });
    expect(String(createdForClient.clientId)).toBe(String(clientNov2022._id));

    const novClients = await Client.find({
      organizationRegDate: { $ne: null },
      $expr: { $eq: [{ $month: { date: '$organizationRegDate', timezone: 'UTC' } }, 11] },
    }).lean();
    const novNames = novClients.map((c) => c.name);
    expect(novNames).toContain(clientNov2022.name);
    expect(novNames).toContain(clientNov2025.name);
    expect(novNames).not.toContain(leadOrg.name);

    const selectableClients = await Client.find({
      status: 'ACTIVE',
      clientType: { $ne: 'LEAD' },
    }).lean();
    expect(selectableClients.some((c) => c.name === leadOrg.name)).toBe(false);
    expect(selectableClients.some((c) => c.name === clientNov2022.name)).toBe(true);
  });

  it('exposes decrypted credentials to both Employees and Admins in getClientDetailPageData', async () => {
    const encryptedCreds = encryptCredentialList([
      { portal: 'NGO Darpan', credentialId: 'MP/2026/DARPAN', credentialPassword: 'TopSecret#Password' },
    ]);
    const client = await Client.create({
      name: 'Mahakal Seva Foundation',
      clientType: 'CLIENT',
      orgType: 'TRUST',
      city: 'Ujjain',
      credentialId: encryptedCreds[0].credentialId,
      credentialPassword: encryptedCreds[0].credentialPassword,
      credentials: encryptedCreds,
    });

    const employeeView = await getClientDetailPageData(String(client._id), { isAdmin: false });
    expect(employeeView).not.toBeNull();
    expect(employeeView!.client.name).toBe('Mahakal Seva Foundation');
    expect(employeeView!.client.credentialId).toBe('MP/2026/DARPAN');
    expect(employeeView!.client.credentialPassword).toBe('TopSecret#Password');
    expect(employeeView!.client.credentials).toHaveLength(1);

    const adminView = await getClientDetailPageData(String(client._id), { isAdmin: true });
    expect(adminView).not.toBeNull();
    expect(adminView!.client.credentialId).toBe('MP/2026/DARPAN');
    expect(adminView!.client.credentialPassword).toBe('TopSecret#Password');
    expect(adminView!.client.credentials).toHaveLength(1);
  });

  it('allows employees to manage and reassign teammate tasks and see all tasks', async () => {
    const pwHash = await hashPassword('Secret123!');
    const [empADoc, empBDoc] = await User.create([
      { name: 'Emp One', email: 'emp-one@ngo.org', role: 'EMPLOYEE', passwordHash: pwHash },
      { name: 'Emp Two', email: 'emp-two@ngo.org', role: 'EMPLOYEE', passwordHash: pwHash },
    ]);
    const empA = {
      id: String(empADoc._id),
      name: empADoc.name,
      email: empADoc.email,
      phone: '',
      title: 'Consultant',
      role: 'EMPLOYEE' as const,
      mustChangePassword: false,
    };

    const client = await Client.create({
      name: 'Narmada Task Equity Trust',
      clientType: 'CLIENT',
      orgType: 'TRUST',
    });
    const service = await ServiceCategory.create({ name: '80G Renewal', sortOrder: 3 });

    const created = await createTaskRecord(empA, {
      clientId: String(client._id),
      serviceCategoryId: String(service._id),
      initialOwnerId: String(empBDoc._id),
      dueDate: '2026-12-30',
    });

    const workspaceData = await getTasksWorkspaceData();
    expect(workspaceData.initialTasks.some((t) => t.id === String(created._id))).toBe(true);

    // Emp A sidebar badge should only include Emp A's own active tasks + Open Pool (not Emp B's owned task)
    const empB = { ...empA, id: String(empBDoc._id), name: empBDoc.name, email: empBDoc.email };
    const countsBeforeTakeover = await getShellCounts(empA);
    const countsForOwner = await getShellCounts(empB);
    expect(countsForOwner.taskBadgeCount).toBe(countsBeforeTakeover.taskBadgeCount + 1);

    // Emp A updates progress and reassigns a task currently owned by Emp B
    await addTaskProgressUpdate(empA, String(created._id), 40, 'Reviewed draft');
    const reassigned = await reassignTask(empA, String(created._id), empA.id, 'Taking over');
    expect(String(reassigned.currentOwnerId)).toBe(empA.id);

    const archived = await changeTaskStatus(empA, String(created._id), 'ARCHIVED');
    expect(archived.status).toBe('ARCHIVED');
    await expect(changeTaskStatus(empA, String(created._id), 'IN_PROGRESS')).rejects.toMatchObject({
      status: 400,
      code: 'TASK_ARCHIVED',
    });

    // Enforce WorkspaceSettings.allowEmployeeTransfer = false & requireAdminApprovalForCompletion = true
    await WorkspaceSettings.updateOne(
      { key: 'default' },
      { $set: { allowEmployeeTransfer: false, requireAdminApprovalForCompletion: true } }
    );
    const activeForSettings = await createTaskRecord(empA, {
      clientId: String(client._id),
      serviceCategoryId: String(service._id),
      initialOwnerId: String(empA.id),
      dueDate: '2026-12-30',
    });
    await expect(
      reassignTask(empA, String(activeForSettings._id), String(empBDoc._id), 'Attempt transfer')
    ).rejects.toMatchObject({ status: 403, code: 'TRANSFER_DISABLED' });

    const pendingApproval = await changeTaskStatus(
      empA,
      String(activeForSettings._id),
      'COMPLETED'
    );
    expect(pendingApproval.status).toBe('PENDING_APPROVAL');

    // Restore default settings cleanly
    await WorkspaceSettings.updateOne(
      { key: 'default' },
      { $set: { allowEmployeeTransfer: true, requireAdminApprovalForCompletion: false } }
    );
  });

  it('creates employee with direct strong password (no forced change by default), resets password + revokes sessions, and counts overdue workload', async () => {
    const { user: empDoc, password } = await createEmployeeAccount({
      name: 'Direct Pass Employee',
      email: 'direct.pass@ngojankari.in',
      phone: '9876543210',
      password: 'DirectPass1!',
    });
    expect(password).toBe('DirectPass1!');
    expect(empDoc.mustChangePassword).toBe(false);
    expect(await verifyPassword('DirectPass1!', empDoc.passwordHash)).toBe(true);

    await UserSession.create({
      userId: empDoc._id,
      tokenHash: 'tok-hash-direct-reset-test',
      expiresAt: new Date(Date.now() + 3600_000),
      lastSeenAt: new Date(),
    });

    const reset = await resetEmployeePassword(String(empDoc._id), {
      password: 'UpdatedPass2!',
      requirePasswordChange: true,
    });
    expect(reset.password).toBe('UpdatedPass2!');
    expect(reset.user.mustChangePassword).toBe(true);
    expect(await verifyPassword('UpdatedPass2!', reset.user.passwordHash)).toBe(true);

    const revokedSess = await UserSession.findOne({ tokenHash: 'tok-hash-direct-reset-test' });
    expect(revokedSess?.revokedAt).toBeInstanceOf(Date);

    // Assign an overdue task and verify getEmployeeWorkloadMap counts active + overdueTasks
    const adminDoc = await User.findOne({ role: 'ADMIN' });
    const client = await Client.findOne();
    const service = await ServiceCategory.findOne();
    await createTaskRecord(
      {
        id: String(adminDoc!._id),
        name: adminDoc!.name,
        email: adminDoc!.email,
        phone: '',
        title: 'Director',
        role: 'ADMIN',
        mustChangePassword: false,
      },
      {
        clientId: String(client!._id),
        serviceCategoryId: String(service!._id),
        initialOwnerId: String(empDoc._id),
        dueDate: '2020-01-01',
      }
    );

    const map = await getEmployeeWorkloadMap();
    const metrics = map.get(String(empDoc._id));
    expect(metrics?.activeTasks).toBeGreaterThanOrEqual(1);
    expect(metrics?.overdueTasks).toBeGreaterThanOrEqual(1);
  });

  it('rejects duplicate mobile numbers across formatted primary/secondary contacts while allowing self-updates', async () => {
    const existing = await Client.create({
      name: 'Sahyog Multi-Contact Trust',
      clientType: 'CLIENT',
      orgType: 'TRUST',
      contactPerson: 'Suresh, Kavita',
      phone: '9826099887, 9893088776',
      contacts: [
        {
          name: 'Suresh',
          role: 'President',
          phones: [{ number: '9826099887', isCall: true, isWhatsApp: true }],
        },
        {
          name: 'Kavita',
          role: 'Treasurer',
          phones: [{ number: '+91 98930-88776', isCall: true, isWhatsApp: false }],
        },
      ],
      city: 'Indore',
    });

    await expect(
      assertNoDuplicateClient({
        name: 'Different Name Foundation',
        contacts: [
          {
            name: 'New Person',
            role: 'Member',
            phones: [{ number: '09893088776', isCall: true, isWhatsApp: true }],
          },
        ],
      })
    ).rejects.toMatchObject({ status: 409, code: 'DUPLICATE_CLIENT' });

    await expect(
      assertNoDuplicateClient({
        excludeId: String(existing._id),
        name: 'Sahyog Multi-Contact Trust',
        contacts: existing.contacts,
      })
    ).resolves.toBeUndefined();
  });
});
