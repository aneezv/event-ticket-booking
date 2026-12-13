import { describe, expect, it } from 'vitest';
import {
  calculateTotalCents,
  canCancelBooking,
  dateTimeLocalToIso,
  formatCurrency,
  formatEventDateTime,
  isEventBookable,
  isEventPast,
  normalizeEventSearchFilters,
  resolveEventImageUrl,
  splitEventDateTime,
  toDateTimeLocalInputValue,
} from '../../src/utils/event-helpers';

describe('event-helpers', () => {
  const referenceNow = new Date('2026-12-12T12:00:00.000Z');

  it('formats numeric and string currency values cleanly in Indian Rupees', () => {
    expect(formatCurrency('24.00')).toBe('₹24.00');
    expect(formatCurrency(48.5)).toBe('₹48.50');
    expect(formatCurrency(1499)).toBe('₹1,499.00');
    expect(formatCurrency('bad')).toBe('₹0.00');
  });

  it('formats valid ISO date strings and handles invalid input gracefully', () => {
    expect(formatEventDateTime('2027-05-16T21:00:00.000Z')).not.toBe(
      'Invalid Date',
    );
    expect(formatEventDateTime('not-a-date')).toBe('not-a-date');
  });

  it('detects past vs upcoming event timestamps accurately', () => {
    expect(isEventPast('2026-12-12T11:59:59.000Z', referenceNow)).toBe(true);
    expect(isEventPast('2026-12-12T12:00:00.000Z', referenceNow)).toBe(true);
    expect(isEventPast('2026-12-12T12:00:01.000Z', referenceNow)).toBe(false);
    expect(isEventPast('invalid', referenceNow)).toBe(true);
  });

  it('allows booking only when event is in the future and has seatsAvailable > 0', () => {
    expect(
      isEventBookable(
        { dateTime: '2026-12-13T12:00:00.000Z', seatsAvailable: 5 },
        referenceNow,
      ),
    ).toBe(true);
    expect(
      isEventBookable(
        { dateTime: '2026-12-13T12:00:00.000Z', seatsAvailable: 0 },
        referenceNow,
      ),
    ).toBe(false);
    expect(
      isEventBookable(
        { dateTime: '2026-12-11T12:00:00.000Z', seatsAvailable: 5 },
        referenceNow,
      ),
    ).toBe(false);
  });

  it('allows cancellation only for confirmed upcoming bookings', () => {
    expect(
      canCancelBooking(
        {
          status: 'confirmed',
          event: { dateTime: '2026-12-13T12:00:00.000Z' },
        },
        referenceNow,
      ),
    ).toBe(true);
    expect(
      canCancelBooking(
        {
          status: 'cancelled',
          event: { dateTime: '2026-12-13T12:00:00.000Z' },
        },
        referenceNow,
      ),
    ).toBe(false);
    expect(
      canCancelBooking(
        {
          status: 'confirmed',
          event: { dateTime: '2026-12-11T12:00:00.000Z' },
        },
        referenceNow,
      ),
    ).toBe(false);
  });

  it('normalizes search filters by trimming strings and stripping empty/NaN values', () => {
    expect(
      normalizeEventSearchFilters({
        name: '  Golden Hour  ',
        venue: '   ',
        category: '',
        startDate: '2027-01-01',
        endDate: '',
        minPrice: 0,
        maxPrice: Number.NaN,
      }),
    ).toEqual({
      name: 'Golden Hour',
      startDate: '2027-01-01',
      minPrice: 0,
    });
  });

  it('appends end-of-day UTC time to date-only endDate and preserves full ISO endDate while stripping negative prices', () => {
    expect(
      normalizeEventSearchFilters({
        endDate: ' 2027-05-16 ',
        minPrice: -10,
        maxPrice: -1,
      }),
    ).toEqual({
      endDate: '2027-05-16T23:59:59.999Z',
    });

    expect(
      normalizeEventSearchFilters({
        endDate: ' 2027-05-16T18:30:00.000Z ',
      }),
    ).toEqual({
      endDate: '2027-05-16T18:30:00.000Z',
    });
  });

  it('converts between ISO timestamps and datetime-local input strings', () => {
    const iso = '2027-05-16T21:00:00.000Z';
    const localInput = toDateTimeLocalInputValue(iso);
    expect(localInput).toMatch(/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/);
    expect(Date.parse(dateTimeLocalToIso(localInput))).toBe(Date.parse(iso));
    expect(toDateTimeLocalInputValue('invalid')).toBe('');
  });

  it('resolves uploaded, external, and category fallback event image URLs', () => {
    expect(resolveEventImageUrl('/uploads/events/a.png', 'concert')).toBe(
      'http://localhost:3000/uploads/events/a.png',
    );
    expect(
      resolveEventImageUrl('https://cdn.example.com/a.jpg', 'sports'),
    ).toBe('https://cdn.example.com/a.jpg');
    expect(resolveEventImageUrl(null, 'concert')).toBe(
      '/images/categories/concert.svg',
    );
    expect(resolveEventImageUrl('   ', 'Theatre')).toBe(
      '/images/categories/theatre.svg',
    );
    expect(resolveEventImageUrl(undefined, 'workshop')).toBe(
      '/images/categories/event-default.svg',
    );
  });

  it('computes exact integer cents without floating point drift', () => {
    expect(calculateTotalCents('24.00', 2)).toBe(4800);
    expect(calculateTotalCents('19.99', 3)).toBe(5997);
    expect(calculateTotalCents(12.5, 4)).toBe(5000);
    expect(calculateTotalCents('bad', 2)).toBe(0);
    expect(calculateTotalCents('10.00', -1)).toBe(0);
    expect(calculateTotalCents('10.00', 1.5)).toBe(0);
  });

  it('splits event ISO timestamps into readable dateLabel and timeLabel', () => {
    const valid = splitEventDateTime('2027-05-16T21:00:00.000Z');
    expect(valid.dateLabel).toMatch(/May\s+16|May\s+17/);
    expect(valid.timeLabel.length).toBeGreaterThan(0);

    expect(splitEventDateTime('not-a-date')).toEqual({
      dateLabel: 'not-a-date',
      timeLabel: '',
    });
  });
});
