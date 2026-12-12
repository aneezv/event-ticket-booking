import type {
  BookTicketsInput,
  PublicBooking,
  PublicBookingWithEvent,
} from '../types/booking.types';
import { apiClient } from './api-client';

interface BookingSingleResponse {
  booking: PublicBooking;
}

interface MyBookingsResponse {
  bookings: PublicBookingWithEvent[];
}

/** Books one or more tickets for the specified event. */
export async function bookTickets(
  eventId: string,
  input: BookTicketsInput,
): Promise<PublicBooking> {
  const response = await apiClient.post<BookingSingleResponse>(
    `/events/${encodeURIComponent(eventId)}/book`,
    input,
  );
  return response.data.booking;
}

/** Fetches all bookings belonging to the authenticated user. */
export async function fetchMyBookings(): Promise<PublicBookingWithEvent[]> {
  const response = await apiClient.get<MyBookingsResponse>('/bookings/me');
  return response.data.bookings;
}

/** Cancels an existing booking by ID. */
export async function cancelBooking(bookingId: string): Promise<PublicBooking> {
  const response = await apiClient.post<BookingSingleResponse>(
    `/bookings/${encodeURIComponent(bookingId)}/cancel`,
  );
  return response.data.booking;
}
