import { ArrowRight, Calendar, MapPin, Users } from 'lucide-react';
import { Link } from 'react-router-dom';
import type { PublicEvent } from '../types/event.types';
import {
  formatCurrency,
  formatEventDateTime,
  isEventBookable,
  isEventPast,
  resolveEventImageUrl,
} from '../utils/event-helpers';

interface EventCardProps {
  event: PublicEvent;
}

/**
 * Displays a photo-first event summary card that opens the dedicated event detail route when clicked.
 */
export function EventCard({ event }: EventCardProps) {
  const past = isEventPast(event.dateTime);
  const bookable = isEventBookable(event);
  const isSoldOut = !past && event.seatsAvailable <= 0;
  const imageSrc = resolveEventImageUrl(event.imageUrl, event.category);

  return (
    <article className="relative rounded-2xl sm:rounded-3xl border border-border bg-prestiva-card overflow-hidden shadow-xs transition-shadow duration-300 hover:shadow-md">
      <Link
        to={`/events/${event.id}`}
        aria-label={`View details for ${event.name}`}
        className="group relative flex h-full flex-col justify-between focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-accent"
      >
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 z-0 opacity-0 group-hover:opacity-100 transition-opacity duration-500 bg-prestiva-card-hover"
        />
        <div className="relative z-10 h-28 sm:h-48 w-full bg-surface">
          <div className="relative h-full w-full overflow-hidden">
            <img
              src={imageSrc}
              alt={event.name}
              className={`h-full w-full object-cover ${
                past
                  ? 'opacity-65 grayscale-[35%]'
                  : isSoldOut
                    ? 'opacity-75 grayscale-[25%]'
                    : ''
              }`}
            />
            <div
              aria-hidden="true"
              className="pointer-events-none absolute inset-0 bg-gradient-to-t from-ink/20 via-transparent to-transparent"
            />
            {isSoldOut && (
              <div
                aria-hidden="true"
                className="pointer-events-none absolute inset-0 bg-ink/15"
              />
            )}
            {past && (
              <div className="pointer-events-none absolute inset-0 flex items-center justify-center bg-ink/35 backdrop-blur-[1px] p-2 sm:p-4">
                <span className="rounded-xl border border-white/25 bg-charcoal/85 px-3 py-1 sm:px-5 sm:py-2 text-center text-sm sm:text-xl font-bold tracking-wide text-white shadow-md">
                  Event Started
                </span>
              </div>
            )}
            <span className="absolute left-2 top-2 sm:left-3.5 sm:top-3.5 z-10 rounded-full border border-border bg-card px-2 py-0.5 sm:px-3 sm:py-1 text-[10px] sm:text-xs font-medium text-ink capitalize shadow-xs">
              {event.category}
            </span>
          </div>
          {isSoldOut && (
            <div className="pointer-events-none absolute bottom-0 right-3 sm:right-4 z-20 translate-y-1/3">
              <img
                src="/images/sold-out-stamp.webp"
                alt="Sold out stamp"
                className="h-20 w-20 sm:h-36 sm:w-36 -rotate-12 object-contain drop-shadow-md select-none"
              />
            </div>
          )}
        </div>

        <div className="relative z-10 p-3 sm:p-5 flex-1 flex flex-col justify-between gap-2.5 sm:gap-4">
          <div className="space-y-1.5 sm:space-y-2.5">
            <h3
              className={`text-sm sm:text-lg font-bold text-ink leading-snug line-clamp-2 group-hover:text-accent transition ${
                isSoldOut ? 'pr-16 sm:pr-32' : ''
              }`}
            >
              {event.name}
            </h3>
            <div className="space-y-1 sm:space-y-1.5">
              <p className="flex items-center gap-1.5 sm:gap-2 text-xs sm:text-sm font-semibold text-ink">
                <Calendar
                  className="h-3.5 w-3.5 sm:h-4 sm:w-4 shrink-0 text-accent"
                  aria-hidden="true"
                />
                <span className="truncate">
                  {formatEventDateTime(event.dateTime)}
                </span>
              </p>
              <p className="flex items-center gap-1.5 sm:gap-2 text-xs sm:text-sm font-medium text-ink/85">
                <MapPin
                  className="h-3.5 w-3.5 sm:h-4 sm:w-4 shrink-0 text-muted"
                  aria-hidden="true"
                />
                <span className="truncate">{event.venue}</span>
              </p>
              {bookable && (
                <p className="flex items-center gap-1.5 sm:gap-2 text-xs sm:text-sm font-medium text-ink/85">
                  <Users
                    className="h-3.5 w-3.5 sm:h-4 sm:w-4 shrink-0 text-muted"
                    aria-hidden="true"
                  />
                  <span>
                    {event.seatsAvailable}{' '}
                    {event.seatsAvailable === 1 ? 'seat' : 'seats'} left
                  </span>
                </p>
              )}
            </div>
          </div>

          <div className="flex items-center justify-between gap-2 sm:gap-3 border-t border-border pt-2.5 sm:pt-3.5">
            <p className="text-sm sm:text-lg font-bold text-ink">
              {formatCurrency(event.ticketPrice)}
            </p>

            <span
              aria-hidden="true"
              className="inline-flex h-7 w-7 sm:h-9 sm:w-9 shrink-0 items-center justify-center rounded-full bg-prestiva-cta text-white transition group-hover:scale-105"
            >
              <ArrowRight
                className="h-3.5 w-3.5 sm:h-4 sm:w-4"
                aria-hidden="true"
              />
            </span>
          </div>
        </div>
      </Link>
    </article>
  );
}
