import crypto from 'crypto';

const ENC_PREFIX = 'enc:v1:';

function getEncryptionKey(): Buffer {
  const secret =
    process.env.CLIENT_CRED_ENCRYPTION_KEY ||
    process.env.SESSION_SECRET ||
    'dev-ngo-workspace-cred-key-do-not-use-in-prod';
  return crypto.createHash('sha256').update(secret, 'utf8').digest();
}

export function isEncryptedSecret(value: string | null | undefined): boolean {
  return typeof value === 'string' && value.startsWith(ENC_PREFIX);
}

/**
 * Encrypts a third-party client credential password using AES-256-GCM.
 * Returns empty string for empty input and avoids double-encrypting prefixed values.
 */
export function encryptSecret(plaintext: string | null | undefined): string {
  if (!plaintext) return '';
  if (isEncryptedSecret(plaintext)) return plaintext;

  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv('aes-256-gcm', getEncryptionKey(), iv);
  const encrypted = Buffer.concat([cipher.update(plaintext, 'utf8'), cipher.final()]);
  const authTag = cipher.getAuthTag();

  return `${ENC_PREFIX}${iv.toString('base64')}:${authTag.toString('base64')}:${encrypted.toString('base64')}`;
}

/**
 * Decrypts a stored AES-256-GCM client credential password.
 * Gracefully passes through legacy unencrypted values and returns '' on malformed/mismatched ciphertexts.
 */
export function decryptSecret(stored: string | null | undefined): string {
  if (!stored) return '';
  if (!isEncryptedSecret(stored)) return stored;

  try {
    const rest = stored.slice(ENC_PREFIX.length);
    const parts = rest.split(':');
    if (parts.length !== 3) return '';
    const [ivB64, tagB64, dataB64] = parts;
    const iv = Buffer.from(ivB64, 'base64');
    const authTag = Buffer.from(tagB64, 'base64');
    const ciphertext = Buffer.from(dataB64, 'base64');

    const decipher = crypto.createDecipheriv('aes-256-gcm', getEncryptionKey(), iv);
    decipher.setAuthTag(authTag);
    const decrypted = Buffer.concat([decipher.update(ciphertext), decipher.final()]);
    return decrypted.toString('utf8');
  } catch {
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
