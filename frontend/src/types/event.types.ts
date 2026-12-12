export interface PublicEvent {
  id: string;
  eventCode: string;
  name: string;
  description: string | null;
  imageUrl: string | null;
  venue: string;
  category: string;
  dateTime: string;
  ticketPrice: string;
  seatsAvailable: number;
}

export interface EventSearchFilters {
  name?: string;
  venue?: string;
  category?: string;
  startDate?: string;
  endDate?: string;
  minPrice?: number;
  maxPrice?: number;
}

export interface CreateEventInput {
  eventCode: string;
  name: string;
  description?: string | null;
  imageUrl?: string | null;
  venue: string;
  category: string;
  dateTime: string;
  ticketPrice: number;
  seatsAvailable: number;
}

export type UpdateEventInput = Partial<CreateEventInput>;

export interface AddSeatsInput {
  seats: number;
}
