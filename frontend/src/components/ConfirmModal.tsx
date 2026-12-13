import { useEffect } from 'react';
import { ErrorAlert } from './ErrorAlert';

interface ConfirmModalProps {
  isOpen: boolean;
  title: string;
  message: string;
  confirmLabel: string;
  pendingLabel: string;
  isPending: boolean;
  errorMessage?: string | null;
  tone?: 'danger' | 'neutral';
  onConfirm: () => void;
  onClose: () => void;
}

/**
 * Generic confirmation dialog for destructive or inventory-changing admin and booking actions.
 */
export function ConfirmModal({
  isOpen,
  title,
  message,
  confirmLabel,
  pendingLabel,
  isPending,
  errorMessage,
  tone = 'danger',
  onConfirm,
  onClose,
}: ConfirmModalProps) {
  useEffect(() => {
    if (!isOpen) {
      return;
    }

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape' && !isPending) {
        onClose();
      }
    };

    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [isOpen, isPending, onClose]);

  if (!isOpen) {
    return null;
  }

  const confirmClassName =
    tone === 'danger'
      ? 'rounded-full border border-rose-200 bg-rose-600 px-5 py-2 text-sm font-semibold text-white hover:bg-rose-700 disabled:opacity-50 transition cursor-pointer'
      : 'rounded-full bg-prestiva-cta px-5 py-2 text-sm font-semibold text-white disabled:opacity-60 transition cursor-pointer';

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-ink/40 p-4"
      onClick={(event) => {
        if (event.target === event.currentTarget && !isPending) {
          onClose();
        }
      }}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="confirm-modal-title"
        className="w-full max-w-sm overflow-hidden rounded-3xl border border-border bg-prestiva-card shadow-lg"
      >
        <div className="px-6 py-5 space-y-3">
          <h2
            id="confirm-modal-title"
            className="text-lg font-semibold text-ink"
          >
            {title}
          </h2>
          <p className="text-sm text-muted">{message}</p>
          <ErrorAlert message={errorMessage} />
        </div>

        <div className="bg-card border-t border-border px-6 py-3.5 flex items-center justify-end gap-3">
          <button
            type="button"
            disabled={isPending}
            onClick={onClose}
            className="rounded-full border border-border bg-surface px-4 py-2 text-sm font-medium text-ink hover:bg-canvas disabled:opacity-40 transition cursor-pointer"
          >
            Keep
          </button>
          <button
            type="button"
            disabled={isPending}
            onClick={onConfirm}
            className={confirmClassName}
          >
            {isPending ? pendingLabel : confirmLabel}
          </button>
        </div>
      </div>
    </div>
  );
}
