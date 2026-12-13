import { Calendar, MapPin, Ticket } from 'lucide-react';
import type { PublicBookingWithEvent } from '../types/booking.types';
import {
  canCancelBooking,
  formatCurrency,
  formatEventDateTime,
  resolveEventImageUrl,
} from '../utils/event-helpers';

interface BookingCardProps {
  booking: PublicBookingWithEvent;
  isCancelling: boolean;
  isCancelDisabled?: boolean;
  onCancel: (bookingId: string) => void;
}

/**
 * Displays a user booking summary card with event artwork, status badge, and conditional Cancel action.
 */
export function BookingCard({
  booking,
  isCancelling,
  isCancelDisabled = false,
  onCancel,
}: BookingCardProps) {
  const showCancel = canCancelBooking(booking);
  const isConfirmed = booking.status === 'confirmed';
  const imageSrc = resolveEventImageUrl(
    booking.event.imageUrl,
    booking.event.category,
  );

  return (
    <article className="rounded-3xl border border-border bg-prestiva-card overflow-hidden flex flex-col justify-between shadow-xs">
      <div className="relative h-36 w-full shrink-0 bg-surface">
        <div className="relative h-full w-full overflow-hidden">
          <img
            src={imageSrc}
            alt={booking.event.name}
            className={`h-full w-full object-cover ${
              !isConfirmed ? 'opacity-75 grayscale-[25%]' : ''
            }`}
          />
          <span
            className={`absolute left-3.5 top-3.5 rounded-full px-3 py-1 text-xs font-medium capitalize shadow-xs ${
              isConfirmed
                ? 'bg-pastel-sage text-lime-950'
                : 'bg-card text-muted border border-border'
            }`}
          >
            {booking.status}
          </span>
        </div>
        <div className="pointer-events-none absolute bottom-0 right-3 sm:right-4 z-20 translate-y-1/3">
          <img
            src={
              isConfirmed
                ? '/images/confirmed-stamp.png'
                : '/images/cancelled-stamp.png'
            }
            alt={
              isConfirmed
                ? 'Confirmed booking stamp'
                : 'Cancelled booking stamp'
            }
            className="h-32 w-32 sm:h-36 sm:w-36 -rotate-12 object-contain drop-shadow-md select-none"
          />
        </div>
      </div>

      <div className="p-5 flex-1 flex flex-col justify-between gap-4">
        <div className="space-y-2.5">
          <h2 className="text-lg font-bold text-ink leading-snug line-clamp-2 pr-28 sm:pr-32">
            {booking.event.name}
          </h2>

          <div className="space-y-1.5">
            <p className="flex items-center gap-2 text-sm font-semibold text-ink">
              <Calendar
                className="h-4 w-4 shrink-0 text-accent"
                aria-hidden="true"
              />
              <span className="truncate">
                {formatEventDateTime(booking.event.dateTime)}
              </span>
            </p>
            <p className="flex items-center gap-2 text-sm font-medium text-ink/85">
              <MapPin
                className="h-4 w-4 shrink-0 text-muted"
                aria-hidden="true"
              />
              <span className="truncate">{booking.event.venue}</span>
            </p>
            <p className="flex items-center gap-2 text-sm font-medium text-ink/85">
              <Ticket
                className="h-4 w-4 shrink-0 text-muted"
                aria-hidden="true"
              />
              <span>{booking.tickets} ticket(s)</span>
            </p>
          </div>
        </div>

        <div className="mt-auto border-t border-border pt-3.5 flex items-center justify-between gap-3">
          <div>
            <p className="text-lg font-bold text-ink">
              {formatCurrency(booking.totalPrice)}
            </p>
            <p className="text-xs font-medium text-muted">
              Booked {formatEventDateTime(booking.bookedAt)}
            </p>
          </div>

          {showCancel && (
            <button
              type="button"
              disabled={isCancelling || isCancelDisabled}
              onClick={() => onCancel(booking.id)}
              className="rounded-full border border-border bg-surface px-4 py-1.5 text-xs font-medium text-ink hover:bg-canvas disabled:opacity-50 transition cursor-pointer shrink-0"
            >
              {isCancelling ? 'Cancelling...' : 'Cancel'}
            </button>
          )}
        </div>
      </div>
    </article>
  );
}
