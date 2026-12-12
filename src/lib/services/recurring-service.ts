import { Types } from 'mongoose';
import { connectDB, withTransaction } from '@/lib/db';
import {
  Client,
  RecurrenceCadence,
  RecurringComplianceRule,
  RecurringSpawnLog,
  ServiceCategory,
  User,
} from '@/models';
import { createTaskRecord } from './task-service';
import { AuthUserDTO } from '@/lib/auth/session';

export interface SerializedRecurringRuleDTO {
  id: string;
  name: string;
  clientId: string | null;
  clientName: string;
  serviceCategoryId: string;
  serviceName: string;
  cadence: RecurrenceCadence;
  leadTimeDays: number;
  defaultOwnerId: string | null;
  defaultOwnerName: string;
  priority: 'LOW' | 'MEDIUM' | 'HIGH' | 'URGENT';
  checklistTemplate: string[];
  nextSpawnAt: string;
  isActive: boolean;
}

export interface RecurringRuleLookupMaps {
  clientNames?: Map<string, string>;
  serviceNames?: Map<string, string>;
  userNames?: Map<string, string>;
}

export async function listRecurringRules(
  lookupMaps?: RecurringRuleLookupMaps
): Promise<SerializedRecurringRuleDTO[]> {
  await connectDB();

  if (lookupMaps) {
    const rules = await RecurringComplianceRule.find().sort({ nextSpawnAt: 1 }).lean();
    return rules.map((r) => {
      const clientIdStr = r.clientId ? String(r.clientId) : null;
      const svcIdStr = String(r.serviceCategoryId);
      const ownerIdStr = r.defaultOwnerId ? String(r.defaultOwnerId) : null;

      return {
        id: String(r._id),
        name: r.name,
        clientId: clientIdStr,
        clientName: clientIdStr
          ? lookupMaps.clientNames?.get(clientIdStr) || 'All Active Clients'
          : 'All Active Clients',
        serviceCategoryId: svcIdStr,
        serviceName: lookupMaps.serviceNames?.get(svcIdStr) || 'General',
        cadence: r.cadence,
        leadTimeDays: r.leadTimeDays,
        defaultOwnerId: ownerIdStr,
        defaultOwnerName: ownerIdStr
          ? lookupMaps.userNames?.get(ownerIdStr) || 'Open Pool'
          : 'Open Pool',
        priority: r.priority,
        checklistTemplate: Array.isArray(r.checklistTemplate) ? r.checklistTemplate : [],
        nextSpawnAt: r.nextSpawnAt.toISOString(),
        isActive: r.isActive,
      };
    });
  }

  const rules = await RecurringComplianceRule.find()
    .populate('clientId', 'name')
    .populate('serviceCategoryId', 'name')
    .populate('defaultOwnerId', 'name')
    .sort({ nextSpawnAt: 1 })
    .lean();

  return rules.map((r) => {
    const clientPop = r.clientId as unknown as { _id?: Types.ObjectId; name?: string } | null;
    const svcPop = r.serviceCategoryId as unknown as { _id?: Types.ObjectId; name?: string } | null;
    const ownerPop = r.defaultOwnerId as unknown as { _id?: Types.ObjectId; name?: string } | null;

    return {
      id: String(r._id),
      name: r.name,
      clientId: clientPop?._id ? String(clientPop._id) : null,
      clientName: clientPop?.name || 'All Active Clients',
      serviceCategoryId: svcPop?._id ? String(svcPop._id) : String(r.serviceCategoryId),
      serviceName: svcPop?.name || 'General',
      cadence: r.cadence,
      leadTimeDays: r.leadTimeDays,
      defaultOwnerId: ownerPop?._id ? String(ownerPop._id) : null,
      defaultOwnerName: ownerPop?.name || 'Open Pool',
      priority: r.priority,
      checklistTemplate: Array.isArray(r.checklistTemplate) ? r.checklistTemplate : [],
      nextSpawnAt: r.nextSpawnAt.toISOString(),
      isActive: r.isActive,
    };
  });
}

export function computePeriodKey(date: Date, cadence: RecurrenceCadence): string {
  const y = date.getUTCFullYear();
  const m = date.getUTCMonth() + 1;
  if (cadence === 'MONTHLY') return `${y}-${String(m).padStart(2, '0')}`;
  if (cadence === 'QUARTERLY') return `${y}-Q${Math.ceil(m / 3)}`;
  return String(y);
}

export function advanceSpawnDate(current: Date, cadence: RecurrenceCadence): Date {
  const year = current.getUTCFullYear();
  const month = current.getUTCMonth();
  const day = current.getUTCDate();

  const monthDelta = cadence === 'MONTHLY' ? 1 : cadence === 'QUARTERLY' ? 3 : 12;
  const targetMonthIndex = month + monthDelta;
  const targetYear = year + Math.floor(targetMonthIndex / 12);
  const normalizedMonth = ((targetMonthIndex % 12) + 12) % 12;
  const lastDayOfTargetMonth = new Date(Date.UTC(targetYear, normalizedMonth + 1, 0)).getUTCDate();

  const next = new Date(current);
  next.setUTCFullYear(targetYear, normalizedMonth, Math.min(day, lastDayOfTargetMonth));
  return next;
}

export async function spawnDueRecurringTasks(now = new Date()): Promise<{
  spawnedCount: number;
  skippedCount: number;
}> {
  await connectDB();

  const dueRules = await RecurringComplianceRule.find({
    isActive: true,
    nextSpawnAt: { $lte: now },
  }).lean();

  if (dueRules.length === 0) return { spawnedCount: 0, skippedCount: 0 };

  const [fallbackAdmin, activeClients, activeServices] = await Promise.all([
    User.findOne({ role: 'ADMIN', status: 'ACTIVE' }).lean(),
    Client.find({ status: 'ACTIVE', clientType: { $ne: 'LEAD' } })
      .select('_id')
      .lean(),
    ServiceCategory.find({ _id: { $in: dueRules.map((r) => r.serviceCategoryId) } })
      .select('_id')
      .lean(),
  ]);

  if (!fallbackAdmin || activeClients.length === 0) {
    return { spawnedCount: 0, skippedCount: dueRules.length };
  }

  const activeServiceIds = new Set(activeServices.map((s) => String(s._id)));
  const actor: AuthUserDTO = {
    id: String(fallbackAdmin._id),
    name: fallbackAdmin.name,
    email: fallbackAdmin.email,
    phone: '',
    title: fallbackAdmin.title,
    role: 'ADMIN',
    mustChangePassword: false,
  };

  let spawnedCount = 0;
  let skippedCount = 0;

  for (const rule of dueRules) {
    if (!activeServiceIds.has(String(rule.serviceCategoryId))) {
      skippedCount += 1;
      continue;
    }

    const periodKey = computePeriodKey(rule.nextSpawnAt, rule.cadence);
    const targetClientIds = rule.clientId
      ? [String(rule.clientId)]
      : activeClients.map((c) => String(c._id));
    const dueDate = new Date(rule.nextSpawnAt.getTime() + rule.leadTimeDays * 86400_000);
    let ruleHadWork = false;

    for (const targetClientId of targetClientIds) {
      try {
        const result = await withTransaction(async (session) => {
          const existingLog = await RecurringSpawnLog.findOne({
            ruleId: rule._id,
            clientId: new Types.ObjectId(targetClientId),
            periodKey,
          })
            .session(session)
            .lean();
          if (existingLog) {
            return 'skipped' as const;
          }

          const created = await createTaskRecord(
            actor,
            {
              description: `${rule.name} (${periodKey}) — Auto-generated by recurring compliance rule (${rule.cadence}).`,
              clientId: targetClientId,
              serviceCategoryId: String(rule.serviceCategoryId),
              initialOwnerId: rule.defaultOwnerId ? String(rule.defaultOwnerId) : null,
              priority: rule.priority,
              dueDate: dueDate.toISOString(),
              checklistSteps: rule.checklistTemplate,
              recurringRuleId: String(rule._id),
            },
            { session }
          );

          await RecurringSpawnLog.create(
            [
              {
                ruleId: rule._id,
                clientId: new Types.ObjectId(targetClientId),
                periodKey,
                taskId: created._id,
                spawnedAt: now,
              },
            ],
            { session: session ?? undefined }
          );

          return 'spawned' as const;
        });

        if (result === 'spawned') {
          spawnedCount += 1;
        } else {
          skippedCount += 1;
        }
        ruleHadWork = true;
      } catch (err) {
        const dupKey =
          typeof err === 'object' &&
          err !== null &&
          'code' in err &&
          (err as { code?: number }).code === 11000;
        if (dupKey) {
          skippedCount += 1;
          ruleHadWork = true;
        } else {
          console.error('[recurring-service] Failed to spawn rule task:', {
            ruleId: String(rule._id),
            clientId: targetClientId,
            error: err instanceof Error ? err.message : String(err),
          });
          skippedCount += 1;
        }
      }
    }

    if (ruleHadWork) {
      await RecurringComplianceRule.updateOne(
        { _id: rule._id, nextSpawnAt: rule.nextSpawnAt },
        { $set: { nextSpawnAt: advanceSpawnDate(rule.nextSpawnAt, rule.cadence) } }
      );
    }
  }

  return { spawnedCount, skippedCount };
}
