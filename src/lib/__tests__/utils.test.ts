import { describe, expect, it } from 'vitest';
import { buildWhatsAppDocsUrl, cn, formatDate, formatUtcDate } from '../utils';

describe('cn tailwind-merge custom token support', () => {
  it('preserves custom font-size tokens alongside semantic text-color tokens', () => {
    expect(cn('px-1.5 py-0.5 rounded font-label text-label-sm border', 'bg-primary-container text-on-primary-container')).toBe(
      'px-1.5 py-0.5 rounded font-label text-label-sm border bg-primary-container text-on-primary-container'
    );

    expect(cn('inline-flex items-center font-label text-label-md', 'text-error')).toBe(
      'inline-flex items-center font-label text-label-md text-error'
    );

    expect(cn('mt-gutter-sm font-headline text-headline-lg tabular-nums', 'text-warning')).toBe(
      'mt-gutter-sm font-headline text-headline-lg tabular-nums text-warning'
    );

    expect(cn('bg-primary text-on-primary', 'px-gutter-md py-1.5 text-label-lg')).toBe(
      'bg-primary text-on-primary px-gutter-md py-1.5 text-label-lg'
    );
  });

  it('still deduplicates conflicting font sizes or conflicting text colors', () => {
    expect(cn('text-label-sm text-label-lg')).toBe('text-label-lg');
    expect(cn('text-on-surface text-error')).toBe('text-error');
  });

  it('formats dates consistently in IST vs UTC', () => {
    // 2026-12-05T20:00:00Z is Dec 06 01:30 AM in Asia/Kolkata (+05:30)
    const utcNight = '2026-12-05T20:00:00.000Z';
    expect(formatDate(utcNight)).toBe('Dec 06, 2026');
    expect(formatUtcDate(utcNight)).toBe('Dec 05, 2026');
  });

  it('builds WhatsApp required docs URL with normalized Indian phone number', () => {
    const res = buildWhatsAppDocsUrl({
      phone: '9826012345',
      clientName: 'Narmada Trust',
      serviceName: 'Permanent 12A',
      docs: ['Trust Deed', 'PAN Card'],
    });
    expect(res.hasPhone).toBe(true);
    expect(res.url).toContain('https://wa.me/919826012345?text=');
    expect(res.message).toContain('Hello Narmada Trust');
    expect(res.message).toContain('1. Trust Deed');
    expect(res.message).toContain('2. PAN Card');
  });
});
