import { Event, Prisma } from '@prisma/client';
import {
  BadRequestError,
  ConflictError,
  NotFoundError,
} from '../errors/app-error.js';
import type {
  EventRepository,
  UpdateEventRepoData,
} from '../repositories/event.repository.js';
import type {
  CreateEventInput,
  EventSearchFilters,
  PublicEvent,
  UpdateEventInput,
} from '../types/event.types.js';

const toPublicEvent = (event: Event): PublicEvent => ({
  id: event.id,
  eventCode: event.eventCode,
  name: event.name,
  venue: event.venue,
  category: event.category,
  dateTime: event.dateTime.toISOString(),
  ticketPrice: event.ticketPrice.toFixed(2),
  seatsAvailable: event.seatsAvailable,
  description: event.description ?? null,
  imageUrl: event.imageUrl ?? null,
  createdAt: event.createdAt.toISOString(),
  updatedAt: event.updatedAt.toISOString(),
});

const trimOptional = (value: string | undefined): string | undefined => {
  if (value === undefined) return undefined;
  const trimmed = value.trim();
  return trimmed.length > 0 ? trimmed : undefined;
};

const normalizeNullableText = (
  value: string | null | undefined,
): string | null | undefined => {
  if (value === undefined) return undefined;
  if (value === null) return null;
  const trimmed = value.trim();
  return trimmed.length > 0 ? trimmed : null;
};

export class EventService {
  constructor(private readonly eventRepository: EventRepository) {}

  async createEvent(input: CreateEventInput): Promise<PublicEvent> {
    const eventCode = input.eventCode.trim();
    const existing = await this.eventRepository.findByEventCode(eventCode);
    if (existing) {
      throw new ConflictError('An event with this eventCode already exists');
    }

    const created = await this.eventRepository.create({
      eventCode,
      name: input.name.trim(),
      venue: input.venue.trim(),
      category: input.category.trim(),
      dateTime: input.dateTime,
      ticketPrice: new Prisma.Decimal(input.ticketPrice),
      seatsAvailable: input.seatsAvailable,
      description: normalizeNullableText(input.description) ?? null,
      imageUrl: normalizeNullableText(input.imageUrl) ?? null,
    });

    return toPublicEvent(created);
  }

  async listEvents(): Promise<PublicEvent[]> {
    const events = await this.eventRepository.findAll();
    return events.map(toPublicEvent);
  }

  async getEventById(id: string): Promise<PublicEvent> {
    const event = await this.eventRepository.findById(id);
    if (!event) {
      throw new NotFoundError('Event not found');
    }
    return toPublicEvent(event);
  }

  async searchEvents(filters: EventSearchFilters): Promise<PublicEvent[]> {
    if (
      filters.startDate &&
      filters.endDate &&
      filters.startDate.getTime() > filters.endDate.getTime()
    ) {
      throw new BadRequestError('startDate must be before or equal to endDate');
    }

    if (
      filters.minPrice !== undefined &&
      filters.maxPrice !== undefined &&
      filters.minPrice.gt(filters.maxPrice)
    ) {
      throw new BadRequestError('minPrice must be less than or equal to maxPrice');
    }

    const name = trimOptional(filters.name);
    const venue = trimOptional(filters.venue);
    const category = trimOptional(filters.category);

    const normalized: EventSearchFilters = {
      ...(name ? { name } : {}),
      ...(venue ? { venue } : {}),
      ...(category ? { category } : {}),
      ...(filters.startDate ? { startDate: filters.startDate } : {}),
      ...(filters.endDate ? { endDate: filters.endDate } : {}),
      ...(filters.minPrice !== undefined ? { minPrice: filters.minPrice } : {}),
      ...(filters.maxPrice !== undefined ? { maxPrice: filters.maxPrice } : {}),
    };

    const events = await this.eventRepository.search(normalized);
    return events.map(toPublicEvent);
  }

  async updateEvent(id: string, input: UpdateEventInput): Promise<PublicEvent> {
    const existing = await this.eventRepository.findById(id);
    if (!existing) {
      throw new NotFoundError('Event not found');
    }

    const data: UpdateEventRepoData = {};

    if (input.eventCode !== undefined) {
      const nextCode = input.eventCode.trim();
      const collision = await this.eventRepository.findByEventCode(nextCode);
      if (collision && collision.id !== id) {
        throw new ConflictError('An event with this eventCode already exists');
      }
      data.eventCode = nextCode;
    }
    if (input.name !== undefined) data.name = input.name.trim();
    if (input.venue !== undefined) data.venue = input.venue.trim();
    if (input.category !== undefined) data.category = input.category.trim();
    if (input.dateTime !== undefined) data.dateTime = input.dateTime;
    if (input.ticketPrice !== undefined) {
      data.ticketPrice = new Prisma.Decimal(input.ticketPrice);
    }
    if (input.seatsAvailable !== undefined) {
      data.seatsAvailable = input.seatsAvailable;
    }
    const normalizedDescription = normalizeNullableText(input.description);
    if (normalizedDescription !== undefined) {
      data.description = normalizedDescription;
    }
    const normalizedImageUrl = normalizeNullableText(input.imageUrl);
    if (normalizedImageUrl !== undefined) {
      data.imageUrl = normalizedImageUrl;
    }

    const updated = await this.eventRepository.update(id, data);
    return toPublicEvent(updated);
  }

  async deleteEvent(id: string): Promise<void> {
    const existing = await this.eventRepository.findById(id);
    if (!existing) {
      throw new NotFoundError('Event not found');
    }
    await this.eventRepository.delete(id);
  }

  async addSeats(id: string, seats: number): Promise<PublicEvent> {
    if (!Number.isInteger(seats) || seats < 1) {
      throw new BadRequestError('seats must be a whole integer of at least 1');
    }

    const existing = await this.eventRepository.findById(id);
    if (!existing) {
      throw new NotFoundError('Event not found');
    }

    const updated = await this.eventRepository.addSeats(id, seats);
    return toPublicEvent(updated);
  }
}
