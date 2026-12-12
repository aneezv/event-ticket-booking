import { AlertCircle } from 'lucide-react';

interface ErrorAlertProps {
  message?: string | null;
}

/**
 * Displays an accessible error alert banner when a non-empty message is provided.
 */
export function ErrorAlert({ message }: ErrorAlertProps) {
  if (!message?.trim()) {
    return null;
  }

  return (
    <div
      role="alert"
      className="flex items-start gap-2.5 rounded-2xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-800"
    >
      <AlertCircle
        className="h-4 w-4 shrink-0 mt-0.5 text-rose-600"
        aria-hidden="true"
      />
      <span>{message}</span>
    </div>
  );
}
