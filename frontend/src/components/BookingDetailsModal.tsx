import { Calendar, MapPin, Ticket, X } from 'lucide-react';
import { useEffect } from 'react';
import type { PublicBookingWithEvent } from '../types/booking.types';
import {
  canCancelBooking,
  formatCurrency,
  formatEventDateTime,
  resolveEventImageUrl,
} from '../utils/event-helpers';
import { ErrorAlert } from './ErrorAlert';
import { TicketQrCode } from './TicketQrCode';

interface BookingDetailsModalProps {
  booking: PublicBookingWithEvent | null;
  isOpen: boolean;
  isCancelling: boolean;
  errorMessage?: string;
  onClose: () => void;
  onCancel: (bookingId: string) => void;
}

/**
 * Modal displaying full event details, ticket count, digital QR pass, and conditional Cancel action.
 */
export function BookingDetailsModal({
  booking,
  isOpen,
  isCancelling,
  errorMessage,
  onClose,
  onCancel,
}: BookingDetailsModalProps) {
  useEffect(() => {
    if (!isOpen) {
      return;
    }

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape' && !isCancelling) {
        onClose();
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => {
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, [isOpen, isCancelling, onClose]);

  if (!isOpen || !booking) {
    return null;
  }

  const isConfirmed = booking.status === 'confirmed';
  const showCancel = canCancelBooking(booking);
  const imageSrc = resolveEventImageUrl(
    booking.event.imageUrl,
    booking.event.category,
  );
  const qrPayload = `EVENTPASS|${booking.id}|${booking.event.eventCode}|TICKETS:${booking.tickets}`;
  const ticketLabel = `${booking.tickets} ${booking.tickets === 1 ? 'Ticket' : 'Tickets'}`;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-ink/40 p-4"
      onClick={(event) => {
        if (event.target === event.currentTarget && !isCancelling) {
          onClose();
        }
      }}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="booking-details-modal-title"
        className="w-full max-w-xl max-h-[90vh] flex flex-col overflow-hidden rounded-3xl border border-border bg-prestiva-card shadow-lg"
      >
        <div className="shrink-0 bg-card border-b border-border px-6 py-4 flex items-center justify-between gap-4">
          <div>
            <h2
              id="booking-details-modal-title"
              className="text-xl font-semibold text-ink"
            >
              Booking Pass
            </h2>
            <p className="text-xs text-muted mt-0.5">
              {booking.event.eventCode} · {booking.event.category}
            </p>
          </div>
          <button
            type="button"
            disabled={isCancelling}
            aria-label="Close booking details"
            onClick={onClose}
            className="rounded-full p-2 text-muted hover:bg-canvas hover:text-ink disabled:opacity-50 transition cursor-pointer"
          >
            <X className="h-5 w-5" aria-hidden="true" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto px-6 py-5 space-y-5">
          <div className="relative h-52 sm:h-56 w-full rounded-2xl bg-surface">
            <div className="relative h-full w-full overflow-hidden rounded-2xl border border-border">
              <img
                src={imageSrc}
                alt={booking.event.name}
                className={`h-full w-full object-cover ${
                  !isConfirmed ? 'opacity-75 grayscale-[25%]' : ''
                }`}
              />
              <div className="absolute inset-0 z-10 flex flex-col items-center justify-center bg-ink/30 backdrop-blur-[1px] p-4 text-center">
                <TicketQrCode
                  value={qrPayload}
                  label={`Ticket QR code for ${booking.event.name}`}
                />
              </div>
            </div>
            <div className="pointer-events-none absolute bottom-0 right-3 z-20 translate-y-1/3">
              <img
                src={
                  isConfirmed
                    ? '/images/confirmed-stamp.png'
                    : '/images/cancelled-stamp.png'
                }
                alt={
                  isConfirmed ? 'Confirmed pass stamp' : 'Cancelled pass stamp'
                }
                className="h-28 w-28 sm:h-32 sm:w-32 -rotate-12 object-contain drop-shadow-md select-none"
              />
            </div>
          </div>

          <div className="space-y-2.5">
            <h3 className="text-xl font-bold text-ink leading-snug pr-28 sm:pr-32">
              {booking.event.name}
            </h3>

            <div className="space-y-1.5">
              <p className="flex items-center gap-2 text-sm font-semibold text-ink">
                <Calendar
                  className="h-4 w-4 shrink-0 text-accent"
                  aria-hidden="true"
                />
                <span>{formatEventDateTime(booking.event.dateTime)}</span>
              </p>
              <p className="flex items-center gap-2 text-sm font-medium text-ink/85">
                <MapPin
                  className="h-4 w-4 shrink-0 text-muted"
                  aria-hidden="true"
                />
                <span>{booking.event.venue}</span>
              </p>
              <p className="flex items-center gap-2 text-sm font-semibold text-ink">
                <Ticket
                  className="h-4 w-4 shrink-0 text-accent"
                  aria-hidden="true"
                />
                <span>{ticketLabel}</span>
              </p>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3 rounded-2xl border border-border bg-surface p-4 text-sm">
            <div>
              <p className="text-xs font-medium text-muted">Tickets</p>
              <p className="mt-0.5 font-semibold text-ink">{ticketLabel}</p>
            </div>
            <div>
              <p className="text-xs font-medium text-muted">Total Paid</p>
              <p className="mt-0.5 font-bold text-ink">
                {formatCurrency(booking.totalPrice)}
              </p>
            </div>
            <div>
              <p className="text-xs font-medium text-muted">Unit Price</p>
              <p className="mt-0.5 font-medium text-ink">
                {formatCurrency(booking.event.ticketPrice)}
              </p>
            </div>
            <div>
              <p className="text-xs font-medium text-muted">Booked On</p>
              <p className="mt-0.5 font-medium text-ink">
                {formatEventDateTime(booking.bookedAt)}
              </p>
            </div>
            <div className="col-span-2 border-t border-border pt-2.5 flex items-center justify-between gap-2">
              <p className="text-xs text-muted">
                {isConfirmed
                  ? 'Present the QR code above at venue check-in.'
                  : 'This reservation was cancelled and is no longer valid.'}
              </p>
              <p className="text-[11px] font-mono text-muted shrink-0">
                ID: {booking.id.slice(0, 12)}
              </p>
            </div>
          </div>

          <ErrorAlert message={errorMessage} />
        </div>

        <div className="shrink-0 bg-card border-t border-border px-6 py-4 flex items-center justify-between gap-3">
          {showCancel ? (
            <button
              type="button"
              disabled={isCancelling}
              onClick={() => onCancel(booking.id)}
              className="rounded-full border border-rose-200 bg-rose-50 px-5 py-2 text-sm font-semibold text-rose-800 hover:bg-rose-100 disabled:opacity-50 transition cursor-pointer"
            >
              {isCancelling ? 'Cancelling...' : 'Cancel Ticket'}
            </button>
          ) : (
            <span />
          )}
          <button
            type="button"
            disabled={isCancelling}
            onClick={onClose}
            className="rounded-full border border-border bg-surface px-4 py-2 text-sm font-medium text-ink hover:bg-canvas disabled:opacity-50 transition cursor-pointer"
          >
            Close
          </button>
        </div>
      </div>
    </div>
  );
}
