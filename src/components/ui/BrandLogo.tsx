import Image from 'next/image';
import React from 'react';
import { cn } from '@/lib/utils';

export function BrandLogo({
  size = 'compact',
  className,
}: {
  size?: 'compact' | 'auth';
  className?: string;
}) {
  return (
    <span
      className={cn(
        'inline-flex items-center justify-center rounded bg-white border border-outline-variant/50 shrink-0 overflow-hidden',
        size === 'auth' ? 'px-1.5 py-1 shadow-2xs' : 'px-1 py-0.5',
        className
      )}
    >
      <Image
        src="/logo.png"
        alt="NGO जानकारी"
        width={150}
        height={80}
        priority
        className={cn('w-auto object-contain', size === 'auth' ? 'h-9' : 'h-6')}
      />
    </span>
  );
}
