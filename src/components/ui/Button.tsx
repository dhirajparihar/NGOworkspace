import React from 'react';
import { Loader2 } from 'lucide-react';
import { cn } from '@/lib/utils';

type ButtonVariant = 'primary' | 'secondary' | 'ghost' | 'destructive';
type ButtonSize = 'sm' | 'md';

export interface ButtonProps extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: ButtonVariant;
  size?: ButtonSize;
  loading?: boolean;
}

const VARIANT_CLASSES: Record<ButtonVariant, string> = {
  primary:
    'bg-primary text-on-primary border border-primary hover:opacity-90 focus-visible:ring-primary',
  secondary:
    'bg-surface text-on-surface border border-outline-variant hover:bg-surface-container-low focus-visible:ring-primary',
  ghost:
    'bg-transparent text-on-surface-variant border border-transparent hover:bg-surface-container hover:text-on-surface focus-visible:ring-primary',
  destructive:
    'bg-error text-on-error border border-error hover:opacity-90 focus-visible:ring-error',
};

const SIZE_CLASSES: Record<ButtonSize, string> = {
  sm: 'px-gutter-sm py-1 text-label-md',
  md: 'px-gutter-md py-1.5 text-label-lg',
};

export const Button = React.forwardRef<HTMLButtonElement, ButtonProps>(
  ({ className, variant = 'primary', size = 'md', loading, disabled, children, ...props }, ref) => {
    return (
      <button
        ref={ref}
        disabled={disabled || loading}
        className={cn(
          'inline-flex items-center justify-center gap-gutter-xs rounded font-label whitespace-nowrap transition-colors duration-state-change ease-state-change focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-offset-2 focus-visible:ring-offset-surface disabled:opacity-50 disabled:cursor-not-allowed',
          VARIANT_CLASSES[variant],
          SIZE_CLASSES[size],
          className
        )}
        {...props}
      >
        {loading && <Loader2 className="w-4 h-4 animate-spin shrink-0" aria-hidden="true" />}
        {children}
      </button>
    );
  }
);

Button.displayName = 'Button';
