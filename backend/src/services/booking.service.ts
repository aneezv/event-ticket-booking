import { Booking, BookingStatus } from '@prisma/client';
import {
  BadRequestError,
  ConflictError,
  ForbiddenError,
  NotFoundError,
} from '../errors/app-error.js';
import type { BookingRepository } from '../repositories/booking.repository.js';
import type {
  BookingStatusDto,
  BookingWithEvent,
  PublicBooking,
  PublicBookingWithEvent,
} from '../types/booking.types.js';

const toStatusDto = (status: BookingStatus): BookingStatusDto =>
  status === BookingStatus.CANCELLED ? 'cancelled' : 'confirmed';

const toPublicBooking = (booking: Booking): PublicBooking => ({
  id: booking.id,
  userId: booking.userId,
  eventId: booking.eventId,
  tickets: booking.tickets,
  totalPrice: booking.totalPrice.toFixed(2),
  status: toStatusDto(booking.status),
  bookedAt: booking.bookedAt.toISOString(),
  updatedAt: booking.updatedAt.toISOString(),
});

const toPublicBookingWithEvent = (
  record: BookingWithEvent,
): PublicBookingWithEvent => ({
  ...toPublicBooking(record),
  event: {
    id: record.event.id,
    eventCode: record.event.eventCode,
    name: record.event.name,
    venue: record.event.venue,
    category: record.event.category,
    dateTime: record.event.dateTime.toISOString(),
    ticketPrice: record.event.ticketPrice.toFixed(2),
    imageUrl: record.event.imageUrl ?? null,
  },
});

export class BookingService {
  constructor(private readonly bookingRepository: BookingRepository) {}

  async bookTickets(
    userId: string,
    eventId: string,
    tickets: number,
  ): Promise<PublicBooking> {
    if (!Number.isInteger(tickets) || tickets < 1) {
      throw new BadRequestError('tickets must be a whole integer of at least 1');
    }

    const created = await this.bookingRepository.runInTransaction(async (tx) => {
      const event = await tx.findEventById(eventId);
      if (!event) {
        throw new NotFoundError('Event not found');
      }
      if (event.dateTime.getTime() <= Date.now()) {
        throw new BadRequestError('Past events cannot be booked');
      }

      const decremented = await tx.decrementEventSeatsIfAvailable(
        eventId,
        tickets,
      );
      if (!decremented) {
        throw new ConflictError('Not enough seats available for this event');
      }

      const totalPrice = event.ticketPrice.mul(tickets);
      return tx.createBooking({
        userId,
        eventId,
        tickets,
        totalPrice,
      });
    });

    return toPublicBooking(created);
  }

  async getMyBookings(userId: string): Promise<PublicBookingWithEvent[]> {
    const bookings = await this.bookingRepository.findByUserIdWithEvent(userId);
    return bookings.map(toPublicBookingWithEvent);
  }

  async cancelBooking(
    userId: string,
    bookingId: string,
  ): Promise<PublicBooking> {
    const cancelled = await this.bookingRepository.runInTransaction(
      async (tx) => {
        const booking = await tx.findBookingWithEventById(bookingId);
        if (!booking) {
          throw new NotFoundError('Booking not found');
        }
        if (booking.userId !== userId) {
          throw new ForbiddenError('You can only cancel your own bookings');
        }
        if (booking.status === BookingStatus.CANCELLED) {
          throw new ConflictError('Booking is already cancelled');
        }
        if (booking.event.dateTime.getTime() <= Date.now()) {
          throw new BadRequestError(
            'Cannot cancel booking for an event that has already started',
          );
        }

        const transitioned = await tx.markBookingCancelledIfConfirmed(bookingId);
        if (!transitioned) {
          throw new ConflictError('Booking is already cancelled');
        }

        await tx.incrementEventSeats(booking.eventId, booking.tickets);

        const updated = await tx.findBookingById(bookingId);
        if (!updated) {
          throw new NotFoundError('Booking not found');
        }
        return updated;
      },
    );

    return toPublicBooking(cancelled);
  }
}
