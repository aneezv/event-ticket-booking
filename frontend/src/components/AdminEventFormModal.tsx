import { zodResolver } from '@hookform/resolvers/zod';
import { X } from 'lucide-react';
import { useEffect, useRef } from 'react';
import { useForm } from 'react-hook-form';
import {
  adminEventFormSchema,
  type AdminEventFormValues,
} from '../schemas/admin-event.schema';
import type { CreateEventInput, PublicEvent } from '../types/event.types';
import {
  dateTimeLocalToIso,
  toDateTimeLocalInputValue,
} from '../utils/event-helpers';
import { ErrorAlert } from './ErrorAlert';
import { FormInput } from './FormInput';

interface AdminEventFormModalProps {
  event: PublicEvent | null;
  isOpen: boolean;
  isSubmitting: boolean;
  errorMessage?: string | null;
  onClose: () => void;
  onSubmit: (payload: CreateEventInput) => void;
}

const EMPTY_DEFAULTS: AdminEventFormValues = {
  eventCode: '',
  name: '',
  venue: '',
  category: '',
  dateTime: '',
  ticketPrice: 0,
  seatsAvailable: 0,
};

/**
 * Accessible modal dialog for creating a new event or editing an existing event's metadata, price, and seats.
 */
export function AdminEventFormModal({
  event,
  isOpen,
  isSubmitting,
  errorMessage,
  onClose,
  onSubmit,
}: AdminEventFormModalProps) {
  const isEditMode = event !== null;
  const eventCodeInputRef = useRef<HTMLInputElement | null>(null);

  const {
    register,
    reset,
    handleSubmit,
    formState: { errors },
  } = useForm<AdminEventFormValues>({
    resolver: zodResolver(adminEventFormSchema),
    defaultValues: EMPTY_DEFAULTS,
  });

  useEffect(() => {
    if (!isOpen) {
      return;
    }

    if (event) {
      reset({
        eventCode: event.eventCode,
        name: event.name,
        venue: event.venue,
        category: event.category,
        dateTime: toDateTimeLocalInputValue(event.dateTime),
        ticketPrice: Number(event.ticketPrice),
        seatsAvailable: event.seatsAvailable,
      });
    } else {
      reset(EMPTY_DEFAULTS);
    }

    eventCodeInputRef.current?.focus();
  }, [isOpen, event, reset]);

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

  if (!isOpen) {
    return null;
  }

  const { ref: registerEventCodeRef, ...eventCodeFieldProps } =
    register('eventCode');

  const handleClose = () => {
    if (!isSubmitting) {
      onClose();
    }
  };

  const submitForm = (values: AdminEventFormValues) => {
    if (isSubmitting) {
      return;
    }

    onSubmit({
      ...values,
      dateTime: dateTimeLocalToIso(values.dateTime),
    });
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-ink/40 p-4">
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="admin-event-modal-title"
        className="w-full max-w-lg max-h-[90vh] overflow-y-auto rounded-3xl border border-border bg-card p-6 shadow-lg space-y-5"
      >
        <div className="flex items-start justify-between gap-4">
          <div>
            <h2
              id="admin-event-modal-title"
              className="text-xl font-semibold text-ink"
            >
              {isEditMode ? 'Edit Event' : 'Create Event'}
            </h2>
            <p className="text-xs text-muted mt-0.5">
              {isEditMode
                ? 'Update event metadata, pricing, or available seats.'
                : 'Publish a new event to the catalog.'}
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
          className="space-y-4"
        >
          <ErrorAlert message={errorMessage} />

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <FormInput
              id="admin-event-code"
              label="Event Code"
              type="text"
              placeholder="EVT-2027-001"
              disabled={isSubmitting}
              error={errors.eventCode?.message}
              {...eventCodeFieldProps}
              ref={(element) => {
                registerEventCodeRef(element);
                eventCodeInputRef.current = element;
              }}
            />
            <FormInput
              id="admin-event-category"
              label="Category"
              type="text"
              placeholder="concert"
              disabled={isSubmitting}
              error={errors.category?.message}
              {...register('category')}
            />
          </div>

          <FormInput
            id="admin-event-name"
            label="Event Name"
            type="text"
            placeholder="Golden Hour Festival"
            disabled={isSubmitting}
            error={errors.name?.message}
            {...register('name')}
          />

          <FormInput
            id="admin-event-venue"
            label="Venue"
            type="text"
            placeholder="Rooftop, New York"
            disabled={isSubmitting}
            error={errors.venue?.message}
            {...register('venue')}
          />

          <FormInput
            id="admin-event-datetime"
            label="Date & Time"
            type="datetime-local"
            disabled={isSubmitting}
            error={errors.dateTime?.message}
            {...register('dateTime')}
          />

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <FormInput
              id="admin-event-price"
              label="Ticket Price ($)"
              type="number"
              min="0"
              step="0.01"
              disabled={isSubmitting}
              error={errors.ticketPrice?.message}
              {...register('ticketPrice', { valueAsNumber: true })}
            />
            <FormInput
              id="admin-event-seats"
              label="Seats Available"
              type="number"
              min="0"
              step="1"
              disabled={isSubmitting}
              error={errors.seatsAvailable?.message}
              {...register('seatsAvailable', { valueAsNumber: true })}
            />
          </div>

          <div className="flex items-center justify-end gap-3 pt-2">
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
              className="rounded-full bg-charcoal px-5 py-2 text-sm font-medium text-white hover:bg-charcoal-hover disabled:opacity-60 transition cursor-pointer"
            >
              {isSubmitting
                ? 'Saving...'
                : isEditMode
                  ? 'Save Changes'
                  : 'Create Event'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
