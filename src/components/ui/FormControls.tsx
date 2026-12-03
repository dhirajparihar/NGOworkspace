import React from 'react';
import { cn } from '@/lib/utils';

const BASE_CONTROL_CLASSES =
  'w-full rounded border border-outline-variant bg-surface text-on-surface placeholder:text-outline focus:border-primary focus:ring-1 focus:ring-primary disabled:opacity-50 disabled:cursor-not-allowed';

const SIZE_CLASSES = {
  sm: 'px-gutter-sm py-1 text-label-md',
  md: 'px-gutter-md py-1.5 text-body-md',
} as const;

export const Input = React.forwardRef<
  HTMLInputElement,
  React.InputHTMLAttributes<HTMLInputElement> & {
    controlSize?: 'sm' | 'md';
    mono?: boolean;
  }
>(({ className, controlSize = 'md', mono = false, ...props }, ref) => (
  <input
    ref={ref}
    className={cn(
      BASE_CONTROL_CLASSES,
      SIZE_CLASSES[controlSize],
      mono ? 'font-mono text-mono-sm' : 'font-body',
      className
    )}
    {...props}
  />
));
Input.displayName = 'Input';

export const Select = React.forwardRef<
  HTMLSelectElement,
  React.SelectHTMLAttributes<HTMLSelectElement> & {
    controlSize?: 'sm' | 'md';
  }
>(({ className, controlSize = 'md', children, ...props }, ref) => (
  <select
    ref={ref}
    className={cn(
      BASE_CONTROL_CLASSES,
      SIZE_CLASSES[controlSize],
      controlSize === 'sm' ? 'font-label' : 'font-body',
      className
    )}
    {...props}
  >
    {children}
  </select>
));
Select.displayName = 'Select';

export const Textarea = React.forwardRef<
  HTMLTextAreaElement,
  React.TextareaHTMLAttributes<HTMLTextAreaElement>
>(({ className, ...props }, ref) => (
  <textarea
    ref={ref}
    className={cn(BASE_CONTROL_CLASSES, 'px-gutter-md py-1.5 font-body text-body-md', className)}
    {...props}
  />
));
Textarea.displayName = 'Textarea';
