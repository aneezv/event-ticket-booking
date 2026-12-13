import { Calendar, MapPin, Ticket } from 'lucide-react';
import type { PublicBookingWithEvent } from '../types/booking.types';
import {
  canCancelBooking,
  formatCurrency,
  formatEventDateTime,
} from '../utils/event-helpers';

interface BookingCardProps {
  booking: PublicBookingWithEvent;
  isCancelling: boolean;
  isCancelDisabled?: boolean;
  onCancel: (bookingId: string) => void;
}

/**
 * Displays a user booking summary card with status badge and conditional Cancel action.
 */
export function BookingCard({
  booking,
  isCancelling,
  isCancelDisabled = false,
  onCancel,
}: BookingCardProps) {
  const showCancel = canCancelBooking(booking);
  const isConfirmed = booking.status === 'confirmed';

  return (
    <article className="rounded-3xl border border-border bg-prestiva-card p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4 shadow-xs">
      <div className="space-y-2">
        <div className="flex flex-wrap items-center gap-2">
          <span
            className={`rounded-full px-2.5 py-0.5 text-xs font-medium capitalize ${
              isConfirmed
                ? 'bg-pastel-sage/35 text-lime-950'
                : 'bg-surface text-muted border border-border'
            }`}
          >
            {booking.status}
          </span>
          <span className="text-xs font-mono text-muted">
            {booking.event.eventCode}
          </span>
        </div>

        <h2 className="text-lg font-semibold text-ink">{booking.event.name}</h2>

        <div className="flex flex-wrap gap-x-4 gap-y-1 text-xs text-muted">
          <span className="inline-flex items-center gap-1">
            <Calendar className="h-3.5 w-3.5" aria-hidden="true" />
            {formatEventDateTime(booking.event.dateTime)}
          </span>
          <span className="inline-flex items-center gap-1">
            <MapPin className="h-3.5 w-3.5" aria-hidden="true" />
            {booking.event.venue}
          </span>
          <span className="inline-flex items-center gap-1">
            <Ticket className="h-3.5 w-3.5" aria-hidden="true" />
            {booking.tickets} ticket(s)
          </span>
        </div>
      </div>

      <div className="flex sm:flex-col items-center sm:items-end justify-between gap-3 shrink-0">
        <div className="sm:text-right">
          <p className="text-lg font-semibold text-ink">
            {formatCurrency(booking.totalPrice)}
          </p>
          <p className="text-xs text-muted">
            Booked {formatEventDateTime(booking.bookedAt)}
          </p>
        </div>

        {showCancel && (
          <button
            type="button"
            disabled={isCancelling || isCancelDisabled}
            onClick={() => onCancel(booking.id)}
            className="rounded-full border border-border bg-surface px-4 py-1.5 text-xs font-medium text-ink hover:bg-canvas disabled:opacity-50 transition cursor-pointer"
          >
            {isCancelling ? 'Cancelling...' : 'Cancel'}
          </button>
        )}
      </div>
    </article>
  );
}
