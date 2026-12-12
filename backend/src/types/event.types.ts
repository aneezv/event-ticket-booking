import { Prisma } from '@prisma/client';

export interface PublicEvent {
  id: string;
  eventCode: string;
  name: string;
  venue: string;
  category: string;
  dateTime: string;
  ticketPrice: string;
  seatsAvailable: number;
  description: string | null;
  imageUrl: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface CreateEventInput {
  eventCode: string;
  name: string;
  venue: string;
  category: string;
  dateTime: Date;
  ticketPrice: number | string | Prisma.Decimal;
  seatsAvailable: number;
  description?: string | null;
  imageUrl?: string | null;
}

export interface UpdateEventInput {
  eventCode?: string;
  name?: string;
  venue?: string;
  category?: string;
  dateTime?: Date;
  ticketPrice?: number | string | Prisma.Decimal;
  seatsAvailable?: number;
  description?: string | null;
  imageUrl?: string | null;
}

export interface EventSearchFilters {
  name?: string;
  venue?: string;
  category?: string;
  startDate?: Date;
  endDate?: Date;
  minPrice?: Prisma.Decimal;
  maxPrice?: Prisma.Decimal;
}
