import { Booking, Event } from '@prisma/client';

export type BookingStatusDto = 'confirmed' | 'cancelled';

export interface PublicBooking {
  id: string;
  userId: string;
  eventId: string;
  tickets: number;
  totalPrice: string;
  status: BookingStatusDto;
  bookedAt: string;
  updatedAt: string;
}

export interface BookingEventSummary {
  id: string;
  eventCode: string;
  name: string;
  venue: string;
  category: string;
  dateTime: string;
  ticketPrice: string;
  imageUrl: string | null;
}

export interface PublicBookingWithEvent extends PublicBooking {
  event: BookingEventSummary;
}

export type BookingWithEvent = Booking & { event: Event };
