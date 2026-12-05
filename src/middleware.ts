import { NextRequest, NextResponse } from 'next/server';

const SESSION_COOKIE_NAME = 'ngo_session';

const PROTECTED_PREFIXES = [
  '/admin',
  '/workspace',
  '/tasks',
  '/services',
  '/calendar',
  '/notifications',
  '/change-password',
];

export function middleware(req: NextRequest) {
  const { pathname } = req.nextUrl;
  const hasCookie = Boolean(req.cookies.get(SESSION_COOKIE_NAME)?.value);

  const isProtected = PROTECTED_PREFIXES.some(
    (prefix) => pathname === prefix || pathname.startsWith(`${prefix}/`)
  );

  // /change-password can also be accessed unauthenticated with ?token= for email reset
  if (pathname === '/change-password' && req.nextUrl.searchParams.has('token')) {
    return NextResponse.next();
  }

  if (isProtected && !hasCookie) {
    const loginUrl = new URL('/login', req.url);
    if (pathname !== '/') {
      loginUrl.searchParams.set('next', pathname);
    }
    return NextResponse.redirect(loginUrl);
  }

  return NextResponse.next();
}

export const config = {
  matcher: [
    '/admin/:path*',
    '/workspace/:path*',
    '/tasks/:path*',
    '/services/:path*',
    '/calendar/:path*',
    '/notifications/:path*',
    '/change-password',
  ],
};
