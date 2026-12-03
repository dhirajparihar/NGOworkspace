import { loadEnvConfig } from '@next/env';
loadEnvConfig(process.cwd());
import { connectDB } from '../lib/db';
import { hashPassword } from '../lib/auth/password';
import {
  Counter,
  DEFAULT_SERVICES,
  ServiceCategory,
  User,
  WorkspaceSettings,
} from '../models';

async function seed() {
  await connectDB();

  // 1. Singleton Workspace Settings
  await WorkspaceSettings.findOneAndUpdate(
    { key: 'default' },
    {
      $setOnInsert: {
        key: 'default',
        consultancyName: 'NGO Workspace Advisory',
        contactEmail: 'operations@ngoworkspace.org',
        phone: '+91 22 4890 1200',
        address: '402 Civic Chambers, Nariman Point, Mumbai 400021',
        timezone: 'Asia/Kolkata',
        defaultPriority: 'MEDIUM',
        allowEmployeePickup: true,
        requireHandoverNote: true,
        allowEmployeeTransfer: true,
        requireAdminApprovalForCompletion: false,
        deadlineReminderHours: 24,
        sessionTimeoutMinutes: 60,
      },
    },
    { upsert: true, new: true }
  );

  // 2. Task Code Counter
  await Counter.findOneAndUpdate(
    { _id: 'task_code' },
    { $setOnInsert: { _id: 'task_code', seq: 100 } },
    { upsert: true }
  );

  // 3. Seed 13 NGO Compliance Services
  for (let i = 0; i < DEFAULT_SERVICES.length; i++) {
    const svc = DEFAULT_SERVICES[i];
    await ServiceCategory.findOneAndUpdate(
      { name: svc.name },
      {
        $setOnInsert: {
          name: svc.name,
          sortOrder: i + 1,
          isActive: true,
          defaultChecklistSteps: svc.defaultChecklistSteps,
        },
      },
      { upsert: true }
    );
  }

  // 4. Seed Initial Admin Account
  const adminEmail = (process.env.SEED_ADMIN_EMAIL || 'elena.rostova@ngoworkspace.org').toLowerCase();
  const adminName = process.env.SEED_ADMIN_NAME || 'Elena Rostova';
  const adminPassword = process.env.SEED_ADMIN_PASSWORD || 'ChangeMe123!';

  const existingAdmin = await User.findOne({ email: adminEmail });
  if (!existingAdmin) {
    const passwordHash = await hashPassword(adminPassword);
    await User.create({
      name: adminName,
      email: adminEmail,
      title: 'Operations Director',
      role: 'ADMIN',
      status: 'ACTIVE',
      passwordHash,
      mustChangePassword: false,
    });
    console.log(`[seed] Created initial Admin user: ${adminEmail}`);
  } else {
    console.log(`[seed] Admin user already exists: ${adminEmail}`);
  }

  console.log('[seed] Completed successfully.');
  process.exit(0);
}

seed().catch((err) => {
  console.error('[seed] Failed:', err);
  process.exit(1);
});
