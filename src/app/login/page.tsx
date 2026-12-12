'use client';

import React, { Suspense, useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import { AlertCircle, CheckCircle2, Clock, Eye, EyeOff, Link2Off, Ban } from 'lucide-react';
import { BrandLogo } from '@/components/ui/BrandLogo';
import { BrandSupportFooter } from '@/components/ui/BrandSupportFooter';
import { Button } from '@/components/ui/Button';
import { cn } from '@/lib/utils';

type BannerState = {
  tone: 'error' | 'warning' | 'success';
  title: string;
  message: string;
  icon: React.ReactNode;
};

const QUERY_STATE_MAP: Record<string, BannerState> = {
  deactivated: {
    tone: 'error',
    title: 'Account deactivated',
    message: 'Your account has been deactivated. Contact your workspace administrator for access.',
    icon: <Ban className="w-[18px] h-[18px] shrink-0 mt-0.5" />,
  },
  'session-expired': {
    tone: 'warning',
    title: 'Session expired',
    message: 'Your session expired due to inactivity. Sign in again to continue.',
    icon: <Clock className="w-[18px] h-[18px] shrink-0 mt-0.5" />,
  },
  'password-changed': {
    tone: 'success',
    title: 'Password successfully changed',
    message: 'You can now sign in with your new password.',
    icon: <CheckCircle2 className="w-[18px] h-[18px] shrink-0 mt-0.5" />,
  },
  'link-expired': {
    tone: 'warning',
    title: 'Password reset link expired',
    message: 'This reset link is no longer valid. Request a new password reset link.',
    icon: <Link2Off className="w-[18px] h-[18px] shrink-0 mt-0.5" />,
  },
};

const LAST_EMAIL_STORAGE_KEY = 'nj_last_login_email';

function LoginFormContent() {
  const searchParams = useSearchParams();
  const stateParam = searchParams.get('state') || '';
  const nextParam = searchParams.get('next') || '';

  const passwordInputRef = useRef<HTMLInputElement>(null);
  const [identifier, setIdentifier] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [rememberMe, setRememberMe] = useState(true);
  const [loading, setLoading] = useState(false);
  const [fieldErrors, setFieldErrors] = useState<{ identifier?: string; password?: string }>({});
  const [banner, setBanner] = useState<BannerState | null>(
    stateParam && QUERY_STATE_MAP[stateParam] ? QUERY_STATE_MAP[stateParam] : null
  );

  useEffect(() => {
    try {
      const savedEmail = window.localStorage.getItem(LAST_EMAIL_STORAGE_KEY);
      if (savedEmail) {
        setIdentifier(savedEmail);
        setTimeout(() => passwordInputRef.current?.focus(), 0);
      }
    } catch {
      // Ignore storage access errors.
    }

    // Warm up Vercel serverless function + MongoDB connection pool while user types
    fetch('/api/health', { cache: 'no-store' }).catch(() => {});

    // Auto-skip login if a valid active session already exists
    if (!stateParam) {
      fetch('/api/auth/me', { cache: 'no-store' })
        .then((res) => (res.ok ? res.json() : null))
        .then((data) => {
          const user = data?.user;
          if (!user) return;
          const isSafeRelativeNext =
            Boolean(nextParam) && nextParam.startsWith('/') && !/^\/[/\\]/.test(nextParam);
          const target = user.mustChangePassword
            ? '/change-password'
            : isSafeRelativeNext
              ? nextParam
              : user.role === 'ADMIN'
                ? '/admin'
                : '/workspace';
          window.location.assign(target);
        })
        .catch(() => {});
    }
  }, [nextParam, stateParam]);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    const errs: { identifier?: string; password?: string } = {};
    if (!identifier.trim()) errs.identifier = 'Please enter your email address or username.';
    if (!password) errs.password = 'Please enter your password.';
    setFieldErrors(errs);
    if (Object.keys(errs).length > 0) return;

    setLoading(true);
    setBanner(null);

    try {
      const res = await fetch('/api/auth/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ identifier, password, rememberMe }),
      });
      const data = await res.json();

      if (!res.ok) {
        setBanner({
          tone: 'error',
          title:
            data.error?.code === 'ACCOUNT_DEACTIVATED'
              ? 'Account deactivated'
              : 'Sign in failed',
          message: data.error?.message || 'Invalid username or password.',
          icon:
            data.error?.code === 'ACCOUNT_DEACTIVATED' ? (
              <Ban className="w-[18px] h-[18px] shrink-0 mt-0.5" />
            ) : (
              <AlertCircle className="w-[18px] h-[18px] shrink-0 mt-0.5" />
            ),
        });
        setLoading(false);
        return;
      }

      try {
        window.localStorage.setItem(LAST_EMAIL_STORAGE_KEY, identifier.trim());
      } catch {
        // Ignore storage access errors.
      }

      const isSafeRelativeNext =
        Boolean(nextParam) &&
        nextParam!.startsWith('/') &&
        !/^\/[/\\]/.test(nextParam!);
      const target =
        isSafeRelativeNext && !data.user?.mustChangePassword
          ? nextParam!
          : data.redirectTo || '/';
      window.location.assign(target);
    } catch {
      setBanner({
        tone: 'error',
        title: 'Network error',
        message: 'Unable to reach the server. Please try again.',
        icon: <AlertCircle className="w-[18px] h-[18px] shrink-0 mt-0.5" />,
      });
      setLoading(false);
    }
  }

  return (
    <div className="min-h-screen flex flex-col justify-between bg-background">
      <main className="flex-1 flex flex-col items-center justify-center px-gutter-lg py-section">
        <div className="w-full max-w-[420px] flex flex-col gap-gutter-xl">
          <section
            aria-labelledby="login-heading"
            className="w-full bg-surface border border-outline-variant rounded-md p-gutter-xl sm:p-section flex flex-col gap-gutter-xl"
          >
            <div className="flex flex-col gap-gutter-lg">
              <div className="flex items-center gap-gutter-md">
                <BrandLogo size="auth" />
                <span className="font-headline text-headline-md text-on-surface">
                  NJI Manager
                </span>
              </div>

              <div className="flex flex-col gap-gutter-xs">
                <h1 id="login-heading" className="font-headline text-headline-lg text-on-surface">
                  Welcome Back
                </h1>
                <p className="font-body text-body-lg text-on-surface-variant">
                  Sign in to manage your tasks and work.
                </p>
              </div>
            </div>

            {banner && (
              <div
                role="alert"
                aria-live="polite"
                className={cn(
                  'rounded p-gutter-md border flex items-start gap-gutter-sm',
                  banner.tone === 'error' &&
                    'border-error bg-error-container text-on-error-container',
                  banner.tone === 'warning' &&
                    'border-warning bg-warning-container text-on-warning-container',
                  banner.tone === 'success' &&
                    'border-success bg-success-container text-on-success-container'
                )}
              >
                {banner.icon}
                <div className="flex flex-col gap-gutter-xs">
                  <p className="font-label text-label-lg">{banner.title}</p>
                  <p className="font-body text-body-sm">{banner.message}</p>
                </div>
              </div>
            )}

            <form onSubmit={handleSubmit} className="flex flex-col gap-gutter-lg" noValidate>
              <div className="flex flex-col gap-gutter-xs">
                <label htmlFor="identifier" className="font-label text-label-lg text-on-surface">
                  Email or Username
                </label>
                <input
                  id="identifier"
                  name="identifier"
                  type="text"
                  autoComplete="username"
                  value={identifier}
                  onChange={(e) => setIdentifier(e.target.value)}
                  disabled={loading}
                  placeholder="name@organization.org"
                  className="w-full px-gutter-md py-gutter-sm rounded bg-surface text-on-surface placeholder:text-outline border border-outline-variant font-body text-body-lg focus:outline-none focus:border-primary focus:ring-1 focus:ring-primary"
                />
                {fieldErrors.identifier && (
                  <p className="font-body text-body-sm text-error">{fieldErrors.identifier}</p>
                )}
              </div>

              <div className="flex flex-col gap-gutter-xs">
                <label htmlFor="password" className="font-label text-label-lg text-on-surface">
                  Password
                </label>
                <div className="relative flex items-center">
                  <input
                    ref={passwordInputRef}
                    id="password"
                    name="password"
                    type={showPassword ? 'text' : 'password'}
                    autoComplete="current-password"
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    disabled={loading}
                    placeholder="Enter your password"
                    className="w-full pl-gutter-md pr-10 py-gutter-sm rounded bg-surface text-on-surface placeholder:text-outline border border-outline-variant font-body text-body-lg focus:outline-none focus:border-primary focus:ring-1 focus:ring-primary"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword((prev) => !prev)}
                    aria-label={showPassword ? 'Hide password' : 'Show password'}
                    aria-pressed={showPassword}
                    className="absolute right-2 inline-flex items-center justify-center w-7 h-7 rounded text-on-surface-variant hover:text-on-surface hover:bg-surface-container"
                  >
                    {showPassword ? (
                      <EyeOff className="w-[18px] h-[18px]" />
                    ) : (
                      <Eye className="w-[18px] h-[18px]" />
                    )}
                  </button>
                </div>
                {fieldErrors.password && (
                  <p className="font-body text-body-sm text-error">{fieldErrors.password}</p>
                )}
              </div>

              <div className="flex items-center justify-between gap-gutter-sm">
                <label className="inline-flex items-center gap-gutter-sm cursor-pointer select-none">
                  <input
                    type="checkbox"
                    checked={rememberMe}
                    onChange={(e) => setRememberMe(e.target.checked)}
                    className="w-4 h-4 rounded-sm border-outline-variant text-primary focus:ring-primary"
                  />
                  <span className="font-body text-body-md text-on-surface-variant">Remember me</span>
                </label>

                <Link
                  href="/forgot-password"
                  className="font-label text-label-lg text-primary hover:underline rounded-sm"
                >
                  Forgot password?
                </Link>
              </div>

              <Button type="submit" loading={loading} className="w-full py-gutter-sm">
                {loading ? 'Signing In...' : 'Sign In'}
              </Button>
            </form>
          </section>

          <BrandSupportFooter />
        </div>
      </main>
    </div>
  );
}

export default function LoginPage() {
  return (
    <Suspense fallback={<div className="min-h-screen bg-background" />}>
      <LoginFormContent />
    </Suspense>
  );
}
