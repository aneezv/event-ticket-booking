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

    it('rejects negative ticketPrice, negative seatsAvailable, and ticketPrice exceeding 99_999_999.99', () => {
      const base = {
        eventCode: 'EVT-2027-01',
        name: 'Autumn Jazz',
        venue: 'Blue Note',
        category: 'concert',
        dateTime: '2027-10-12T20:00',
        ticketPrice: 25,
        seatsAvailable: 10,
      };

      const negativePrice = adminEventFormSchema.safeParse({
        ...base,
        ticketPrice: -1,
      });
      expect(negativePrice.success).toBe(false);
      if (!negativePrice.success) {
        expect(
          negativePrice.error.flatten().fieldErrors.ticketPrice,
        ).toBeDefined();
      }

      const negativeSeats = adminEventFormSchema.safeParse({
        ...base,
        seatsAvailable: -1,
      });
      expect(negativeSeats.success).toBe(false);
      if (!negativeSeats.success) {
        expect(
          negativeSeats.error.flatten().fieldErrors.seatsAvailable,
        ).toBeDefined();
      }

      const excessivePrice = adminEventFormSchema.safeParse({
        ...base,
        ticketPrice: 100_000_000,
      });
      expect(excessivePrice.success).toBe(false);
      if (!excessivePrice.success) {
        expect(
          excessivePrice.error.flatten().fieldErrors.ticketPrice,
        ).toBeDefined();
      }
    });

    it('accepts optional description <= 1000 chars and valid http(s), /uploads/events/, or empty imageUrl', () => {
      const base = {
        eventCode: 'EVT-2027-01',
        name: 'Autumn Jazz',
        venue: 'Blue Note',
        category: 'concert',
        dateTime: '2027-10-12T20:00',
        ticketPrice: 25,
        seatsAvailable: 10,
      };

      const withHttps = adminEventFormSchema.safeParse({
        ...base,
        description: '  Intimate evening jazz performance.  ',
        imageUrl: '  https://cdn.example.com/jazz.jpg  ',
      });
      expect(withHttps.success).toBe(true);
      if (withHttps.success) {
        expect(withHttps.data.description).toBe(
          'Intimate evening jazz performance.',
        );
        expect(withHttps.data.imageUrl).toBe(
          'https://cdn.example.com/jazz.jpg',
        );
      }

      const withUploadPath = adminEventFormSchema.safeParse({
        ...base,
        description: '',
        imageUrl: '/uploads/events/jazz-2027.png',
      });
      expect(withUploadPath.success).toBe(true);

      const withEmptyImage = adminEventFormSchema.safeParse({
        ...base,
        description: 'a'.repeat(1000),
        imageUrl: '',
      });
      expect(withEmptyImage.success).toBe(true);
    });

    it('rejects description over 1000 chars and unsafe or malformed imageUrl values', () => {
      const base = {
        eventCode: 'EVT-2027-01',
        name: 'Autumn Jazz',
        venue: 'Blue Note',
        category: 'concert',
        dateTime: '2027-10-12T20:00',
        ticketPrice: 25,
        seatsAvailable: 10,
      };

      const longDesc = adminEventFormSchema.safeParse({
        ...base,
        description: 'x'.repeat(1001),
      });
      expect(longDesc.success).toBe(false);
      if (!longDesc.success) {
        expect(longDesc.error.flatten().fieldErrors.description).toBeDefined();
      }

      for (const badUrl of [
        'javascript:alert(1)',
        '/uploads/events/../secret.png',
        'https://example.com/../evil.png',
        'ftp://example.com/poster.png',
        'not-a-url',
      ]) {
        const res = adminEventFormSchema.safeParse({
          ...base,
          imageUrl: badUrl,
        });
        expect(res.success).toBe(false);
        if (!res.success) {
          expect(res.error.flatten().fieldErrors.imageUrl).toBeDefined();
        }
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
