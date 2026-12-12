import { Booking, BookingStatus, Event, Prisma } from '@prisma/client';
import { prisma } from '../config/db.js';
import type { BookingWithEvent } from '../types/booking.types.js';

export interface CreateBookingRepoData {
  userId: string;
  eventId: string;
  tickets: number;
  totalPrice: Prisma.Decimal;
}

export interface BookingTransactionContext {
  findEventById(eventId: string): Promise<Event | null>;
  decrementEventSeatsIfAvailable(
    eventId: string,
    tickets: number,
  ): Promise<boolean>;
  createBooking(data: CreateBookingRepoData): Promise<Booking>;
  findBookingWithEventById(bookingId: string): Promise<BookingWithEvent | null>;
  markBookingCancelledIfConfirmed(bookingId: string): Promise<boolean>;
  incrementEventSeats(eventId: string, seats: number): Promise<void>;
  findBookingById(bookingId: string): Promise<Booking | null>;
}

export interface BookingRepository {
  runInTransaction<T>(
    fn: (tx: BookingTransactionContext) => Promise<T>,
  ): Promise<T>;
  findByUserIdWithEvent(userId: string): Promise<BookingWithEvent[]>;
}

const createTxContext = (
  tx: Prisma.TransactionClient,
): BookingTransactionContext => ({
  findEventById: (eventId) =>
    tx.event.findUnique({ where: { id: eventId } }),

  decrementEventSeatsIfAvailable: async (eventId, tickets) => {
    const result = await tx.event.updateMany({
      where: { id: eventId, seatsAvailable: { gte: tickets } },
      data: { seatsAvailable: { decrement: tickets } },
    });
    return result.count > 0;
  },

  createBooking: (data) =>
    tx.booking.create({
      data: {
        userId: data.userId,
        eventId: data.eventId,
        tickets: data.tickets,
        totalPrice: data.totalPrice,
        status: BookingStatus.CONFIRMED,
      },
    }),

  findBookingWithEventById: (bookingId) =>
    tx.booking.findUnique({
      where: { id: bookingId },
      include: { event: true },
    }),

  markBookingCancelledIfConfirmed: async (bookingId) => {
    const result = await tx.booking.updateMany({
      where: { id: bookingId, status: BookingStatus.CONFIRMED },
      data: { status: BookingStatus.CANCELLED },
    });
    return result.count > 0;
  },

  incrementEventSeats: async (eventId, seats) => {
    await tx.event.update({
      where: { id: eventId },
      data: { seatsAvailable: { increment: seats } },
    });
  },

  findBookingById: (bookingId) =>
    tx.booking.findUnique({ where: { id: bookingId } }),
});

export class PrismaBookingRepository implements BookingRepository {
  async runInTransaction<T>(
    fn: (tx: BookingTransactionContext) => Promise<T>,
  ): Promise<T> {
    return prisma.$transaction((tx) => fn(createTxContext(tx)));
  }

  async findByUserIdWithEvent(userId: string): Promise<BookingWithEvent[]> {
    return prisma.booking.findMany({
      where: { userId },
      include: { event: true },
      orderBy: { bookedAt: 'desc' },
    });
  }
}
