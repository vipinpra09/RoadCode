import * as React from 'react';
import { cn } from '../../lib/utils';

export const Label = React.forwardRef<
  HTMLLabelElement,
  React.LabelHTMLAttributes<HTMLLabelElement>
>(({ className, ...props }, ref) => (
  <label
    ref={ref}
    className={cn('mb-1.5 block text-sm font-medium text-[var(--rc-text)]', className)}
    {...props}
  />
));
Label.displayName = 'Label';

export const Input = React.forwardRef<
  HTMLInputElement,
  React.InputHTMLAttributes<HTMLInputElement>
>(({ className, ...props }, ref) => (
  <input
    ref={ref}
    className={cn(
      'flex h-10 w-full rounded-lg border border-[var(--rc-border)] bg-[var(--rc-surface)] px-3.5 py-2 text-sm text-[var(--rc-text)] placeholder:text-[var(--rc-placeholder)] transition-colors focus:border-[var(--rc-primary)] focus:outline-none focus:ring-1 focus:ring-[var(--rc-primary)] disabled:cursor-not-allowed disabled:bg-[var(--rc-bg-secondary)]',
      className,
    )}
    {...props}
  />
));
Input.displayName = 'Input';

export const Textarea = React.forwardRef<
  HTMLTextAreaElement,
  React.TextareaHTMLAttributes<HTMLTextAreaElement>
>(({ className, ...props }, ref) => (
  <textarea
    ref={ref}
    className={cn(
      'flex min-h-[92px] w-full rounded-lg border border-[var(--rc-border)] bg-[var(--rc-surface)] px-3.5 py-2.5 text-sm text-[var(--rc-text)] placeholder:text-[var(--rc-placeholder)] transition-colors focus:border-[var(--rc-primary)] focus:outline-none focus:ring-1 focus:ring-[var(--rc-primary)] disabled:cursor-not-allowed disabled:bg-[var(--rc-bg-secondary)]',
      className,
    )}
    {...props}
  />
));
Textarea.displayName = 'Textarea';

export const Select = React.forwardRef<
  HTMLSelectElement,
  React.SelectHTMLAttributes<HTMLSelectElement>
>(({ className, children, ...props }, ref) => (
  <select
    ref={ref}
    className={cn(
      'flex h-10 w-full rounded-lg border border-[var(--rc-border)] bg-[var(--rc-surface)] px-3 py-2 text-sm text-[var(--rc-text)] transition-colors focus:border-[var(--rc-primary)] focus:outline-none focus:ring-1 focus:ring-[var(--rc-primary)] disabled:cursor-not-allowed disabled:bg-[var(--rc-bg-secondary)]',
      className,
    )}
    {...props}
  >
    {children}
  </select>
));
Select.displayName = 'Select';
