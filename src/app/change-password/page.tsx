'use client';

import React, { Suspense, useEffect, useState } from 'react';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import {
  AlertCircle,
  ArrowLeft,
  CheckCircle2,
  Circle,
  Eye,
  EyeOff,
  Layers,
} from 'lucide-react';
import { Button } from '@/components/ui/Button';
import { validatePasswordStrength } from '@/lib/auth/password-rules';
import { cn } from '@/lib/utils';

function ChangePasswordContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const resetToken = searchParams.get('token') || '';

  const [mustChangePassword, setMustChangePassword] = useState(true);
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showNew, setShowNew] = useState(false);
  const [showConfirm, setShowConfirm] = useState(false);
  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const [success, setSuccess] = useState(false);

  useEffect(() => {
    if (resetToken) {
      setMustChangePassword(true);
      return;
    }
    fetch('/api/auth/me')
      .then((r) => (r.ok ? r.json() : null))
      .then((data) => {
        if (data?.user) {
          setMustChangePassword(Boolean(data.user.mustChangePassword));
        }
      })
      .catch(() => {});
  }, [resetToken]);

  const strength = validatePasswordStrength(newPassword);
  const metCount = Object.values(strength.checks).filter(Boolean).length;
  const matches = confirmPassword.length > 0 && newPassword === confirmPassword;

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setErrorMsg('');

    if (!strength.valid || newPassword !== confirmPassword) {
      setErrorMsg('Ensure your new password meets all requirements and both fields match.');
      return;
    }

    setLoading(true);
    try {
      const res = await fetch('/api/auth/change-password', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          currentPassword: !resetToken && !mustChangePassword ? currentPassword : undefined,
          resetToken: resetToken || undefined,
          newPassword,
          confirmPassword,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        if (data.error?.code === 'RESET_TOKEN_EXPIRED') {
          router.push('/forgot-password?error=expired');
          return;
        }
        setErrorMsg(data.error?.message || 'Unable to update password.');
        setLoading(false);
        return;
      }
      setSuccess(true);
      setLoading(false);
    } catch {
      setErrorMsg('Network error. Please try again.');
      setLoading(false);
    }
  }

  const ruleItems = [
    { label: 'At least 8 characters', passed: strength.checks.minLength },
    { label: 'One uppercase letter (A-Z)', passed: strength.checks.hasUpper },
    { label: 'One number (0-9)', passed: strength.checks.hasNumber },
    { label: 'One special character (!@#$%^&*)', passed: strength.checks.hasSpecial },
  ];

  return (
    <div className="min-h-screen flex flex-col justify-between bg-background">
      <main className="flex-1 flex flex-col items-center justify-center px-gutter-lg py-section">
        <div className="w-full max-w-[420px] flex flex-col gap-gutter-xl">
          <section
            aria-labelledby="change-password-heading"
            className="w-full bg-surface border border-outline-variant rounded-md p-gutter-xl sm:p-section flex flex-col gap-gutter-xl"
          >
            <div className="flex flex-col gap-gutter-lg">
              <div className="flex items-center justify-between gap-gutter-sm">
                <div className="flex items-center gap-gutter-sm">
                  <div className="w-8 h-8 rounded bg-primary flex items-center justify-center text-on-primary shrink-0">
                    <Layers className="w-[18px] h-[18px]" aria-hidden="true" />
                  </div>
                  <span className="font-headline text-headline-md text-on-surface">
                    NGO Workspace
                  </span>
                </div>
                {mustChangePassword && !resetToken && (
                  <span className="inline-flex items-center gap-gutter-xs px-gutter-sm py-0.5 rounded-full bg-warning-container text-on-warning-container">
                    <span className="w-1.5 h-1.5 rounded-full bg-warning" aria-hidden="true" />
                    <span className="font-label text-label-sm">Action Required</span>
                  </span>
                )}
              </div>

              <div className="flex flex-col gap-gutter-xs">
                <h1
                  id="change-password-heading"
                  className="font-headline text-headline-lg text-on-surface"
                >
                  Change Password
                </h1>
                <p className="font-body text-body-lg text-on-surface-variant">
                  {resetToken
                    ? 'Create a new password for your NGO Workspace account.'
                    : mustChangePassword
                      ? 'You are using a temporary password. Create a new password before accessing your workspace.'
                      : 'Update your account password to keep your workspace secure.'}
                </p>
              </div>
            </div>

            {success ? (
              <div className="flex flex-col gap-gutter-lg" role="status" aria-live="polite">
                <div className="rounded p-gutter-md border border-success bg-success-container text-on-success-container flex items-start gap-gutter-sm">
                  <CheckCircle2 className="w-[18px] h-[18px] shrink-0 mt-0.5" aria-hidden="true" />
                  <div className="flex flex-col gap-gutter-xs">
                    <p className="font-label text-label-lg">Password successfully changed</p>
                    <p className="font-body text-body-sm">
                      Your account is now secured. Sign in with your new password to access your
                      dashboard.
                    </p>
                  </div>
                </div>
                <Link
                  href="/login?state=password-changed"
                  className="w-full inline-flex items-center justify-center px-gutter-md py-gutter-sm rounded bg-primary text-on-primary font-label text-label-lg hover:opacity-90"
                >
                  Continue to Sign In
                </Link>
              </div>
            ) : (
              <form onSubmit={handleSubmit} className="flex flex-col gap-gutter-lg" noValidate>
                {errorMsg && (
                  <div
                    role="alert"
                    className="rounded p-gutter-md border border-error bg-error-container text-on-error-container flex items-start gap-gutter-sm"
                  >
                    <AlertCircle className="w-[18px] h-[18px] shrink-0 mt-0.5" aria-hidden="true" />
                    <p className="font-body text-body-sm">{errorMsg}</p>
                  </div>
                )}

                {!resetToken && !mustChangePassword && (
                  <div className="flex flex-col gap-gutter-xs">
                    <label htmlFor="current-password" className="font-label text-label-lg text-on-surface">
                      Current Password
                    </label>
                    <input
                      id="current-password"
                      type="password"
                      value={currentPassword}
                      onChange={(e) => setCurrentPassword(e.target.value)}
                      required
                      className="w-full px-gutter-md py-gutter-sm rounded bg-surface text-on-surface border border-outline-variant font-body text-body-lg focus:outline-none focus:border-primary focus:ring-1 focus:ring-primary"
                    />
                  </div>
                )}

                <div className="flex flex-col gap-gutter-xs">
                  <label htmlFor="new-password" className="font-label text-label-lg text-on-surface">
                    New Password
                  </label>
                  <div className="relative flex items-center">
                    <input
                      id="new-password"
                      type={showNew ? 'text' : 'password'}
                      autoComplete="new-password"
                      value={newPassword}
                      onChange={(e) => setNewPassword(e.target.value)}
                      placeholder="Create a strong password"
                      className="w-full pl-gutter-md pr-10 py-gutter-sm rounded bg-surface text-on-surface placeholder:text-outline border border-outline-variant font-body text-body-lg focus:outline-none focus:border-primary focus:ring-1 focus:ring-primary"
                    />
                    <button
                      type="button"
                      onClick={() => setShowNew((p) => !p)}
                      aria-label={showNew ? 'Hide new password' : 'Show new password'}
                      className="absolute right-2 inline-flex items-center justify-center w-7 h-7 rounded text-on-surface-variant hover:bg-surface-container"
                    >
                      {showNew ? <EyeOff className="w-[18px] h-[18px]" /> : <Eye className="w-[18px] h-[18px]" />}
                    </button>
                  </div>
                </div>

                <div className="rounded p-gutter-md bg-surface-container-low border border-outline-variant flex flex-col gap-gutter-sm">
                  <div className="flex items-center justify-between gap-gutter-sm">
                    <span className="font-label text-label-md text-on-surface">
                      Password requirements
                    </span>
                    <span className="font-label text-label-sm text-outline tabular-nums">
                      {metCount} of 4 met
                    </span>
                  </div>
                  <ul className="flex flex-col gap-gutter-xs">
                    {ruleItems.map((rule) => (
                      <li
                        key={rule.label}
                        className={cn(
                          'flex items-center gap-gutter-sm',
                          rule.passed ? 'text-on-surface' : 'text-on-surface-variant'
                        )}
                      >
                        {rule.passed ? (
                          <CheckCircle2 className="w-4 h-4 text-success shrink-0" />
                        ) : (
                          <Circle className="w-4 h-4 text-outline shrink-0" />
                        )}
                        <span className="font-body text-body-sm">{rule.label}</span>
                      </li>
                    ))}
                  </ul>
                </div>

                <div className="flex flex-col gap-gutter-xs">
                  <label
                    htmlFor="confirm-password"
                    className="font-label text-label-lg text-on-surface"
                  >
                    Confirm Password
                  </label>
                  <div className="relative flex items-center">
                    <input
                      id="confirm-password"
                      type={showConfirm ? 'text' : 'password'}
                      autoComplete="new-password"
                      value={confirmPassword}
                      onChange={(e) => setConfirmPassword(e.target.value)}
                      placeholder="Re-enter your new password"
                      className="w-full pl-gutter-md pr-10 py-gutter-sm rounded bg-surface text-on-surface placeholder:text-outline border border-outline-variant font-body text-body-lg focus:outline-none focus:border-primary focus:ring-1 focus:ring-primary"
                    />
                    <button
                      type="button"
                      onClick={() => setShowConfirm((p) => !p)}
                      aria-label={showConfirm ? 'Hide confirm password' : 'Show confirm password'}
                      className="absolute right-2 inline-flex items-center justify-center w-7 h-7 rounded text-on-surface-variant hover:bg-surface-container"
                    >
                      {showConfirm ? (
                        <EyeOff className="w-[18px] h-[18px]" />
                      ) : (
                        <Eye className="w-[18px] h-[18px]" />
                      )}
                    </button>
                  </div>
                  {confirmPassword.length > 0 && !matches && (
                    <p className="font-body text-body-sm text-error">Passwords do not match.</p>
                  )}
                </div>

                <Button type="submit" loading={loading} className="w-full py-gutter-sm">
                  {loading ? 'Saving...' : 'Save Password'}
                </Button>

                <div className="flex justify-center pt-gutter-xs">
                  <Link
                    href="/login"
                    className="inline-flex items-center gap-gutter-xs font-label text-label-md text-on-surface-variant hover:text-on-surface"
                  >
                    <ArrowLeft className="w-4 h-4" aria-hidden="true" />
                    <span>Back to Sign In</span>
                  </Link>
                </div>
              </form>
            )}
          </section>
        </div>
      </main>
    </div>
  );
}

export default function ChangePasswordPage() {
  return (
    <Suspense fallback={<div className="min-h-screen bg-background" />}>
      <ChangePasswordContent />
    </Suspense>
  );
}
