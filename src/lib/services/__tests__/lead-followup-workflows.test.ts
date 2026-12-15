import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import mongoose from 'mongoose';
import { MongoMemoryReplSet } from 'mongodb-memory-server';
import { Client, Counter, LeadFollowUpLog, LeadTodo, Task, User } from '@/models';
import { hashPassword } from '@/lib/auth/password';
import { AuthUserDTO } from '@/lib/auth/session';
import {
  createLeadFollowUpLog,
  createLeadTodo,
  deleteLeadFollowUpLog,
  deleteLeadTodo,
  getClientLeadTodosAndLogs,
  getDashboardOpenLeadTodos,
  getGlobalFollowUpDeskData,
  updateLeadTodo,
} from '@/lib/services/lead-followup-service';
import {
  ClientDirectoryItem,
  filterAndSortClients,
} from '@/lib/clients/client-directory-helpers';

let replset: MongoMemoryReplSet;

beforeAll(async () => {
  replset = await MongoMemoryReplSet.create({ replSet: { count: 1 } });
  process.env.MONGODB_URI = replset.getUri();
  await mongoose.connect(replset.getUri());
  await Counter.create({ _id: 'task_code', seq: 500 });
});

afterAll(async () => {
  await mongoose.disconnect();
  if (replset) await replset.stop();
});

describe('Lead Follow-Ups, TODO-### Checklist & Stage Filtering', () => {
  it('generates TODO-101+ IDs isolated from TSK-###, supports toggle and deletion by admin and employee', async () => {
    const [adminDoc, empDoc] = await Promise.all([
      User.create({
        name: 'Sangeeta Admin',
        email: 'sangeeta-test@ngo.org',
        passwordHash: await hashPassword('Pass@1234'),
        role: 'ADMIN',
        status: 'ACTIVE',
      }),
      User.create({
        name: 'Mayuri Staff',
        email: 'mayuri-test@ngo.org',
        passwordHash: await hashPassword('Pass@1234'),
        role: 'EMPLOYEE',
        status: 'ACTIVE',
      }),
    ]);

    const admin: AuthUserDTO = {
      id: String(adminDoc._id),
      name: adminDoc.name,
      email: adminDoc.email,
      role: 'ADMIN',
      mustChangePassword: false,
      phone: '',
      title: '',
    };
    const emp: AuthUserDTO = {
      id: String(empDoc._id),
      name: empDoc.name,
      email: empDoc.email,
      role: 'EMPLOYEE',
      mustChangePassword: false,
      phone: '',
      title: '',
    };

    const lead = await Client.create({
      name: 'Narmada Lead Foundation',
      clientType: 'LEAD',
      contactPerson: 'Rohan',
      phone: '9826011122',
      city: 'Indore',
    });

    const t1 = await createLeadTodo(emp, String(lead._id), {
      title: 'Send 12A quotation on WhatsApp',
      dueDate: '2026-12-20',
      assignedToId: emp.id,
    });
    const t2 = await createLeadTodo(admin, String(lead._id), {
      title: 'Call to verify registration certificate',
      dueDate: '2026-12-18',
    });

    expect(t1.code).toBe('TODO-101');
    expect(t2.code).toBe('TODO-102');

    // Compliance Task counter and collection must remain untouched
    const taskCounter = await Counter.findById('task_code').lean();
    expect(taskCounter?.seq).toBe(500);
    expect(await Task.countDocuments({})).toBe(0);

    const openList = await getDashboardOpenLeadTodos(10);
    expect(openList.map((x) => x.code)).toEqual(['TODO-102', 'TODO-101']);

    // Employee marks TODO-101 complete
    const completed = await updateLeadTodo(emp, String(lead._id), t1.id, { isDone: true });
    expect(completed.isDone).toBe(true);
    expect(completed.completedByName).toBe('Mayuri Staff');
    expect(completed.completedAt).toBeTruthy();

    // Employee deletes TODO-101 and Admin deletes TODO-102
    await deleteLeadTodo(String(lead._id), t1.id);
    await deleteLeadTodo(String(lead._id), t2.id);
    expect(await LeadTodo.countDocuments({ clientId: lead._id })).toBe(0);
  });

  it('logs follow-up calls, updates lead stage & nextFollowUpDate, and deletes log entries', async () => {
    const empDoc = await User.create({
      name: 'Caller One',
      email: 'caller1@ngo.org',
      passwordHash: await hashPassword('Pass@1234'),
      role: 'EMPLOYEE',
      status: 'ACTIVE',
    });
    const emp: AuthUserDTO = {
      id: String(empDoc._id),
      name: empDoc.name,
      email: empDoc.email,
      role: 'EMPLOYEE',
      mustChangePassword: false,
      phone: '',
      title: '',
    };

    const lead = await Client.create({
      name: 'Malwa Social Lead',
      clientType: 'LEAD',
      contactPerson: 'Anil',
      phone: '9826022233',
      city: 'Indore',
      leadStage: 'NEW',
    });

    const res1 = await createLeadFollowUpLog(emp, String(lead._id), {
      channel: 'CALL',
      outcome: 'CALL_BACK',
      note: 'Asked to call after 5 PM',
      nextFollowUpDate: '2026-12-22',
    });
    expect(res1.leadStage).toBe('FOLLOW_UP');
    expect(res1.leadFollowUpDate).toBe('2026-12-22T00:00:00.000Z');

    const res2 = await createLeadFollowUpLog(emp, String(lead._id), {
      channel: 'WHATSAPP',
      outcome: 'NOT_INTERESTED',
      note: 'Already filed elsewhere',
    });
    expect(res2.leadStage).toBe('COLD');

    const freshLead = await Client.findById(lead._id).lean();
    expect(freshLead?.leadStage).toBe('COLD');
    expect(freshLead?.leadFollowUpDate?.toISOString()).toBe('2026-12-22T00:00:00.000Z');

    const fetched = await getClientLeadTodosAndLogs(String(lead._id));
    expect(fetched.followUpLogs).toHaveLength(2);

    const desk = await getGlobalFollowUpDeskData();
    expect(desk.logs.some((l) => l.clientId === String(lead._id))).toBe(true);

    await deleteLeadFollowUpLog(String(lead._id), res2.log.id);
    expect(await LeadFollowUpLog.countDocuments({ clientId: lead._id })).toBe(1);
  });

  it('filters lead directory by leadStage and leadOwner', () => {
    const items: ClientDirectoryItem[] = [
      {
        id: '1',
        name: 'Lead One',
        clientType: 'LEAD',
        orgType: null,
        registrationNumber: '',
        organizationRegDate: null,
        leadFollowUpDate: null,
        leadStage: 'HOT',
        leadOwnerId: 'u1',
        contactPerson: 'A',
        phone: '9999999991',
        email: '',
        city: 'Indore',
        status: 'ACTIVE',
        activeTasks: 0,
        completedTasks: 0,
        lastActivityAt: null,
      },
      {
        id: '2',
        name: 'Lead Two',
        clientType: 'LEAD',
        orgType: null,
        registrationNumber: '',
        organizationRegDate: null,
        leadFollowUpDate: null,
        leadStage: 'COLD',
        leadOwnerId: null,
        contactPerson: 'B',
        phone: '9999999992',
        email: '',
        city: 'Indore',
        status: 'ACTIVE',
        activeTasks: 0,
        completedTasks: 0,
        lastActivityAt: null,
      },
    ];

    const hotOnly = filterAndSortClients(items, {
      tab: 'LEAD',
      search: '',
      orgType: 'all',
      city: 'all',
      regMonth: 'all',
      followUp: 'all',
      leadStage: 'HOT',
      leadOwner: 'all',
      status: 'all',
      sortBy: 'name',
    });
    expect(hotOnly.map((i) => i.id)).toEqual(['1']);

    const unassignedOnly = filterAndSortClients(items, {
      tab: 'LEAD',
      search: '',
      orgType: 'all',
      city: 'all',
      regMonth: 'all',
      followUp: 'all',
      leadStage: 'all',
      leadOwner: 'unassigned',
      status: 'all',
      sortBy: 'name',
    });
    expect(unassignedOnly.map((i) => i.id)).toEqual(['2']);
  });
});
