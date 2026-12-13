import type { PublicBookingWithEvent } from '../types/booking.types';
import type { EventSearchFilters, PublicEvent } from '../types/event.types';

/** Formats a string or numeric price into Indian Rupee currency text (e.g., "₹24.00"). */
export function formatCurrency(amount: string | number): string {
  const numeric = typeof amount === 'number' ? amount : Number(amount);
  if (!Number.isFinite(numeric)) {
    return '₹0.00';
  }
  const sign = numeric < 0 ? '-' : '';
  const formatted = Math.abs(numeric).toLocaleString('en-IN', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });
  return `${sign}₹${formatted}`;
}

/** Formats an ISO date-time string into a readable local date and time, returning raw input if invalid. */
export function formatEventDateTime(isoString: string): string {
  const parsed = new Date(isoString);
  if (Number.isNaN(parsed.getTime())) {
    return isoString;
  }
  return new Intl.DateTimeFormat('en-US', {
    dateStyle: 'medium',
    timeStyle: 'short',
  }).format(parsed);
}

/** Returns true if the event timestamp is at or before the reference time (or unparseable). */
export function isEventPast(
  dateTimeIso: string,
  now: Date = new Date(),
): boolean {
  const eventTimestamp = Date.parse(dateTimeIso);
  if (Number.isNaN(eventTimestamp)) {
    return true;
  }
  return eventTimestamp <= now.getTime();
}

/** Returns true when an event is upcoming and has at least one available seat. */
export function isEventBookable(
  event: Pick<PublicEvent, 'dateTime' | 'seatsAvailable'>,
  now: Date = new Date(),
): boolean {
  return event.seatsAvailable > 0 && !isEventPast(event.dateTime, now);
}

/** Returns true when a booking is confirmed and its event has not yet started. */
export function canCancelBooking(
  booking: {
    status: PublicBookingWithEvent['status'];
    event: { dateTime: string };
  },
  now: Date = new Date(),
): boolean {
  return (
    booking.status === 'confirmed' && !isEventPast(booking.event.dateTime, now)
  );
}

/** Trims string filters and omits empty or non-finite numeric search filter fields. */
export function normalizeEventSearchFilters(
  filters: EventSearchFilters,
): EventSearchFilters {
  const normalized: EventSearchFilters = {};

  const trimmedName = filters.name?.trim();
  if (trimmedName) {
    normalized.name = trimmedName;
  }

  const trimmedVenue = filters.venue?.trim();
  if (trimmedVenue) {
    normalized.venue = trimmedVenue;
  }

  const trimmedCategory = filters.category?.trim();
  if (trimmedCategory) {
    normalized.category = trimmedCategory;
  }

  const trimmedStartDate = filters.startDate?.trim();
  if (trimmedStartDate) {
    normalized.startDate = trimmedStartDate;
  }

  const trimmedEndDate = filters.endDate?.trim();
  if (trimmedEndDate) {
    normalized.endDate = /^\d{4}-\d{2}-\d{2}$/.test(trimmedEndDate)
      ? `${trimmedEndDate}T23:59:59.999Z`
      : trimmedEndDate;
  }

  if (
    typeof filters.minPrice === 'number' &&
    Number.isFinite(filters.minPrice) &&
    filters.minPrice >= 0
  ) {
    normalized.minPrice = filters.minPrice;
  }

  if (
    typeof filters.maxPrice === 'number' &&
    Number.isFinite(filters.maxPrice) &&
    filters.maxPrice >= 0
  ) {
    normalized.maxPrice = filters.maxPrice;
  }

  return normalized;
}

function padTwoDigits(value: number): string {
  return String(value).padStart(2, '0');
}

/** Converts an ISO timestamp into a local `YYYY-MM-DDTHH:mm` string for `datetime-local` inputs. */
export function toDateTimeLocalInputValue(isoString: string): string {
  const date = new Date(isoString);
  if (Number.isNaN(date.getTime())) {
    return '';
  }

  return `${date.getFullYear()}-${padTwoDigits(date.getMonth() + 1)}-${padTwoDigits(date.getDate())}T${padTwoDigits(date.getHours())}:${padTwoDigits(date.getMinutes())}`;
}

/** Converts a `datetime-local` string into an ISO-8601 UTC timestamp, returning raw input if unparseable. */
export function dateTimeLocalToIso(localValue: string): string {
  const parsed = new Date(localValue);
  if (Number.isNaN(parsed.getTime())) {
    return localValue;
  }
  return parsed.toISOString();
}

const CATEGORY_IMAGE_MAP: Record<string, string> = {
  concert: '/images/categories/concert.svg',
  conference: '/images/categories/conference.svg',
  sports: '/images/categories/sports.svg',
  theatre: '/images/categories/theatre.svg',
};

/** Resolves an event's uploaded/external image URL, falling back to category artwork. */
export function resolveEventImageUrl(
  imageUrl: string | null | undefined,
  category: string,
): string {
  const trimmed = imageUrl?.trim();
  if (trimmed) {
    if (trimmed.startsWith('/uploads/')) {
      const apiBase =
        import.meta.env.VITE_API_BASE_URL || 'http://localhost:3000/api';
      const origin = apiBase.replace(/\/api\/?$/, '');
      return `${origin}${trimmed}`;
    }
    if (trimmed.startsWith('http://') || trimmed.startsWith('https://')) {
      return trimmed;
    }
  }
  const normalizedCategory = category.trim().toLowerCase();
  return (
    CATEGORY_IMAGE_MAP[normalizedCategory] ??
    '/images/categories/event-default.svg'
  );
}

/** Computes exact integer cents for a ticket price and integer ticket quantity. */
export function calculateTotalCents(
  ticketPrice: string | number,
  tickets: number,
): number {
  const unitCents = Math.round(Number(ticketPrice) * 100);
  if (
    !Number.isFinite(unitCents) ||
    !Number.isInteger(tickets) ||
    tickets < 0
  ) {
    return 0;
  }
  return unitCents * tickets;
}

/** Splits an ISO event timestamp into separate readable date and time labels. */
export function splitEventDateTime(isoString: string): {
  dateLabel: string;
  timeLabel: string;
} {
  const parsed = new Date(isoString);
  if (Number.isNaN(parsed.getTime())) {
    return { dateLabel: isoString, timeLabel: '' };
  }
  return {
    dateLabel: new Intl.DateTimeFormat('en-US', {
      weekday: 'short',
      month: 'short',
      day: 'numeric',
    }).format(parsed),
    timeLabel: new Intl.DateTimeFormat('en-US', {
      hour: '2-digit',
      minute: '2-digit',
    }).format(parsed),
  };
}
