import crypto from 'crypto';

const ENC_PREFIX_V1 = 'enc:v1:';
const ENC_PREFIX_V2 = 'enc:v2:';
const DEV_FALLBACK_CRED_KEY = 'dev-ngo-workspace-cred-key-do-not-use-in-prod';

function getEncryptionSecret(): string {
  const dedicated = process.env.CLIENT_CRED_ENCRYPTION_KEY?.trim();
  if (dedicated && dedicated.length >= 16) {
    return dedicated;
  }
  const sessionSecret = process.env.SESSION_SECRET?.trim();
  if (sessionSecret && sessionSecret.length >= 16) {
    return sessionSecret;
  }
  if (process.env.NODE_ENV === 'production') {
    throw new Error(
      'CLIENT_CRED_ENCRYPTION_KEY or SESSION_SECRET must be configured with at least 16 characters in production.'
    );
  }
  return dedicated || sessionSecret || DEV_FALLBACK_CRED_KEY;
}

function getDecryptionSecretCandidates(): string[] {
  const raw = [
    process.env.CLIENT_CRED_ENCRYPTION_KEY?.trim(),
    process.env.SESSION_SECRET?.trim(),
    DEV_FALLBACK_CRED_KEY,
  ].filter((v): v is string => Boolean(v));

  return Array.from(new Set(raw));
}

let cachedV2Secret: string | null = null;
let cachedV2Key: Buffer | null = null;
let cachedV2CandidateSig: string | null = null;
let cachedV2CandidateKeys: Buffer[] = [];
let cachedLegacySignature: string | null = null;
let cachedLegacyKeys: Buffer[] = [];

function deriveV2Key(secret: string): Buffer {
  const derived = crypto.hkdfSync(
    'sha256',
    secret,
    'ngo-workspace:client-creds-salt',
    'ngo-workspace:client-creds:v2',
    32
  );
  return Buffer.from(derived);
}

function getV2EncryptionKey(): Buffer {
  const secret = getEncryptionSecret();
  if (cachedV2Key && cachedV2Secret === secret) {
    return cachedV2Key;
  }
  cachedV2Secret = secret;
  cachedV2Key = deriveV2Key(secret);
  return cachedV2Key;
}

function getV2CandidateKeys(): Buffer[] {
  const candidates = getDecryptionSecretCandidates();
  const sig = candidates.join('\0');
  if (cachedV2CandidateSig === sig) {
    return cachedV2CandidateKeys;
  }
  cachedV2CandidateSig = sig;
  cachedV2CandidateKeys = candidates.map((secret) => deriveV2Key(secret));
  return cachedV2CandidateKeys;
}

function getV1LegacyKeys(): Buffer[] {
  const candidates = getDecryptionSecretCandidates();

  const sig = candidates.join('\0');
  if (cachedLegacySignature === sig) {
    return cachedLegacyKeys;
  }
  cachedLegacySignature = sig;
  cachedLegacyKeys = candidates.map((secret) =>
    crypto.createHash('sha256').update(secret, 'utf8').digest()
  );
  return cachedLegacyKeys;
}

export function isEncryptedSecret(value: string | null | undefined): boolean {
  return (
    typeof value === 'string' &&
    (value.startsWith(ENC_PREFIX_V2) || value.startsWith(ENC_PREFIX_V1))
  );
}

/**
 * Encrypts a third-party client credential password using AES-256-GCM (HKDF v2 key).
 * Returns empty string for empty input and avoids double-encrypting prefixed values.
 */
export function encryptSecret(plaintext: string | null | undefined): string {
  if (!plaintext) return '';
  if (isEncryptedSecret(plaintext)) return plaintext;

  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv('aes-256-gcm', getV2EncryptionKey(), iv);
  const encrypted = Buffer.concat([cipher.update(plaintext, 'utf8'), cipher.final()]);
  const authTag = cipher.getAuthTag();

  return `${ENC_PREFIX_V2}${iv.toString('base64')}:${authTag.toString('base64')}:${encrypted.toString('base64')}`;
}

function decryptWithKey(iv: Buffer, authTag: Buffer, ciphertext: Buffer, key: Buffer): string {
  const decipher = crypto.createDecipheriv('aes-256-gcm', key, iv);
  decipher.setAuthTag(authTag);
  return Buffer.concat([decipher.update(ciphertext), decipher.final()]).toString('utf8');
}

/**
 * Decrypts a stored AES-256-GCM client credential password (supports v2 HKDF and legacy v1).
 * Gracefully passes through legacy unencrypted values and returns '' on malformed ciphertexts.
 */
export function decryptSecret(stored: string | null | undefined): string {
  if (!stored) return '';
  if (!isEncryptedSecret(stored)) return stored;

  try {
    const prefix = stored.startsWith(ENC_PREFIX_V2) ? ENC_PREFIX_V2 : ENC_PREFIX_V1;
    const parts = stored.slice(prefix.length).split(':');
    if (parts.length !== 3) return '';
    const [ivB64, tagB64, dataB64] = parts;
    const iv = Buffer.from(ivB64, 'base64');
    const authTag = Buffer.from(tagB64, 'base64');
    const ciphertext = Buffer.from(dataB64, 'base64');
    if (iv.length !== 12 || authTag.length !== 16) {
      return '';
    }

    if (prefix === ENC_PREFIX_V2) {
      for (const candidateKey of getV2CandidateKeys()) {
        try {
          return decryptWithKey(iv, authTag, ciphertext, candidateKey);
        } catch {
          // try next v2 key candidate (e.g. SESSION_SECRET or dev fallback)
        }
      }
      console.warn('[credentials-crypto] Failed to decrypt v2 secret with available keys.');
      return '';
    }

    for (const legacyKey of getV1LegacyKeys()) {
      try {
        return decryptWithKey(iv, authTag, ciphertext, legacyKey);
      } catch {
        // try next legacy key candidate
      }
    }
    console.warn('[credentials-crypto] Failed to decrypt legacy v1 secret.');
    return '';
  } catch (err) {
    console.warn('[credentials-crypto] Failed to decrypt secret.', err instanceof Error ? err.message : '');
    return '';
  }
}

export interface ClientCredentialItem {
  portal: string;
  credentialId: string;
  credentialPassword: string;
}

export function encryptCredentialList(items: ClientCredentialItem[]): ClientCredentialItem[] {
  return items
    .map((item) => ({
      portal: item.portal.trim() || 'Primary Portal',
      credentialId: item.credentialId.trim(),
      credentialPassword: encryptSecret(item.credentialPassword),
    }))
    .filter((item) => item.credentialId !== '' || item.credentialPassword !== '');
}

export function decryptClientCredentials(client: {
  credentials?: Array<{
    portal?: string;
    credentialId?: string;
    credentialPassword?: string;
  }>;
  credentialId?: string;
  credentialPassword?: string;
}): ClientCredentialItem[] {
  const list = Array.isArray(client.credentials) ? client.credentials : [];
  if (list.length > 0) {
    return list.map((item) => ({
      portal: item.portal || 'Primary Portal',
      credentialId: item.credentialId || '',
      credentialPassword: decryptSecret(item.credentialPassword || ''),
    }));
  }
  const legacyId = client.credentialId || '';
  const legacyPass = decryptSecret(client.credentialPassword || '');
  if (!legacyId && !legacyPass) return [];
  return [
    {
      portal: 'Primary Portal',
      credentialId: legacyId,
      credentialPassword: legacyPass,
    },
  ];
}
