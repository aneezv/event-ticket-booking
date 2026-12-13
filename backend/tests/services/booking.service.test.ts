import { Booking, BookingStatus, Event, Prisma } from '@prisma/client';
import { describe, expect, it, vi } from 'vitest';
import {
  BadRequestError,
  ConflictError,
  ForbiddenError,
  NotFoundError,
} from '../../src/errors/app-error.js';
import type {
  BookingRepository,
  BookingTransactionContext,
} from '../../src/repositories/booking.repository.js';
import { BookingService } from '../../src/services/booking.service.js';
import type { BookingWithEvent } from '../../src/types/booking.types.js';

const FUTURE_DATE = new Date('2028-05-01T18:00:00.000Z');
const PAST_DATE = new Date('2020-01-01T18:00:00.000Z');

const USER_ID = '11111111-1111-4111-8111-111111111111';
const OTHER_USER_ID = '22222222-2222-4222-8222-222222222222';
const EVENT_ID = '33333333-3333-4333-8333-333333333333';
const BOOKING_ID = '44444444-4444-4444-8444-444444444444';

const buildEvent = (overrides: Partial<Event> = {}): Event => ({
  id: EVENT_ID,
  eventCode: 'EVT-2028',
  name: 'Symphony Night',
  venue: 'Grand Hall',
  category: 'concert',
  dateTime: FUTURE_DATE,
  ticketPrice: new Prisma.Decimal('19.99'),
  seatsAvailable: 10,
  description: null,
  imageUrl: null,
  createdAt: new Date('2026-12-12T00:00:00.000Z'),
  updatedAt: new Date('2026-12-12T00:00:00.000Z'),
  ...overrides,
});

const buildBooking = (overrides: Partial<Booking> = {}): Booking => ({
  id: BOOKING_ID,
  userId: USER_ID,
  eventId: EVENT_ID,
  tickets: 3,
  totalPrice: new Prisma.Decimal('59.97'),
  status: BookingStatus.CONFIRMED,
  bookedAt: new Date('2026-12-12T10:00:00.000Z'),
  updatedAt: new Date('2026-12-12T10:00:00.000Z'),
  ...overrides,
});

const buildBookingWithEvent = (
  bookingOverrides: Partial<Booking> = {},
  eventOverrides: Partial<Event> = {},
): BookingWithEvent => ({
  ...buildBooking(bookingOverrides),
  event: buildEvent(eventOverrides),
});

const createMockRepo = (
  txOverrides: Partial<BookingTransactionContext> = {},
  repoOverrides: Partial<BookingRepository> = {},
): { repo: BookingRepository; tx: BookingTransactionContext } => {
  const tx: BookingTransactionContext = {
    findEventById: vi.fn().mockResolvedValue(null),
    decrementEventSeatsIfAvailable: vi.fn().mockResolvedValue(false),
    createBooking: vi.fn(),
    findBookingWithEventById: vi.fn().mockResolvedValue(null),
    markBookingCancelledIfConfirmed: vi.fn().mockResolvedValue(false),
    incrementEventSeats: vi.fn().mockResolvedValue(undefined),
    findBookingById: vi.fn().mockResolvedValue(null),
    ...txOverrides,
  };

  const repo: BookingRepository = {
    runInTransaction: vi.fn(async (fn) => fn(tx)),
    findByUserIdWithEvent: vi.fn().mockResolvedValue([]),
    ...repoOverrides,
  };

  return { repo, tx };
};

describe('BookingService', () => {
  describe('bookTickets', () => {
    it('rejects zero, negative, or non-integer ticket counts with BadRequestError', async () => {
      const { repo } = createMockRepo();
      const service = new BookingService(repo);

      for (const badCount of [0, -2, 1.5]) {
        await expect(
          service.bookTickets(USER_ID, EVENT_ID, badCount),
        ).rejects.toBeInstanceOf(BadRequestError);
      }
      expect(repo.runInTransaction).not.toHaveBeenCalled();
    });

    it('throws NotFoundError when event does not exist', async () => {
      const { repo, tx } = createMockRepo({
        findEventById: vi.fn().mockResolvedValue(null),
      });

      await expect(
        new BookingService(repo).bookTickets(USER_ID, EVENT_ID, 2),
      ).rejects.toBeInstanceOf(NotFoundError);

      expect(tx.decrementEventSeatsIfAvailable).not.toHaveBeenCalled();
    });

    it('throws BadRequestError when booking a past event without touching seats', async () => {
      const { repo, tx } = createMockRepo({
        findEventById: vi.fn().mockResolvedValue(buildEvent({ dateTime: PAST_DATE })),
      });

      await expect(
        new BookingService(repo).bookTickets(USER_ID, EVENT_ID, 2),
      ).rejects.toBeInstanceOf(BadRequestError);

      expect(tx.decrementEventSeatsIfAvailable).not.toHaveBeenCalled();
    });

    it('throws ConflictError when seats are insufficient without creating booking', async () => {
      const { repo, tx } = createMockRepo({
        findEventById: vi.fn().mockResolvedValue(buildEvent({ seatsAvailable: 2 })),
        decrementEventSeatsIfAvailable: vi.fn().mockResolvedValue(false),
      });

      await expect(
        new BookingService(repo).bookTickets(USER_ID, EVENT_ID, 5),
      ).rejects.toBeInstanceOf(ConflictError);

      expect(tx.createBooking).not.toHaveBeenCalled();
    });

    it('atomically deducts seats, computes exact Decimal totalPrice, and returns confirmed PublicBooking', async () => {
      const event = buildEvent({
        ticketPrice: new Prisma.Decimal('19.99'),
        seatsAvailable: 10,
      });
      const { repo, tx } = createMockRepo({
        findEventById: vi.fn().mockResolvedValue(event),
        decrementEventSeatsIfAvailable: vi.fn().mockResolvedValue(true),
        createBooking: vi.fn(async (data) =>
          buildBooking({
            userId: data.userId,
            eventId: data.eventId,
            tickets: data.tickets,
            totalPrice: data.totalPrice,
          }),
        ),
      });

      const booking = await new BookingService(repo).bookTickets(USER_ID, EVENT_ID, 3);

      expect(tx.decrementEventSeatsIfAvailable).toHaveBeenCalledWith(EVENT_ID, 3);
      expect(tx.createBooking).toHaveBeenCalledWith({
        userId: USER_ID,
        eventId: EVENT_ID,
        tickets: 3,
        totalPrice: new Prisma.Decimal('59.97'),
      });
      expect(booking).toEqual({
        id: BOOKING_ID,
        userId: USER_ID,
        eventId: EVENT_ID,
        tickets: 3,
        totalPrice: '59.97',
        status: 'confirmed',
        bookedAt: '2026-12-12T10:00:00.000Z',
        updatedAt: '2026-12-12T10:00:00.000Z',
      });
    });
  });

  describe('getMyBookings', () => {
    it('returns serialized bookings with event summary and lowercase status', async () => {
      const { repo } = createMockRepo(
        {},
        {
          findByUserIdWithEvent: vi
            .fn()
            .mockResolvedValue([
              buildBookingWithEvent({
                status: BookingStatus.CANCELLED,
                event: buildEvent({ imageUrl: '/uploads/events/symphony.png' }),
              }),
            ]),
        },
      );

      const results = await new BookingService(repo).getMyBookings(USER_ID);

      expect(repo.findByUserIdWithEvent).toHaveBeenCalledWith(USER_ID);
      expect(results).toEqual([
        {
          id: BOOKING_ID,
          userId: USER_ID,
          eventId: EVENT_ID,
          tickets: 3,
          totalPrice: '59.97',
          status: 'cancelled',
          bookedAt: '2026-12-12T10:00:00.000Z',
          updatedAt: '2026-12-12T10:00:00.000Z',
          event: {
            id: EVENT_ID,
            eventCode: 'EVT-2028',
            name: 'Symphony Night',
            venue: 'Grand Hall',
            category: 'concert',
            dateTime: '2028-05-01T18:00:00.000Z',
            ticketPrice: '19.99',
            imageUrl: '/uploads/events/symphony.png',
          },
        },
      ]);
    });
  });

  describe('cancelBooking', () => {
    it('throws NotFoundError when booking does not exist', async () => {
      const { repo } = createMockRepo({
        findBookingWithEventById: vi.fn().mockResolvedValue(null),
      });

      await expect(
        new BookingService(repo).cancelBooking(USER_ID, BOOKING_ID),
      ).rejects.toBeInstanceOf(NotFoundError);
    });

    it('throws ForbiddenError when another user attempts to cancel the booking', async () => {
      const { repo, tx } = createMockRepo({
        findBookingWithEventById: vi
          .fn()
          .mockResolvedValue(buildBookingWithEvent({ userId: USER_ID })),
      });

      await expect(
        new BookingService(repo).cancelBooking(OTHER_USER_ID, BOOKING_ID),
      ).rejects.toBeInstanceOf(ForbiddenError);

      expect(tx.markBookingCancelledIfConfirmed).not.toHaveBeenCalled();
      expect(tx.incrementEventSeats).not.toHaveBeenCalled();
    });

    it('throws ConflictError when booking is already cancelled', async () => {
      const { repo, tx } = createMockRepo({
        findBookingWithEventById: vi
          .fn()
          .mockResolvedValue(
            buildBookingWithEvent({ status: BookingStatus.CANCELLED }),
          ),
      });

      await expect(
        new BookingService(repo).cancelBooking(USER_ID, BOOKING_ID),
      ).rejects.toBeInstanceOf(ConflictError);

      expect(tx.incrementEventSeats).not.toHaveBeenCalled();
    });

    it('throws BadRequestError when cancelling after event dateTime has passed', async () => {
      const { repo, tx } = createMockRepo({
        findBookingWithEventById: vi
          .fn()
          .mockResolvedValue(buildBookingWithEvent({}, { dateTime: PAST_DATE })),
      });

      await expect(
        new BookingService(repo).cancelBooking(USER_ID, BOOKING_ID),
      ).rejects.toBeInstanceOf(BadRequestError);

      expect(tx.markBookingCancelledIfConfirmed).not.toHaveBeenCalled();
      expect(tx.incrementEventSeats).not.toHaveBeenCalled();
    });

    it('throws ConflictError without restoring seats if atomic status transition fails', async () => {
      const { repo, tx } = createMockRepo({
        findBookingWithEventById: vi.fn().mockResolvedValue(buildBookingWithEvent()),
        markBookingCancelledIfConfirmed: vi.fn().mockResolvedValue(false),
      });

      await expect(
        new BookingService(repo).cancelBooking(USER_ID, BOOKING_ID),
      ).rejects.toBeInstanceOf(ConflictError);

      expect(tx.incrementEventSeats).not.toHaveBeenCalled();
    });

    it('marks booking cancelled, returns booked tickets to event, and returns cancelled PublicBooking', async () => {
      const cancelledRecord = buildBooking({ status: BookingStatus.CANCELLED });
      const { repo, tx } = createMockRepo({
        findBookingWithEventById: vi
          .fn()
          .mockResolvedValue(buildBookingWithEvent({ tickets: 4 })),
        markBookingCancelledIfConfirmed: vi.fn().mockResolvedValue(true),
        findBookingById: vi.fn().mockResolvedValue(cancelledRecord),
      });

      const result = await new BookingService(repo).cancelBooking(USER_ID, BOOKING_ID);

      expect(tx.markBookingCancelledIfConfirmed).toHaveBeenCalledWith(BOOKING_ID);
      expect(tx.incrementEventSeats).toHaveBeenCalledWith(EVENT_ID, 4);
      expect(result.status).toBe('cancelled');
    });
  });
});
