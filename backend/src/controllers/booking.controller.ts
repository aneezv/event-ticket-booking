import { Request, Response } from 'express';
import { z } from 'zod';
import { UnauthorizedError } from '../errors/app-error.js';
import { PrismaBookingRepository } from '../repositories/booking.repository.js';
import { BookingService } from '../services/booking.service.js';
import { parseUuidParam, parseWithSchema } from '../utils/validation.js';

const bookTicketsSchema = z.object({
  tickets: z
    .number()
    .int('tickets must be a whole integer')
    .min(1, 'tickets must be at least 1')
    .max(2_147_483_647, 'tickets exceeds maximum allowed value'),
});

const bookingService = new BookingService(new PrismaBookingRepository());

const requireUserId = (req: Request): string => {
  if (!req.user) {
    throw new UnauthorizedError('Authentication required');
  }
  return req.user.userId;
};

export const bookTicketsHandler = async (
  req: Request,
  res: Response,
): Promise<void> => {
  const userId = requireUserId(req);
  const eventId = parseUuidParam(req.params.id);
  const { tickets } = parseWithSchema(
    bookTicketsSchema,
    req.body,
    'Invalid booking payload',
  );
  const booking = await bookingService.bookTickets(userId, eventId, tickets);
  res.status(201).json({ booking });
};

export const getMyBookingsHandler = async (
  req: Request,
  res: Response,
): Promise<void> => {
  const userId = requireUserId(req);
  const bookings = await bookingService.getMyBookings(userId);
  res.status(200).json({ bookings });
};

export const cancelBookingHandler = async (
  req: Request,
  res: Response,
): Promise<void> => {
  const userId = requireUserId(req);
  const bookingId = parseUuidParam(req.params.id);
  const booking = await bookingService.cancelBooking(userId, bookingId);
  res.status(200).json({ booking });
};
