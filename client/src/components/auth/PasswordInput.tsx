import { Eye, EyeOff } from 'lucide-react';
import * as React from 'react';
import { cn } from '../../lib/utils';

export interface PasswordInputProps
  extends Omit<React.InputHTMLAttributes<HTMLInputElement>, 'type'> {
  visible: boolean;
  onVisibilityChange: (visible: boolean) => void;
}

export const PasswordInput = React.forwardRef<HTMLInputElement, PasswordInputProps>(
  ({ className, visible, onVisibilityChange, disabled, ...props }, ref) => {
    return (
      <div className="relative">
        <input
          ref={ref}
          type={visible ? 'text' : 'password'}
          disabled={disabled}
          className={cn(
            'flex h-11 w-full rounded-lg border border-[var(--rc-border)] bg-[var(--rc-surface)] pl-3.5 pr-11 py-2 text-sm text-[var(--rc-text)] placeholder:text-[var(--rc-placeholder)] shadow-sm transition-[border-color,box-shadow,background-color] duration-150 focus:border-[var(--rc-primary)] focus:outline-none focus:ring-2 focus:ring-[var(--rc-primary)] disabled:cursor-not-allowed disabled:bg-[var(--rc-bg-secondary)]',
            className,
          )}
          {...props}
        />
        <button
          type="button"
          disabled={disabled}
          aria-label={visible ? 'Hide password' : 'Show password'}
          aria-pressed={visible}
          onMouseDown={(e) => {
            // Keep focus on the password input when toggling visibility so the panda
            // smoothly reveals or covers its eyes without losing field focus.
            e.preventDefault();
          }}
          onClick={() => onVisibilityChange(!visible)}
          className="absolute right-1.5 top-1/2 flex h-8 w-8 -translate-y-1/2 items-center justify-center rounded-lg text-[var(--rc-text-secondary)] transition-colors hover:bg-[var(--rc-wash)] hover:text-[var(--rc-primary)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--rc-primary)] focus-visible:ring-offset-1 focus-visible:ring-offset-[var(--rc-surface)] disabled:pointer-events-none disabled:opacity-50"
        >
          {visible ? (
            <EyeOff className="h-4 w-4" aria-hidden="true" />
          ) : (
            <Eye className="h-4 w-4" aria-hidden="true" />
          )}
        </button>
      </div>
    );
  },
);
PasswordInput.displayName = 'PasswordInput';
