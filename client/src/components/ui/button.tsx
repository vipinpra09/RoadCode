import { cva, type VariantProps } from 'class-variance-authority';
import * as React from 'react';
import { cn } from '../../lib/utils';

export const buttonVariants = cva(
  'inline-flex items-center justify-center gap-2 whitespace-nowrap rounded-lg text-sm font-medium touch-manipulation transition-[transform,opacity,background-color,border-color,color] duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--rc-primary)] focus-visible:ring-offset-2 focus-visible:ring-offset-[var(--rc-bg)] disabled:pointer-events-none disabled:opacity-50',
  {
    variants: {
      variant: {
        primary:
          'bg-[var(--rc-button)] text-[var(--rc-button-text)] hover:bg-[var(--rc-button-hover)] active:scale-[0.98]',
        gradient:
          'bg-[var(--rc-button)] text-[var(--rc-button-text)] hover:bg-[var(--rc-button-hover)] active:scale-[0.98]',
        secondary:
          'bg-[var(--rc-bg-secondary)] text-[var(--rc-text)] hover:bg-[var(--rc-wash)]',
        outline:
          'border border-[var(--rc-border)] bg-[var(--rc-surface)] text-[var(--rc-text)] hover:border-[var(--rc-primary)] hover:bg-[var(--rc-wash)]',
        ghost:
          'text-[var(--rc-text-secondary)] hover:bg-[var(--rc-wash)] hover:text-[var(--rc-text)]',
        danger:
          'bg-[var(--rc-danger-button)] text-[#fffdf8] hover:bg-[var(--rc-danger-button-hover)] active:scale-[0.98]',
      },
      size: {
        sm: 'h-8 px-3 text-xs rounded-lg',
        md: 'h-10 px-4 py-2',
        lg: 'h-11 px-5 text-sm font-semibold rounded-lg',
        icon: 'size-9 p-0',
      },
    },
    defaultVariants: {
      variant: 'primary',
      size: 'md',
    },
  },
);

interface ButtonProps
  extends React.ButtonHTMLAttributes<HTMLButtonElement>,
    VariantProps<typeof buttonVariants> {
  loading?: boolean;
}

export const Button = React.forwardRef<HTMLButtonElement, ButtonProps>(
  ({ className, variant, size, loading, children, disabled, ...props }, ref) => (
    <button
      ref={ref}
      className={cn(buttonVariants({ variant, size }), className)}
      disabled={disabled || loading}
      aria-busy={loading || undefined}
      {...props}
    >
      {loading && (
        <span
          aria-hidden="true"
          className="h-4 w-4 animate-spin rounded-full border-2 border-current border-t-transparent"
        />
      )}
      {children}
    </button>
  ),
);
Button.displayName = 'Button';
