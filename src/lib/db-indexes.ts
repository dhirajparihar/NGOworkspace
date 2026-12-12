import { connectDB } from '@/lib/db';
import {
  Client,
  Counter,
  DocumentFile,
  Notification,
  PasswordResetToken,
  PaymentRecord,
  Quotation,
  RecurringComplianceRule,
  RecurringSpawnLog,
  ServiceCategory,
  Task,
  TaskActivity,
  User,
  UserSession,
  WorkspaceSettings,
} from '@/models';

const INDEXED_MODELS = [
  WorkspaceSettings,
  ServiceCategory,
  User,
  UserSession,
  PasswordResetToken,
  Client,
  Counter,
  Task,
  TaskActivity,
  DocumentFile,
  RecurringComplianceRule,
  RecurringSpawnLog,
  Notification,
  PaymentRecord,
  Quotation,
] as const;

/**
 * Ensures all Mongoose schema indexes exist in MongoDB without dropping
 * externally managed indexes (safe for production clusters with autoIndex off).
 */
export async function ensureAllModelIndexes(): Promise<{
  modelsProcessed: number;
  results: Array<{ model: string; status: 'ok' | 'error'; message?: string }>;
}> {
  await connectDB();

  const results = await Promise.all(
    INDEXED_MODELS.map(async (model) => {
      try {
        await model.createIndexes();
        return { model: model.modelName, status: 'ok' as const };
      } catch (err) {
        return {
          model: model.modelName,
          status: 'error' as const,
          message: err instanceof Error ? err.message : 'Index creation failed',
        };
      }
    })
  );

  return {
    modelsProcessed: results.length,
    results,
  };
}
