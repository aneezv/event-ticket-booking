import { zodResolver } from '@hookform/resolvers/zod';
import { X } from 'lucide-react';
import { useEffect, useRef } from 'react';
import { useForm } from 'react-hook-form';
import {
  addSeatsSchema,
  type AddSeatsFormValues,
} from '../schemas/admin-event.schema';
import type { PublicEvent } from '../types/event.types';
import { ErrorAlert } from './ErrorAlert';
import { FormInput } from './FormInput';

interface AddSeatsModalProps {
  event: PublicEvent | null;
  isOpen: boolean;
  isSubmitting: boolean;
  errorMessage?: string | null;
  defaultSeats?: number;
  onClose: () => void;
  onConfirm: (seats: number) => void;
}

/**
 * Accessible modal dialog for adding positive integer seat capacity to an existing event.
 */
export function AddSeatsModal({
  event,
  isOpen,
  isSubmitting,
  errorMessage,
  defaultSeats = 10,
  onClose,
  onConfirm,
}: AddSeatsModalProps) {
  const seatsInputRef = useRef<HTMLInputElement | null>(null);

  const {
    register,
    reset,
    handleSubmit,
    formState: { errors },
  } = useForm<AddSeatsFormValues>({
    resolver: zodResolver(addSeatsSchema),
    defaultValues: { seats: defaultSeats },
  });

  useEffect(() => {
    if (isOpen) {
      reset({ seats: defaultSeats });
      seatsInputRef.current?.focus();
    }
  }, [isOpen, event?.id, defaultSeats, reset]);

  useEffect(() => {
    if (!isOpen) {
      return;
    }

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !isSubmitting) {
        onClose();
      }
    };

    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [isOpen, isSubmitting, onClose]);

  if (!isOpen || !event) {
    return null;
  }

  const { ref: registerSeatsRef, ...seatsFieldProps } = register('seats', {
    valueAsNumber: true,
  });

  const handleClose = () => {
    if (!isSubmitting) {
      onClose();
    }
  };

  const submitForm = (values: AddSeatsFormValues) => {
    if (isSubmitting) {
      return;
    }
    onConfirm(values.seats);
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-ink/40 p-4">
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="add-seats-modal-title"
        className="w-full max-w-md max-h-[90vh] flex flex-col overflow-hidden rounded-3xl border border-border bg-prestiva-card shadow-lg"
      >
        <div className="shrink-0 bg-card border-b border-border px-6 py-4 flex items-start justify-between gap-4">
          <div>
            <p className="text-xs font-mono text-muted">{event.eventCode}</p>
            <h2
              id="add-seats-modal-title"
              className="text-xl font-semibold text-ink"
            >
              Add Seats — {event.name}
            </h2>
            <p className="text-xs text-muted mt-0.5">
              Current seats: {event.seatsAvailable}
            </p>
          </div>
          <button
            type="button"
            disabled={isSubmitting}
            onClick={handleClose}
            aria-label="Close modal"
            className="rounded-full border border-border p-1.5 text-muted hover:text-ink disabled:opacity-40 cursor-pointer"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>

        <form
          onSubmit={handleSubmit(submitForm)}
          noValidate
          className="flex flex-1 flex-col min-h-0 overflow-hidden"
        >
          <div className="flex-1 min-h-0 overflow-y-auto px-6 py-4 space-y-4">
            <ErrorAlert message={errorMessage} />

            <FormInput
              id="add-seats-count"
              label="Seats to Add"
              type="number"
              min="1"
              step="1"
              disabled={isSubmitting}
              error={errors.seats?.message}
              {...seatsFieldProps}
              ref={(element) => {
                registerSeatsRef(element);
                seatsInputRef.current = element;
              }}
            />
          </div>

          <div className="shrink-0 bg-card border-t border-border px-6 py-3.5 flex items-center justify-end gap-3">
            <button
              type="button"
              disabled={isSubmitting}
              onClick={handleClose}
              className="rounded-full border border-border bg-surface px-4 py-2 text-sm font-medium text-ink hover:bg-canvas disabled:opacity-40 cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={isSubmitting}
              className="rounded-full bg-prestiva-cta px-5 py-2 text-sm font-medium text-white disabled:opacity-60 transition cursor-pointer"
            >
              {isSubmitting ? 'Adding...' : 'Add Seats'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
