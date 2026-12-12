import { describe, expect, it } from 'vitest';
import { createBookTicketsSchema } from '../../src/schemas/booking.schema';

describe('createBookTicketsSchema', () => {
  const schema = createBookTicketsSchema(4);

  it('accepts whole integers between 1 and seatsAvailable inclusive', () => {
    expect(schema.safeParse({ tickets: 1 }).success).toBe(true);
    expect(schema.safeParse({ tickets: 4 }).success).toBe(true);
  });

  it('rejects 0, negative, NaN, fractional, and above-seatsAvailable counts', () => {
    const zeroResult = schema.safeParse({ tickets: 0 });
    expect(zeroResult.success).toBe(false);

    const negativeResult = schema.safeParse({ tickets: -1 });
    expect(negativeResult.success).toBe(false);

    const nanResult = schema.safeParse({ tickets: Number.NaN });
    expect(nanResult.success).toBe(false);

    const decimalResult = schema.safeParse({ tickets: 1.5 });
    expect(decimalResult.success).toBe(false);

    const overResult = schema.safeParse({ tickets: 5 });
    expect(overResult.success).toBe(false);
    if (!overResult.success) {
      expect(overResult.error.flatten().fieldErrors.tickets).toContain(
        'Cannot exceed 4 available seats',
      );
    }
  });
});
