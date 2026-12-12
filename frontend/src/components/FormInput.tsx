import { Eye, EyeOff } from 'lucide-react';
import { forwardRef, useState } from 'react';
import type { InputHTMLAttributes } from 'react';

interface FormInputProps extends InputHTMLAttributes<HTMLInputElement> {
  id: string;
  label: string;
  error?: string;
  enablePasswordToggle?: boolean;
}

/**
 * Accessible labelled input field with inline error styling and optional password visibility toggle.
 */
export const FormInput = forwardRef<HTMLInputElement, FormInputProps>(
  function FormInput(
    {
      id,
      label,
      error,
      enablePasswordToggle = false,
      type = 'text',
      className,
      ...rest
    },
    ref,
  ) {
    const [showPassword, setShowPassword] = useState(false);
    const hasPasswordToggle = enablePasswordToggle && type === 'password';
    const resolvedType = hasPasswordToggle
      ? showPassword
        ? 'text'
        : 'password'
      : type;
    const errorId = `${id}-error`;

    return (
      <div className="space-y-1.5">
        <label htmlFor={id} className="block text-sm font-medium text-ink">
          {label}
        </label>
        <div className="relative">
          <input
            ref={ref}
            id={id}
            type={resolvedType}
            aria-invalid={error ? 'true' : 'false'}
            aria-describedby={error ? errorId : undefined}
            className={`w-full rounded-2xl border bg-surface px-4 py-2.5 text-sm text-ink placeholder:text-muted focus:outline-none focus:ring-2 focus:ring-charcoal/15 transition ${
              error ? 'border-rose-400' : 'border-border focus:border-ink'
            } ${hasPasswordToggle ? 'pr-11' : ''} ${className ?? ''}`}
            {...rest}
          />
          {hasPasswordToggle && (
            <button
              type="button"
              onClick={() => setShowPassword((prev) => !prev)}
              aria-label={showPassword ? 'Hide password' : 'Show password'}
              className="absolute inset-y-0 right-3 inline-flex items-center text-muted hover:text-ink cursor-pointer"
            >
              {showPassword ? (
                <EyeOff className="h-4 w-4" aria-hidden="true" />
              ) : (
                <Eye className="h-4 w-4" aria-hidden="true" />
              )}
            </button>
          )}
        </div>
        {error && (
          <p id={errorId} className="text-xs text-rose-600">
            {error}
          </p>
        )}
      </div>
    );
  },
);
