import { Calendar, Eye, MapPin, Ticket } from 'lucide-react';
import type { PublicBookingWithEvent } from '../types/booking.types';
import {
  formatCurrency,
  formatEventDateTime,
  resolveEventImageUrl,
} from '../utils/event-helpers';

interface BookingCardProps {
  booking: PublicBookingWithEvent;
  onView: (booking: PublicBookingWithEvent) => void;
}

/**
 * Displays a user booking summary card with event artwork, status stamp, and View details action.
 */
export function BookingCard({ booking, onView }: BookingCardProps) {
  const isConfirmed = booking.status === 'confirmed';
  const imageSrc = resolveEventImageUrl(
    booking.event.imageUrl,
    booking.event.category,
  );

  return (
    <article className="rounded-2xl sm:rounded-3xl border border-border bg-prestiva-card overflow-hidden flex flex-col justify-between shadow-xs">
      <div className="relative h-28 sm:h-36 w-full shrink-0 bg-surface">
        <div className="relative h-full w-full overflow-hidden">
          <img
            src={imageSrc}
            alt={booking.event.name}
            className={`h-full w-full object-cover ${
              !isConfirmed ? 'opacity-75 grayscale-[25%]' : ''
            }`}
          />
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
            className="h-20 w-20 sm:h-36 sm:w-36 -rotate-12 object-contain drop-shadow-md select-none"
          />
        </div>
      </div>

      <div className="p-3 sm:p-5 flex-1 flex flex-col justify-between gap-2.5 sm:gap-4">
        <div className="space-y-1.5 sm:space-y-2.5">
          <h2 className="text-sm sm:text-lg font-bold text-ink leading-snug line-clamp-2 pr-16 sm:pr-32">
            {booking.event.name}
          </h2>

          <div className="space-y-1 sm:space-y-1.5">
            <p className="flex items-center gap-1.5 sm:gap-2 text-xs sm:text-sm font-semibold text-ink">
              <Calendar
                className="h-3.5 w-3.5 sm:h-4 sm:w-4 shrink-0 text-accent"
                aria-hidden="true"
              />
              <span className="truncate">
                {formatEventDateTime(booking.event.dateTime)}
              </span>
            </p>
            <p className="flex items-center gap-1.5 sm:gap-2 text-xs sm:text-sm font-medium text-ink/85">
              <MapPin
                className="h-3.5 w-3.5 sm:h-4 sm:w-4 shrink-0 text-muted"
                aria-hidden="true"
              />
              <span className="truncate">{booking.event.venue}</span>
            </p>
            <p className="flex items-center gap-1.5 sm:gap-2 text-xs sm:text-sm font-medium text-ink/85">
              <Ticket
                className="h-3.5 w-3.5 sm:h-4 sm:w-4 shrink-0 text-muted"
                aria-hidden="true"
              />
              <span>{booking.tickets} ticket(s)</span>
            </p>
          </div>
        </div>

        <div className="mt-auto border-t border-border pt-2.5 sm:pt-3.5 flex flex-wrap items-center justify-between gap-2 sm:gap-3">
          <div className="hidden min-w-0 sm:block">
            <p className="text-sm sm:text-lg font-bold text-ink">
              {formatCurrency(booking.totalPrice)}
            </p>
            <p className="text-[10px] sm:text-xs font-medium text-muted truncate">
              Booked {formatEventDateTime(booking.bookedAt)}
            </p>
          </div>

          <button
            type="button"
            aria-label={`View booking for ${booking.event.name}`}
            onClick={() => onView(booking)}
            className="inline-flex w-full items-center justify-center gap-1 sm:gap-1.5 rounded-full bg-prestiva-cta px-2.5 py-1.5 sm:w-auto sm:shrink-0 sm:px-4 sm:py-1.5 text-[11px] sm:text-xs font-semibold text-white transition hover:opacity-95 cursor-pointer"
          >
            <Eye className="h-3 w-3 sm:h-3.5 sm:w-3.5" aria-hidden="true" />
            View
          </button>
        </div>
      </div>
    </article>
  );
}
