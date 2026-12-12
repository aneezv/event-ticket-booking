import { zodResolver } from '@hookform/resolvers/zod';
import { Minus, Plus, X } from 'lucide-react';
import { useEffect, useRef } from 'react';
import { useForm, useWatch } from 'react-hook-form';
import {
  type BookTicketsFormValues,
  createBookTicketsSchema,
} from '../schemas/booking.schema';
import type { PublicEvent } from '../types/event.types';
import { formatCurrency, formatEventDateTime } from '../utils/event-helpers';
import { ErrorAlert } from './ErrorAlert';

interface BookTicketModalProps {
  event: PublicEvent | null;
  isOpen: boolean;
  isSubmitting: boolean;
  errorMessage?: string | null;
  onClose: () => void;
  onConfirm: (tickets: number) => void;
}

/**
 * Accessible modal dialog for selecting ticket quantity, validating availability, and confirming a booking.
 */
export function BookTicketModal({
  event,
  isOpen,
  isSubmitting,
  errorMessage,
  onClose,
  onConfirm,
}: BookTicketModalProps) {
  const maxSeats = event?.seatsAvailable ?? 1;
  const schema = createBookTicketsSchema(maxSeats);

  const ticketInputRef = useRef<HTMLInputElement | null>(null);

  const {
    register,
    control,
    setValue,
    reset,
    handleSubmit,
    formState: { errors },
  } = useForm<BookTicketsFormValues>({
    resolver: zodResolver(schema),
    defaultValues: { tickets: 1 },
  });

  useEffect(() => {
    if (isOpen) {
      reset({ tickets: 1 });
      ticketInputRef.current?.focus();
    }
  }, [isOpen, event?.id, reset]);

  useEffect(() => {
    if (!isOpen) {
      return;
    }

    const handleKeyDown = (keyboardEvent: KeyboardEvent) => {
      if (keyboardEvent.key === 'Escape' && !isSubmitting) {
        onClose();
      }
    };

    document.addEventListener('keydown', handleKeyDown);
    return () => document.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, isSubmitting, onClose]);

  const currentTickets = useWatch({ control, name: 'tickets' });

  if (!isOpen || !event) {
    return null;
  }

  const { ref: registerTicketRef, ...ticketFieldProps } = register('tickets', {
    valueAsNumber: true,
  });

  const safeTicketCount =
    typeof currentTickets === 'number' &&
    Number.isFinite(currentTickets) &&
    currentTickets >= 1
      ? currentTickets
      : 1;
  const totalAmount =
    (Math.round(Number(event.ticketPrice) * 100) * safeTicketCount) / 100;

  const adjustTickets = (delta: number) => {
    const next = Math.min(maxSeats, Math.max(1, safeTicketCount + delta));
    setValue('tickets', next, { shouldValidate: true });
  };

  const onSubmit = (values: BookTicketsFormValues) => {
    if (isSubmitting) {
      return;
    }
    onConfirm(values.tickets);
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-ink/40 p-4">
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="book-modal-title"
        className="w-full max-w-md rounded-3xl border border-border bg-card p-6 shadow-lg space-y-5"
      >
        <div className="flex items-start justify-between gap-4">
          <div>
            <p className="text-xs font-medium uppercase tracking-wider text-muted">
              {event.eventCode}
            </p>
            <h2
              id="book-modal-title"
              className="text-xl font-semibold text-ink"
            >
              {event.name}
            </h2>
            <p className="text-xs text-muted mt-0.5">
              {formatEventDateTime(event.dateTime)} · {event.venue}
            </p>
          </div>
          <button
            type="button"
            onClick={() => {
              if (!isSubmitting) {
                onClose();
              }
            }}
            disabled={isSubmitting}
            aria-label="Close modal"
            className="rounded-full border border-border p-1.5 text-muted hover:text-ink disabled:opacity-40 cursor-pointer"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>

        <form
          onSubmit={handleSubmit(onSubmit)}
          noValidate
          className="space-y-4"
        >
          <ErrorAlert message={errorMessage} />

          <div className="rounded-2xl border border-border bg-surface p-4 space-y-3">
            <div className="flex items-center justify-between">
              <label
                htmlFor="booking-ticket-count"
                className="text-sm font-medium text-ink"
              >
                Ticket Count
              </label>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => adjustTickets(-1)}
                  disabled={safeTicketCount <= 1 || isSubmitting}
                  aria-label="Decrease tickets"
                  className="inline-flex h-8 w-8 items-center justify-center rounded-full border border-border bg-card text-ink disabled:opacity-40 cursor-pointer"
                >
                  <Minus className="h-3.5 w-3.5" aria-hidden="true" />
                </button>
                <input
                  id="booking-ticket-count"
                  type="number"
                  min={1}
                  max={event.seatsAvailable}
                  disabled={isSubmitting}
                  aria-invalid={errors.tickets ? 'true' : 'false'}
                  aria-describedby={
                    errors.tickets ? 'booking-ticket-error' : undefined
                  }
                  className="w-16 rounded-xl border border-border bg-card px-2 py-1 text-center text-sm font-semibold text-ink disabled:opacity-60"
                  {...ticketFieldProps}
                  ref={(element) => {
                    registerTicketRef(element);
                    ticketInputRef.current = element;
                  }}
                />
                <button
                  type="button"
                  onClick={() => adjustTickets(1)}
                  disabled={
                    safeTicketCount >= event.seatsAvailable || isSubmitting
                  }
                  aria-label="Increase tickets"
                  className="inline-flex h-8 w-8 items-center justify-center rounded-full border border-border bg-card text-ink disabled:opacity-40 cursor-pointer"
                >
                  <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                </button>
              </div>
            </div>

            {errors.tickets && (
              <p id="booking-ticket-error" className="text-xs text-rose-600">
                {errors.tickets.message}
              </p>
            )}

            <div className="border-t border-border pt-3 flex items-center justify-between text-sm">
              <span className="text-muted">
                {formatCurrency(event.ticketPrice)} × {safeTicketCount}
              </span>
              <span className="font-semibold text-ink">
                Total: {formatCurrency(totalAmount)}
              </span>
            </div>
          </div>

          <button
            type="submit"
            disabled={isSubmitting}
            className="w-full rounded-full bg-charcoal px-5 py-2.5 text-sm font-medium text-white hover:bg-charcoal-hover disabled:opacity-60 transition cursor-pointer"
          >
            {isSubmitting
              ? 'Booking...'
              : `Book Now - ${formatCurrency(totalAmount)}`}
          </button>
        </form>
      </div>
    </div>
  );
}
