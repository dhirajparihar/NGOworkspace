import { describe, expect, it } from 'vitest';
import { cn } from '../utils';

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
});
