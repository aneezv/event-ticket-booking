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

  const badgeText = past
    ? 'Event Started'
    : !bookable
      ? 'Sold Out'
      : formatCurrency(event.ticketPrice);

  const badgeStyle = past
    ? 'bg-charcoal/90 text-white'
    : !bookable
      ? 'bg-rose-600 text-white'
      : 'bg-card text-ink';

  return (
    <article className="relative rounded-3xl border border-border bg-prestiva-card overflow-hidden shadow-xs transition-shadow duration-300 hover:shadow-md">
      <Link
        to={`/events/${event.id}`}
        aria-label={`View details for ${event.name}`}
        className="group relative flex h-full flex-col justify-between focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-accent"
      >
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 z-0 opacity-0 group-hover:opacity-100 transition-opacity duration-500 bg-prestiva-card-hover"
        />
        <div className="relative z-10 h-48 w-full bg-surface">
          <div className="relative h-full w-full overflow-hidden">
            <img
              src={imageSrc}
              alt={event.name}
              className={`h-full w-full object-cover ${
                isSoldOut ? 'opacity-75 grayscale-[25%]' : ''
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
            <span className="absolute left-3.5 top-3.5 rounded-full border border-border bg-card px-3 py-1 text-xs font-medium text-ink capitalize shadow-xs">
              {event.category}
            </span>
            <span
              className={`absolute right-3.5 top-3.5 rounded-full px-3 py-1 text-xs font-semibold shadow-xs ${badgeStyle}`}
            >
              {badgeText}
            </span>
          </div>
          {isSoldOut && (
            <div className="pointer-events-none absolute bottom-0 right-3 sm:right-4 z-20 translate-y-1/3">
              <img
                src="/images/sold-out-stamp.webp"
                alt="Sold out stamp"
                className="h-24 w-24 sm:h-28 sm:w-28 -rotate-12 object-contain drop-shadow-md select-none"
              />
            </div>
          )}
        </div>

        <div className="relative z-10 p-5 flex-1 flex flex-col justify-between gap-4">
          <div className="space-y-2.5">
            <h3
              className={`text-lg font-bold text-ink leading-snug line-clamp-2 group-hover:text-accent transition ${
                isSoldOut ? 'pr-24 sm:pr-28' : ''
              }`}
            >
              {event.name}
            </h3>
            <div className="space-y-1.5">
              <div className="inline-flex max-w-full items-center gap-2 rounded-xl border border-border bg-surface px-2.5 py-1.5 text-sm font-semibold text-ink">
                <Calendar
                  className="h-4 w-4 shrink-0 text-accent"
                  aria-hidden="true"
                />
                <span className="truncate">
                  {formatEventDateTime(event.dateTime)}
                </span>
              </div>
              <p className="flex items-center gap-2 text-sm font-medium text-ink/85">
                <MapPin
                  className="h-4 w-4 shrink-0 text-muted"
                  aria-hidden="true"
                />
                <span className="truncate">{event.venue}</span>
              </p>
            </div>
          </div>

          <div className="flex items-center justify-between gap-3 border-t border-border pt-3.5">
            {bookable ? (
              <p className="text-sm font-semibold text-ink inline-flex items-center gap-1.5">
                <Users
                  className="h-4 w-4 shrink-0 text-accent"
                  aria-hidden="true"
                />
                <span>
                  {event.seatsAvailable}{' '}
                  {event.seatsAvailable === 1 ? 'seat' : 'seats'} left
                </span>
              </p>
            ) : (
              <p className="text-sm font-semibold text-ink">
                {formatCurrency(event.ticketPrice)}
              </p>
            )}

            <span
              aria-hidden="true"
              className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-prestiva-cta text-white transition group-hover:scale-105"
            >
              <ArrowRight className="h-4 w-4" aria-hidden="true" />
            </span>
          </div>
        </div>
      </Link>
    </article>
  );
}
