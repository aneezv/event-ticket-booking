import { describe, expect, it } from 'vitest';
import {
  addSeatsSchema,
  adminEventFormSchema,
} from '../../src/schemas/admin-event.schema';

describe('admin-event schemas', () => {
  describe('adminEventFormSchema', () => {
    it('trims valid event fields and accepts up to 2 decimal places on ticketPrice', () => {
      const result = adminEventFormSchema.safeParse({
        eventCode: '  EVT-2027-99  ',
        name: '  Autumn Jazz  ',
        venue: '  Blue Note  ',
        category: '  concert ',
        dateTime: '2027-10-12T20:00',
        ticketPrice: 49.95,
        seatsAvailable: 120,
      });

      expect(result.success).toBe(true);
      if (result.success) {
        expect(result.data.eventCode).toBe('EVT-2027-99');
        expect(result.data.name).toBe('Autumn Jazz');
        expect(result.data.ticketPrice).toBe(49.95);
        expect(result.data.seatsAvailable).toBe(120);
      }
    });

    it('rejects blank fields, invalid dateTime, negative/3-decimal prices, and fractional/negative seats', () => {
      const invalid = adminEventFormSchema.safeParse({
        eventCode: ' ',
        name: '',
        venue: '',
        category: '',
        dateTime: 'not-a-date',
        ticketPrice: 12.345,
        seatsAvailable: 1.5,
      });

      expect(invalid.success).toBe(false);
      if (!invalid.success) {
        const fields = invalid.error.flatten().fieldErrors;
        expect(fields.eventCode).toBeDefined();
        expect(fields.name).toBeDefined();
        expect(fields.venue).toBeDefined();
        expect(fields.category).toBeDefined();
        expect(fields.dateTime).toBeDefined();
        expect(fields.ticketPrice).toBeDefined();
        expect(fields.seatsAvailable).toBeDefined();
      }
    });
  });

  describe('addSeatsSchema', () => {
    it('requires whole integer >= 1', () => {
      expect(addSeatsSchema.safeParse({ seats: 10 }).success).toBe(true);
      expect(addSeatsSchema.safeParse({ seats: 0 }).success).toBe(false);
      expect(addSeatsSchema.safeParse({ seats: 2.5 }).success).toBe(false);
      expect(addSeatsSchema.safeParse({ seats: Number.NaN }).success).toBe(
        false,
      );
    });
  });
});
