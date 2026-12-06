import { NextResponse } from 'next/server';
import { Error as MongooseError } from 'mongoose';
import { lookupSession, SessionContext } from './session';
import { UserRole } from '@/models';

export class ApiError extends Error {
  constructor(
    public status: number,
    public code: string,
    message: string,
    public details?: unknown
  ) {
    super(message);
  }
}

export async function requireApiAuth(options?: {
  role?: UserRole;
  allowMustChangePassword?: boolean;
}): Promise<SessionContext> {
  const res = await lookupSession();
  if (res.status !== 'authenticated') {
    const map = {
      missing: { status: 401, code: 'UNAUTHENTICATED', msg: 'Authentication required.' },
      expired: { status: 401, code: 'SESSION_EXPIRED', msg: 'Your session has expired. Please sign in again.' },
      revoked: { status: 401, code: 'SESSION_REVOKED', msg: 'Your session was revoked. Please sign in again.' },
      deactivated: {
        status: 403,
        code: 'ACCOUNT_DEACTIVATED',
        msg: 'Your account has been deactivated. Contact your workspace administrator.',
      },
    }[res.reason];
    throw new ApiError(map.status, map.code, map.msg);
  }

  const { context } = res;
  if (context.user.mustChangePassword && !options?.allowMustChangePassword) {
    throw new ApiError(
      403,
      'PASSWORD_CHANGE_REQUIRED',
      'You must change your temporary password before continuing.'
    );
  }

  if (options?.role && context.user.role !== options.role) {
    throw new ApiError(403, 'FORBIDDEN', 'You do not have permission to perform this action.');
  }

  return context;
}

export function handleApiError(err: unknown): NextResponse {
  if (err instanceof ApiError) {
    return NextResponse.json(
      { error: { code: err.code, message: err.message, details: err.details } },
      { status: err.status }
    );
  }
  if (err instanceof SyntaxError) {
    return NextResponse.json(
      { error: { code: 'INVALID_JSON', message: 'Malformed JSON request payload.' } },
      { status: 400 }
    );
  }
  if (err instanceof MongooseError.CastError) {
    return NextResponse.json(
      { error: { code: 'INVALID_ID', message: 'Invalid resource identifier.' } },
      { status: 400 }
    );
  }
  console.error('[API Error]', err);
  return NextResponse.json(
    { error: { code: 'INTERNAL_ERROR', message: 'An unexpected error occurred.' } },
    { status: 500 }
  );
}
