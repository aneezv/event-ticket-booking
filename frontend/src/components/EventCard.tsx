import { Calendar, MapPin, Tag, Users } from 'lucide-react';
import type { PublicEvent } from '../types/event.types';
import {
  formatCurrency,
  formatEventDateTime,
  isEventBookable,
  isEventPast,
} from '../utils/event-helpers';

interface EventCardProps {
  event: PublicEvent;
  onBook: (event: PublicEvent) => void;
}

/**
 * Displays an event summary card with availability status and a Book action button.
 */
export function EventCard({ event, onBook }: EventCardProps) {
  const past = isEventPast(event.dateTime);
  const soldOut = event.seatsAvailable <= 0;
  const bookable = isEventBookable(event);

  return (
    <article className="rounded-3xl border border-border bg-card p-5 flex flex-col justify-between gap-4 shadow-xs">
      <div className="space-y-3">
        <div className="flex items-center justify-between gap-2">
          <span className="inline-flex items-center gap-1 rounded-full border border-border bg-surface px-2.5 py-0.5 text-xs font-medium text-ink capitalize">
            <Tag className="h-3 w-3 text-accent" aria-hidden="true" />
            {event.category}
          </span>
          <span className="text-xs font-mono text-muted">
            {event.eventCode}
          </span>
        </div>

        <div>
          <h3 className="text-lg font-semibold text-ink leading-snug">
            {event.name}
          </h3>
          <div className="mt-2 space-y-1 text-xs text-muted">
            <p className="flex items-center gap-1.5">
              <Calendar className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
              <span>{formatEventDateTime(event.dateTime)}</span>
            </p>
            <p className="flex items-center gap-1.5">
              <MapPin className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
              <span>{event.venue}</span>
            </p>
          </div>
        </div>
      </div>

      <div className="border-t border-border pt-4 flex items-center justify-between gap-3">
        <div>
          <p className="text-lg font-semibold text-ink">
            {formatCurrency(event.ticketPrice)}
          </p>
          {past ? (
            <p className="text-xs font-medium text-rose-700">Event Started</p>
          ) : soldOut ? (
            <p className="text-xs font-medium text-rose-700">Sold Out</p>
          ) : (
            <p className="text-xs text-muted inline-flex items-center gap-1">
              <Users className="h-3 w-3" aria-hidden="true" />
              {event.seatsAvailable}{' '}
              {event.seatsAvailable === 1 ? 'seat' : 'seats'} left
            </p>
          )}
        </div>

        <button
          type="button"
          disabled={!bookable}
          onClick={() => onBook(event)}
          className="rounded-full bg-charcoal px-5 py-2 text-sm font-medium text-white hover:bg-charcoal-hover disabled:bg-border disabled:text-muted disabled:cursor-not-allowed transition cursor-pointer"
        >
          Book
        </button>
      </div>
    </article>
  );
}
