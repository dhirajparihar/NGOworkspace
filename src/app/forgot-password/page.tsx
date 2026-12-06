'use client';

import React, { Suspense, useState } from 'react';
import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import { ArrowLeft, Layers, Link2Off, MailCheck } from 'lucide-react';
import { Button } from '@/components/ui/Button';

function ForgotPasswordContent() {
  const searchParams = useSearchParams();
  const isExpired = searchParams.get('error') === 'expired';

  const [email, setEmail] = useState('');
  const [emailError, setEmailError] = useState('');
  const [loading, setLoading] = useState(false);
  const [sent, setSent] = useState(false);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    const trimmed = email.trim();
    if (!trimmed || !trimmed.includes('@')) {
      setEmailError('Please enter a valid email address.');
      return;
    }
    setEmailError('');
    setLoading(true);
    try {
      const res = await fetch('/api/auth/forgot-password', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: trimmed }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setEmailError(data?.error?.message || 'Unable to process request. Please try again.');
        return;
      }
      setSent(true);
    } catch {
      setEmailError('Network error. Please check your connection and try again.');
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="min-h-screen flex flex-col justify-between bg-background">
      <main className="flex-1 flex flex-col items-center justify-center px-gutter-lg py-section">
        <div className="w-full max-w-[420px] flex flex-col gap-gutter-xl">
          <section
            aria-labelledby="forgot-password-heading"
            className="w-full bg-surface border border-outline-variant rounded-md p-gutter-xl sm:p-section flex flex-col gap-gutter-xl"
          >
            <div className="flex flex-col gap-gutter-lg">
              <div className="flex items-center gap-gutter-sm">
                <div className="w-8 h-8 rounded bg-primary flex items-center justify-center text-on-primary shrink-0">
                  <Layers className="w-[18px] h-[18px]" aria-hidden="true" />
                </div>
                <span className="font-headline text-headline-md text-on-surface">
                  NGO Workspace
                </span>
              </div>

              <div className="flex flex-col gap-gutter-xs">
                <h1
                  id="forgot-password-heading"
                  className="font-headline text-headline-lg text-on-surface"
                >
                  Forgot Password
                </h1>
                <p className="font-body text-body-lg text-on-surface-variant">
                  Enter your registered email address and we will send you a password reset link.
                </p>
              </div>
            </div>

            {isExpired && !sent && (
              <div
                role="alert"
                className="rounded p-gutter-md border border-warning bg-warning-container text-on-warning-container flex items-start gap-gutter-sm"
              >
                <Link2Off className="w-[18px] h-[18px] shrink-0 mt-0.5" aria-hidden="true" />
                <div className="flex flex-col gap-gutter-xs">
                  <p className="font-label text-label-lg">Password reset link expired</p>
                  <p className="font-body text-body-sm">
                    Your previous reset link has expired. Enter your email below to request a new one.
                  </p>
                </div>
              </div>
            )}

            {sent ? (
              <div className="flex flex-col gap-gutter-lg" role="status" aria-live="polite">
                <div className="rounded p-gutter-md border border-info bg-info-container text-on-info-container flex items-start gap-gutter-sm">
                  <MailCheck className="w-[18px] h-[18px] shrink-0 mt-0.5" aria-hidden="true" />
                  <div className="flex flex-col gap-gutter-xs">
                    <p className="font-label text-label-lg">Check your inbox</p>
                    <p className="font-body text-body-sm">
                      If an account is associated with that email address, you will receive a
                      password reset link shortly. Or ask your Admin to trigger a direct password reset.
                    </p>
                  </div>
                </div>

                <Link
                  href="/login"
                  className="w-full inline-flex items-center justify-center px-gutter-md py-gutter-sm rounded bg-primary text-on-primary font-label text-label-lg hover:opacity-90"
                >
                  Back to Login
                </Link>

                <button
                  type="button"
                  onClick={() => setSent(false)}
                  className="font-label text-label-md text-on-surface-variant hover:text-on-surface"
                >
                  Try a different email address
                </button>
              </div>
            ) : (
              <form onSubmit={handleSubmit} className="flex flex-col gap-gutter-lg" noValidate>
                <div className="flex flex-col gap-gutter-xs">
                  <label htmlFor="reset-email" className="font-label text-label-lg text-on-surface">
                    Registered Email
                  </label>
                  <input
                    id="reset-email"
                    type="email"
                    autoComplete="email"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    disabled={loading}
                    placeholder="name@organization.org"
                    className="w-full px-gutter-md py-gutter-sm rounded bg-surface text-on-surface placeholder:text-outline border border-outline-variant font-body text-body-lg focus:outline-none focus:border-primary focus:ring-1 focus:ring-primary"
                  />
                  {emailError && <p className="font-body text-body-sm text-error">{emailError}</p>}
                </div>

                <Button type="submit" loading={loading} className="w-full py-gutter-sm">
                  {loading ? 'Sending Reset Link...' : 'Send Reset Link'}
                </Button>

                <div className="flex justify-center pt-gutter-xs">
                  <Link
                    href="/login"
                    className="inline-flex items-center gap-gutter-xs font-label text-label-lg text-primary hover:underline"
                  >
                    <ArrowLeft className="w-4 h-4" aria-hidden="true" />
                    <span>Back to Login</span>
                  </Link>
                </div>
              </form>
            )}
          </section>

          <footer className="text-center">
            <p className="font-body text-body-sm text-outline">
              © {new Date().getFullYear()} NGO Workspace. Internal Consultancy Platform.
            </p>
          </footer>
        </div>
      </main>
    </div>
  );
}

export default function ForgotPasswordPage() {
  return (
    <Suspense fallback={<div className="min-h-screen bg-background" />}>
      <ForgotPasswordContent />
    </Suspense>
  );
}
