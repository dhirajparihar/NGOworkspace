import { z } from 'zod';

export function normalizeWebUrl(raw: string): string | null {
  const trimmed = raw.trim();
  if (!trimmed) return null;
  const candidate =
    !/^[a-zA-Z][a-zA-Z\d+\-.]*:/.test(trimmed) &&
    (/^[\w.-]+\.[a-zA-Z]{2,}(\/|$|\?|#)/.test(trimmed) || trimmed.startsWith('localhost'))
      ? `https://${trimmed}`
      : trimmed;

  try {
    const parsed = new URL(candidate);
    if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
      return null;
    }
    if (parsed.username || parsed.password || trimmed.length > 2048) {
      return null;
    }
    return parsed.toString();
  } catch {
    return null;
  }
}

export const webLinkUrlSchema = z
  .string()
  .trim()
  .min(1, 'Document link URL is required.')
  .transform((val, ctx) => {
    const normalized = normalizeWebUrl(val);
    if (!normalized) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: 'Please enter a valid web link (http:// or https://).',
      });
      return z.NEVER;
    }
    return normalized;
  });

export const createDocumentLinkSchema = z
  .object({
    name: z
      .string()
      .trim()
      .min(1, 'Document name is required.')
      .max(200, 'Document name must be 200 characters or fewer.'),
    url: webLinkUrlSchema,
    taskId: z.string().trim().optional().nullable(),
    clientId: z.string().trim().optional().nullable(),
    docType: z.string().trim().max(80).optional().default('Document Link'),
  })
  .refine((data) => Boolean(data.taskId || data.clientId), {
    message: 'Either taskId or clientId is required.',
  });

export const updateDocumentLinkSchema = z
  .object({
    name: z
      .string()
      .trim()
      .min(1, 'Document name cannot be empty.')
      .max(200, 'Document name must be 200 characters or fewer.')
      .optional(),
    url: webLinkUrlSchema.optional(),
  })
  .refine((data) => data.name !== undefined || data.url !== undefined, {
    message: 'Provide a document name or link to update.',
  });
