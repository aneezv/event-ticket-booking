import { describe, expect, it } from 'vitest';
import {
  canCancelBooking,
  dateTimeLocalToIso,
  formatCurrency,
  formatEventDateTime,
  isEventBookable,
  isEventPast,
  normalizeEventSearchFilters,
  toDateTimeLocalInputValue,
} from '../../src/utils/event-helpers';

describe('event-helpers', () => {
  const referenceNow = new Date('2026-12-12T12:00:00.000Z');

  it('formats numeric and string currency values cleanly', () => {
    expect(formatCurrency('24.00')).toBe('$24.00');
    expect(formatCurrency(48.5)).toBe('$48.50');
    expect(formatCurrency('bad')).toBe('$0.00');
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
});
