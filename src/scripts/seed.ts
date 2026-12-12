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

  // 1. Singleton Workspace Settings (NGOJankari — ngojankari.in)
  await WorkspaceSettings.findOneAndUpdate(
    { key: 'default' },
    {
      $setOnInsert: {
        key: 'default',
        consultancyName: 'NGOJankari',
        tagline: 'NGO Registration & Compliance Consultancy',
        website: 'https://ngojankari.in',
        contactEmail: 'sangeeta@ngojankari.in',
        phone: '+91 9826863307',
        secondaryPhone: '',
        address: 'Indore, Madhya Pradesh, India',
        workingHours: 'Mon–Sat, 10:00 AM – 6:30 PM IST',
        mapUrl: '',
        timezone: 'Asia/Kolkata',
        defaultPriority: 'MEDIUM',
        allowEmployeePickup: true,
        requireHandoverNote: true,
        allowEmployeeTransfer: true,
        requireAdminApprovalForCompletion: false,
        deadlineReminderHours: 24,
        sessionTimeoutMinutes: 480,
        defaultQuoteNotes:
          'Thank you for choosing NGOJankari (ngojankari.in) for your NGO registration and compliance needs.',
        defaultQuoteTerms:
          'The nature of services, deliverables, and timelines are specified in this proposal. Statutory / Government fees and challans are payable on an actual basis.',
        defaultInvoiceTerms:
          'Please settle balance fees on or before the due date via UPI or Bank Transfer. Mention the Invoice number in payment remarks.',
      },
    },
    { upsert: true, new: true }
  );

  // 2. Atomic Document Counters
  await Counter.findOneAndUpdate(
    { _id: 'task_code' },
    { $setOnInsert: { _id: 'task_code', seq: 100 } },
    { upsert: true }
  );
  await Counter.findOneAndUpdate(
    { _id: 'payment_code' },
    { $setOnInsert: { _id: 'payment_code', seq: 0 } },
    { upsert: true }
  );
  await Counter.findOneAndUpdate(
    { _id: 'quotation_code' },
    { $setOnInsert: { _id: 'quotation_code', seq: 0 } },
    { upsert: true }
  );
  await Counter.findOneAndUpdate(
    { _id: 'receipt_code' },
    { $setOnInsert: { _id: 'receipt_code', seq: 0 } },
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
  const adminEmail = (process.env.SEED_ADMIN_EMAIL || 'sangeeta@ngojankari.in').toLowerCase();
  const adminName = process.env.SEED_ADMIN_NAME || 'Sangeeta';
  const adminPassword = process.env.SEED_ADMIN_PASSWORD || 'Sangeeta@123';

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
