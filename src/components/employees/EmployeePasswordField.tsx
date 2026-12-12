'use client';

import React, { useState } from 'react';
import { Check, CheckCircle2, Circle, Copy, Eye, EyeOff, MessageCircle, Sparkles } from 'lucide-react';
import { Button } from '@/components/ui/Button';
import { validatePasswordStrength } from '@/lib/auth/password-rules';
import { cn, normalizeWhatsAppPhone } from '@/lib/utils';

export function generateClientStrongPassword(length = 12): string {
  const upper = 'ABCDEFGHJKLMNPQRSTUVWXYZ';
  const lower = 'abcdefghijkmnpqrstuvwxyz';
  const digits = '23456789';
  const special = '!@#$%^&*';
  const all = upper + lower + digits + special;

  const pickIndex = (max: number) => {
    if (typeof window !== 'undefined' && window.crypto?.getRandomValues) {
      const buf = new Uint32Array(1);
      window.crypto.getRandomValues(buf);
      return buf[0] % max;
    }
    return Math.floor(Math.random() * max);
  };

  const chars = [
    upper[pickIndex(upper.length)],
    lower[pickIndex(lower.length)],
    digits[pickIndex(digits.length)],
    special[pickIndex(special.length)],
  ];
  while (chars.length < length) {
    chars.push(all[pickIndex(all.length)]);
  }
  for (let i = chars.length - 1; i > 0; i--) {
    const j = pickIndex(i + 1);
    [chars[i], chars[j]] = [chars[j], chars[i]];
  }
  return chars.join('');
}

export function buildEmployeeCredentialsWhatsAppUrl(params: {
  name: string;
  email: string;
  password: string;
  phone?: string;
  isReset?: boolean;
}): { url: string; hasPhone: boolean } {
  const origin =
    typeof window !== 'undefined' ? `${window.location.origin}/login` : 'https://njmanagement.vercel.app/login';
  const msg = [
    `Hello ${params.name},`,
    '',
    params.isReset
      ? 'Your NJI Manager workspace password has been updated:'
      : 'Your NJI Manager workspace account is ready:',
    '',
    `Login URL: ${origin}`,
    `Email / Username: ${params.email}`,
    `Password: ${params.password}`,
  ].join('\n');
  const waPhone = normalizeWhatsAppPhone(params.phone);
  const base = waPhone ? `https://wa.me/${waPhone}` : 'https://wa.me/';
  return {
    url: `${base}?text=${encodeURIComponent(msg)}`,
    hasPhone: Boolean(waPhone),
  };
}

export function EmployeePasswordField({
  label = 'Password',
  value,
  onChange,
  requireChange,
  onRequireChange,
  requireChangeLabel = 'Require password change on next login',
  required = true,
  placeholder = 'Set a strong password (min 8 chars)',
}: {
  label?: string;
  value: string;
  onChange: (next: string) => void;
  requireChange: boolean;
  onRequireChange: (next: boolean) => void;
  requireChangeLabel?: string;
  required?: boolean;
  placeholder?: string;
}) {
  const [showPw, setShowPw] = useState(false);
  const strength = validatePasswordStrength(value);

  const rules = [
    { label: '8+ chars', ok: strength.checks.minLength },
    { label: 'Uppercase', ok: strength.checks.hasUpper },
    { label: 'Number', ok: strength.checks.hasNumber },
    { label: 'Symbol (!@#$%^&*)', ok: strength.checks.hasSpecial },
  ];

  return (
    <div className="space-y-2">
      <div className="flex items-center justify-between gap-2">
        <label className="block font-label text-label-md text-on-surface">
          {label} {required && <span className="text-error">*</span>}
        </label>
        <button
          type="button"
          onClick={() => {
            onChange(generateClientStrongPassword());
            setShowPw(true);
          }}
          className="inline-flex items-center gap-1 font-label text-label-sm text-primary hover:underline"
        >
          <Sparkles className="w-3 h-3" />
          <span>Generate</span>
        </button>
      </div>

      <div className="relative flex items-center">
        <input
          type={showPw ? 'text' : 'password'}
          required={required}
          value={value}
          onChange={(e) => onChange(e.target.value)}
          placeholder={placeholder}
          className="w-full rounded border border-outline-variant bg-surface pl-gutter-md pr-9 py-1.5 font-mono text-mono-sm text-on-surface placeholder:font-body placeholder:text-outline focus:border-primary focus:outline-none"
        />
        <button
          type="button"
          onClick={() => setShowPw((p) => !p)}
          aria-label={showPw ? 'Hide password' : 'Show password'}
          className="absolute right-2 text-on-surface-variant hover:text-on-surface"
        >
          {showPw ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
        </button>
      </div>

      <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
        {rules.map((r) => (
          <span
            key={r.label}
            className={cn(
              'inline-flex items-center gap-1 font-body text-[11px]',
              r.ok ? 'text-success' : 'text-on-surface-variant'
            )}
          >
            {r.ok ? (
              <CheckCircle2 className="w-3 h-3 shrink-0" />
            ) : (
              <Circle className="w-3 h-3 shrink-0 text-outline" />
            )}
            <span>{r.label}</span>
          </span>
        ))}
      </div>

      <label className="inline-flex items-center gap-2 pt-0.5 cursor-pointer select-none">
        <input
          type="checkbox"
          checked={requireChange}
          onChange={(e) => onRequireChange(e.target.checked)}
          className="w-4 h-4 rounded-sm border-outline-variant text-primary focus:ring-primary"
        />
        <span className="font-body text-body-sm text-on-surface-variant">
          {requireChangeLabel}
        </span>
      </label>
    </div>
  );
}

export function CredentialsSharePanel({
  name,
  email,
  password,
  phone,
  isReset = false,
  onDone,
}: {
  name: string;
  email: string;
  password: string;
  phone?: string;
  isReset?: boolean;
  onDone: () => void;
}) {
  const [copied, setCopied] = useState(false);

  async function handleCopy() {
    const loginUrl =
      typeof window !== 'undefined' ? `${window.location.origin}/login` : 'https://njmanagement.vercel.app/login';
    await navigator.clipboard.writeText(
      `Login: ${loginUrl}\nEmail: ${email}\nPassword: ${password}`
    );
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  }

  function handleWhatsApp() {
    const { url } = buildEmployeeCredentialsWhatsAppUrl({
      name,
      email,
      password,
      phone,
      isReset,
    });
    window.open(url, '_blank', 'noopener,noreferrer');
  }

  return (
    <div className="space-y-gutter-md">
      <div className="rounded-md border border-outline-variant bg-surface-container-low p-gutter-md space-y-2 font-mono text-mono-sm">
        <div>
          <span className="text-outline block text-label-sm font-label">Email</span>
          <span className="text-on-surface break-all">{email}</span>
        </div>
        <div>
          <span className="text-outline block text-label-sm font-label">Password</span>
          <span className="text-primary font-semibold break-all">{password}</span>
        </div>
      </div>

      <div className="flex flex-wrap justify-end gap-gutter-sm">
        <Button type="button" variant="secondary" onClick={handleWhatsApp}>
          <MessageCircle className="w-4 h-4 text-success" />
          <span>WhatsApp</span>
        </Button>
        <Button type="button" variant="secondary" onClick={handleCopy}>
          {copied ? <Check className="w-4 h-4 text-success" /> : <Copy className="w-4 h-4" />}
          <span>{copied ? 'Copied' : 'Copy'}</span>
        </Button>
        <Button type="button" onClick={onDone}>
          Done
        </Button>
      </div>
    </div>
  );
}
