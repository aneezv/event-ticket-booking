export type BookingStatus = 'confirmed' | 'cancelled';

export interface PublicBooking {
  id: string;
  userId: string;
  eventId: string;
  tickets: number;
  totalPrice: string;
  bookedAt: string;
  status: BookingStatus;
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

export interface BookTicketsInput {
  tickets: number;
}
