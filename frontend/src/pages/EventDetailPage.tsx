import { ArrowLeft, CheckCircle2, Minus, Plus } from 'lucide-react';
import { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { ErrorAlert } from '../components/ErrorAlert';
import {
  GeometricEmblem,
  type PastelEmblemVariant,
} from '../components/GeometricEmblem';
import { useBookTicketsMutation } from '../hooks/use-bookings';
import { useEventQuery } from '../hooks/use-events';
import type { PublicBooking } from '../types/booking.types';
import {
  calculateTotalCents,
  formatCurrency,
  isEventBookable,
  isEventPast,
  resolveEventImageUrl,
  splitEventDateTime,
} from '../utils/event-helpers';

interface BentoTile {
  label: string;
  value: string;
  emblemVariant: PastelEmblemVariant;
}

/**
 * Displays the Prestiva event detail hero, metadata bento grid, and instant ticket booking card.
 */
export function EventDetailPage() {
  const { id } = useParams<{ id: string }>();
  const eventId = id ?? '';

  const [prevEventId, setPrevEventId] = useState(eventId);
  const [tickets, setTickets] = useState(1);
  const [confirmedBooking, setConfirmedBooking] =
    useState<PublicBooking | null>(null);

  if (eventId !== prevEventId) {
    setPrevEventId(eventId);
    setTickets(1);
    setConfirmedBooking(null);
  }

  const eventQuery = useEventQuery(eventId);
  const bookMutation = useBookTicketsMutation();
  const resetBookMutation = bookMutation.reset;

  useEffect(() => {
    resetBookMutation();
  }, [eventId, resetBookMutation]);

  if (eventQuery.isLoading) {
    return (
      <div className="space-y-6">
        <div className="h-56 sm:h-72 lg:h-80 rounded-3xl border border-border bg-surface animate-pulse" />
        <div className="grid grid-cols-1 lg:grid-cols-[1fr_360px] gap-6 lg:gap-8">
          <div className="h-64 rounded-3xl border border-border bg-surface animate-pulse" />
          <div className="h-72 rounded-3xl border border-border bg-surface animate-pulse" />
        </div>
      </div>
    );
  }

  if (eventQuery.isError || !eventQuery.data) {
    return (
      <div className="space-y-5">
        <Link
          to="/events"
          aria-label="Back to events"
          className="inline-flex items-center gap-2 rounded-full border border-border bg-surface px-4 py-2 text-sm font-medium text-ink hover:bg-canvas transition"
        >
          <ArrowLeft className="h-4 w-4" aria-hidden="true" />
          Back to Events
        </Link>
        <ErrorAlert message={eventQuery.error?.message ?? 'Event not found'} />
      </div>
    );
  }

  const event = eventQuery.data;
  const past = isEventPast(event.dateTime);
  const bookable = isEventBookable(event);
  const isSoldOut = !past && event.seatsAvailable <= 0;
  const maxTickets = Math.max(1, event.seatsAvailable);
  const selectedTickets = bookable
    ? Math.min(Math.max(1, tickets), maxTickets)
    : 1;
  const totalCents = calculateTotalCents(event.ticketPrice, selectedTickets);
  const formattedTotal = formatCurrency(totalCents / 100);
  const { dateLabel, timeLabel } = splitEventDateTime(event.dateTime);

  const descriptionCopy =
    event.description?.trim() ||
    `Join us at ${event.venue} for ${event.name}, a curated ${event.category} experience.`;

  const bentoTiles: BentoTile[] = [
    { label: 'Date', value: dateLabel, emblemVariant: 'teal' },
    { label: 'Time', value: timeLabel, emblemVariant: 'lilac' },
    { label: 'Venue', value: event.venue, emblemVariant: 'rose' },
    {
      label: 'Seats Left',
      value: String(event.seatsAvailable),
      emblemVariant: 'sage',
    },
  ];

  const ctaLabel = past
    ? 'Event Started'
    : event.seatsAvailable <= 0
      ? 'Sold Out'
      : `Book Now - ${formattedTotal}`;

  const handleStepChange = (delta: number) => {
    if (!bookable || bookMutation.isPending) {
      return;
    }
    bookMutation.reset();
    setConfirmedBooking(null);
    setTickets(Math.min(Math.max(1, selectedTickets + delta), maxTickets));
  };

  const handleBook = () => {
    if (!bookable || bookMutation.isPending) {
      return;
    }
    setConfirmedBooking(null);
    bookMutation.mutate(
      { eventId: event.id, input: { tickets: selectedTickets } },
      {
        onSuccess: (booking) => {
          setConfirmedBooking(booking);
          setTickets(1);
        },
      },
    );
  };

  const hasStatusStamp = isSoldOut || past;
  const renderStatusStamp = (sizeClassName: string) => {
    if (isSoldOut) {
      return (
        <img
          src="/images/sold-out-stamp.webp"
          alt="Sold out stamp"
          className={`${sizeClassName} -rotate-12 object-contain drop-shadow-lg select-none`}
        />
      );
    }
    if (past) {
      return (
        <span className="inline-block -rotate-12 rounded-2xl border-2 border-white/40 bg-charcoal/90 px-4 py-2 sm:px-5 sm:py-2.5 text-sm sm:text-base lg:text-lg font-bold uppercase tracking-wider text-white shadow-lg select-none">
          Event Started
        </span>
      );
    }
    return null;
  };

  return (
    <div className="space-y-6 sm:space-y-8">
      <div className="relative h-56 sm:h-72 lg:h-80 -mx-4 -mt-3 sm:-mx-6 sm:-mt-4 rounded-none bg-surface">
        <img
          src={resolveEventImageUrl(event.imageUrl, event.category)}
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
          className="pointer-events-none absolute inset-0 bg-gradient-to-t from-ink/25 via-transparent to-transparent"
        />
        <Link
          to="/events"
          aria-label="Back to events"
          className="absolute left-4 top-4 z-10 inline-flex h-10 w-10 items-center justify-center rounded-full border border-border bg-card text-ink shadow-md transition hover:bg-surface focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent"
        >
          <ArrowLeft className="h-5 w-5" aria-hidden="true" />
        </Link>
        {hasStatusStamp && (
          <div className="lg:hidden pointer-events-none absolute bottom-0 right-3 sm:right-5 z-20 translate-y-[20%]">
            {renderStatusStamp('h-28 w-28 sm:h-36 sm:w-36')}
          </div>
        )}
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-[1fr_360px] gap-6 lg:gap-8 items-start">
        <div className="space-y-6">
          <div className="space-y-3">
            <div className="flex flex-wrap items-center gap-2">
              <span className="rounded-full border border-border bg-surface px-3 py-1 text-xs font-medium text-ink capitalize">
                {event.category}
              </span>
              <span className="rounded-full border border-border bg-surface px-3 py-1 text-xs font-medium text-muted">
                {event.venue}
              </span>
              <span className="rounded-full border border-border bg-surface px-3 py-1 text-xs font-medium text-muted">
                {event.eventCode}
              </span>
            </div>

            <h1 className="text-2xl sm:text-3xl font-semibold tracking-tight text-ink">
              {event.name}
            </h1>

            <p className="text-sm sm:text-base leading-relaxed text-muted">
              {descriptionCopy}
            </p>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
            {bentoTiles.map(({ label, value, emblemVariant }) => (
              <div
                key={label}
                className="rounded-2xl border border-border bg-prestiva-card p-4 space-y-3 shadow-xs"
              >
                <GeometricEmblem variant={emblemVariant} />
                <div>
                  <p className="text-xs font-medium text-muted">{label}</p>
                  <p className="mt-0.5 text-sm font-semibold text-ink truncate">
                    {value}
                  </p>
                </div>
              </div>
            ))}
          </div>
        </div>

        <aside className="lg:-mt-28 relative z-10 rounded-3xl border border-border bg-card bg-prestiva-card p-6 shadow-lg space-y-5">
          {hasStatusStamp && (
            <div className="hidden lg:block pointer-events-none absolute top-0 right-3 sm:right-5 z-20 -translate-y-2/3">
              {renderStatusStamp('h-40 w-40 sm:h-48 sm:w-48 lg:h-56 lg:w-56')}
            </div>
          )}
          <div className={hasStatusStamp ? 'lg:pr-36' : ''}>
            <p className="text-2xl font-semibold text-ink">
              {formatCurrency(event.ticketPrice)}{' '}
              <span className="text-sm font-normal text-muted">/ ticket</span>
            </p>
            <p className="mt-1 text-xs text-muted">
              Instant confirmation • Mobile ticket
            </p>
          </div>

          <div className="flex items-center justify-between rounded-2xl border border-border bg-card px-4 py-3">
            <span className="text-sm font-medium text-ink">Tickets</span>
            <div className="flex items-center gap-3">
              <button
                type="button"
                aria-label="Decrease tickets"
                disabled={
                  !bookable || selectedTickets <= 1 || bookMutation.isPending
                }
                onClick={() => handleStepChange(-1)}
                className="inline-flex h-8 w-8 items-center justify-center rounded-full border border-border bg-surface text-ink transition hover:bg-canvas disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer"
              >
                <Minus className="h-3.5 w-3.5" aria-hidden="true" />
              </button>
              <span
                data-testid="ticket-count"
                className="min-w-[2rem] text-center text-sm font-semibold tabular-nums text-ink"
              >
                {String(selectedTickets).padStart(2, '0')}
              </span>
              <button
                type="button"
                aria-label="Increase tickets"
                disabled={
                  !bookable ||
                  selectedTickets >= event.seatsAvailable ||
                  bookMutation.isPending
                }
                onClick={() => handleStepChange(1)}
                className="inline-flex h-8 w-8 items-center justify-center rounded-full border border-border bg-surface text-ink transition hover:bg-canvas disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer"
              >
                <Plus className="h-3.5 w-3.5" aria-hidden="true" />
              </button>
            </div>
          </div>

          <div className="space-y-2 border-t border-border pt-4 text-sm">
            <div className="flex items-center justify-between text-muted">
              <span>Ticket x {selectedTickets}</span>
              <span>{formattedTotal}</span>
            </div>
            <div className="flex items-center justify-between text-base font-semibold text-ink">
              <span>Total</span>
              <span data-testid="booking-total-amount">{formattedTotal}</span>
            </div>
          </div>

          <button
            type="button"
            disabled={!bookable || bookMutation.isPending}
            onClick={handleBook}
            className="w-full rounded-full bg-prestiva-cta px-5 py-3 text-sm font-semibold text-white transition disabled:bg-border disabled:text-muted disabled:opacity-70 disabled:cursor-not-allowed cursor-pointer"
          >
            {ctaLabel}
          </button>

          <ErrorAlert message={bookMutation.error?.message} />

          {confirmedBooking && (
            <div
              role="status"
              className="rounded-2xl border border-emerald-200 bg-emerald-50 p-4 text-sm text-emerald-900 space-y-2"
            >
              <div className="flex items-start gap-2">
                <CheckCircle2
                  className="h-4 w-4 shrink-0 mt-0.5 text-emerald-600"
                  aria-hidden="true"
                />
                <p className="font-medium">
                  Booking confirmed for {confirmedBooking.tickets}{' '}
                  {confirmedBooking.tickets === 1 ? 'ticket' : 'tickets'}!
                </p>
              </div>
              <Link
                to="/bookings"
                className="inline-block text-xs font-semibold text-emerald-800 underline hover:text-emerald-950"
              >
                View My Bookings
              </Link>
            </div>
          )}
        </aside>
      </div>
    </div>
  );
}
