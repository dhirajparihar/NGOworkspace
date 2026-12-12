import { loadEnvConfig } from '@next/env';
loadEnvConfig(process.cwd());
import mongoose from 'mongoose';
import { ensureAllModelIndexes } from '../lib/db-indexes';

async function main() {
  const summary = await ensureAllModelIndexes();
  console.log(`Processed ${summary.modelsProcessed} models:`);
  for (const item of summary.results) {
    console.log(
      ` - ${item.model}: ${item.status}${item.message ? ` (${item.message})` : ''}`
    );
  }
  await mongoose.disconnect();
}

main().catch(async (err) => {
  console.error('Failed to ensure database indexes:', err);
  await mongoose.disconnect().catch(() => {});
  process.exit(1);
});
