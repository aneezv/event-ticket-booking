import { ArrowRight, Users } from 'lucide-react';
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
    <article className="rounded-3xl border border-border bg-prestiva-card overflow-hidden shadow-xs transition hover:-translate-y-0.5 hover:shadow-md">
      <Link
        to={`/events/${event.id}`}
        aria-label={`View details for ${event.name}`}
        className="group flex h-full flex-col justify-between focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-accent"
      >
        <div className="relative h-48 w-full overflow-hidden bg-surface">
          <img
            src={imageSrc}
            alt={event.name}
            className="h-full w-full object-cover transition duration-300 group-hover:scale-[1.03]"
          />
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-0 bg-gradient-to-t from-ink/20 via-transparent to-transparent"
          />
          <span className="absolute left-3.5 top-3.5 rounded-full border border-border bg-card px-3 py-1 text-xs font-medium text-ink capitalize shadow-xs">
            {event.category}
          </span>
          <span
            className={`absolute right-3.5 top-3.5 rounded-full px-3 py-1 text-xs font-semibold shadow-xs ${badgeStyle}`}
          >
            {badgeText}
          </span>
        </div>

        <div className="p-5 flex-1 flex flex-col justify-between gap-4">
          <div>
            <h3 className="text-base font-semibold text-ink leading-snug group-hover:text-accent transition">
              {event.name}
            </h3>
            <p className="mt-1.5 text-xs text-muted truncate">
              {formatEventDateTime(event.dateTime)} • {event.venue}
            </p>
          </div>

          <div className="flex items-center justify-between gap-3 border-t border-border pt-3.5">
            {bookable ? (
              <p className="text-xs font-medium text-muted inline-flex items-center gap-1.5">
                <Users className="h-3.5 w-3.5" aria-hidden="true" />
                <span>
                  {event.seatsAvailable}{' '}
                  {event.seatsAvailable === 1 ? 'seat' : 'seats'} left
                </span>
              </p>
            ) : (
              <p className="text-xs font-medium text-muted">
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
