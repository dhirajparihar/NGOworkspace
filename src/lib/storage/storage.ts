import crypto from 'node:crypto';
import fs from 'node:fs/promises';
import path from 'node:path';
import mongoose from 'mongoose';
import { connectDB } from '@/lib/db';
import { ApiError } from '@/lib/auth/api-guard';

export const MAX_UPLOAD_BYTES = 15 * 1024 * 1024; // 15 MB

const ALLOWED_MIME_TYPES = new Set([
  'application/pdf',
  'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  'application/vnd.ms-excel',
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  'application/msword',
  'text/csv',
  'image/png',
  'image/jpeg',
]);

const ALLOWED_EXTENSIONS = new Set([
  '.pdf',
  '.xlsx',
  '.xls',
  '.docx',
  '.doc',
  '.csv',
  '.png',
  '.jpg',
  '.jpeg',
]);

export function sanitizeFileName(rawName: string): string {
  const base = path.basename(rawName).replace(/[^a-zA-Z0-9._-]/g, '_');
  return base || `document_${Date.now()}`;
}

export function validateUploadFile(file: { name: string; type: string; size: number }) {
  if (file.size <= 0) {
    throw new ApiError(400, 'EMPTY_FILE', 'Uploaded file is empty.');
  }
  if (file.size > MAX_UPLOAD_BYTES) {
    throw new ApiError(400, 'FILE_TOO_LARGE', 'File exceeds the 15 MB upload limit.');
  }
  const ext = path.extname(file.name).toLowerCase();
  if (!ALLOWED_EXTENSIONS.has(ext) && !ALLOWED_MIME_TYPES.has(file.type)) {
    throw new ApiError(
      400,
      'UNSUPPORTED_FILE_TYPE',
      'Allowed file types: PDF, XLSX, XLS, DOCX, CSV, PNG, JPG.'
    );
  }
}

export function getActiveStorageProvider(): 'gridfs' | 'local' {
  const env = process.env.STORAGE_PROVIDER;
  if (env === 'local') return 'local';
  return 'gridfs';
}

export async function storeFileBuffer(
  buffer: Buffer,
  fileName: string,
  mimeType: string
): Promise<{ storageProvider: 'gridfs' | 'local'; storageKey: string }> {
  const provider = getActiveStorageProvider();
  const safeName = sanitizeFileName(fileName);
  const uniqueKey = `${crypto.randomUUID()}_${safeName}`;

  if (provider === 'local') {
    const dir = path.resolve(process.cwd(), process.env.LOCAL_UPLOAD_DIR || 'uploads');
    await fs.mkdir(dir, { recursive: true });
    await fs.writeFile(path.join(dir, uniqueKey), buffer);
    return { storageProvider: 'local', storageKey: uniqueKey };
  }

  await connectDB();
  const db = mongoose.connection.db;
  if (!db) throw new Error('MongoDB connection not ready for GridFS');
  const bucket = new mongoose.mongo.GridFSBucket(db, { bucketName: 'workspace_files' });

  const uploadStream = bucket.openUploadStream(uniqueKey, {
    contentType: mimeType,
  });

  await new Promise<void>((resolve, reject) => {
    uploadStream.on('error', reject);
    uploadStream.on('finish', () => resolve());
    uploadStream.end(buffer);
  });

  return { storageProvider: 'gridfs', storageKey: String(uploadStream.id) };
}

export async function readStoredFile(
  storageProvider: 'gridfs' | 'local' | 's3',
  storageKey: string
): Promise<Buffer> {
  if (storageProvider === 'local') {
    const dir = path.resolve(process.cwd(), process.env.LOCAL_UPLOAD_DIR || 'uploads');
    const safeKey = path.basename(storageKey);
    return fs.readFile(path.join(dir, safeKey));
  }

  if (storageProvider === 'gridfs') {
    await connectDB();
    const db = mongoose.connection.db;
    if (!db) throw new Error('MongoDB connection not ready for GridFS');
    const bucket = new mongoose.mongo.GridFSBucket(db, { bucketName: 'workspace_files' });
    const objectId = new mongoose.Types.ObjectId(storageKey);
    const stream = bucket.openDownloadStream(objectId);
    const chunks: Buffer[] = [];
    for await (const chunk of stream) {
      chunks.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk));
    }
    return Buffer.concat(chunks);
  }

  throw new ApiError(501, 'STORAGE_NOT_CONFIGURED', 'External S3 download is not configured.');
}
