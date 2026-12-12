import { Event, Prisma } from '@prisma/client';
import { prisma } from '../config/db.js';
import { ConflictError, NotFoundError } from '../errors/app-error.js';
import type { EventSearchFilters } from '../types/event.types.js';

export interface CreateEventRepoData {
  eventCode: string;
  name: string;
  venue: string;
  category: string;
  dateTime: Date;
  ticketPrice: Prisma.Decimal;
  seatsAvailable: number;
  description?: string | null;
  imageUrl?: string | null;
}

export interface UpdateEventRepoData {
  eventCode?: string;
  name?: string;
  venue?: string;
  category?: string;
  dateTime?: Date;
  ticketPrice?: Prisma.Decimal;
  seatsAvailable?: number;
  description?: string | null;
  imageUrl?: string | null;
}

export interface EventRepository {
  findAll(): Promise<Event[]>;
  findById(id: string): Promise<Event | null>;
  findByEventCode(eventCode: string): Promise<Event | null>;
  search(filters: EventSearchFilters): Promise<Event[]>;
  create(data: CreateEventRepoData): Promise<Event>;
  update(id: string, data: UpdateEventRepoData): Promise<Event>;
  delete(id: string): Promise<void>;
  addSeats(id: string, seats: number): Promise<Event>;
}

const mapKnownPrismaError = (err: unknown): never => {
  if (err instanceof Prisma.PrismaClientKnownRequestError) {
    if (err.code === 'P2002') {
      throw new ConflictError('An event with this eventCode already exists');
    }
    if (err.code === 'P2003') {
      throw new ConflictError(
        'Cannot delete event while bookings exist for it',
      );
    }
    if (err.code === 'P2025') {
      throw new NotFoundError('Event not found');
    }
  }
  throw err;
};

export class PrismaEventRepository implements EventRepository {
  async findAll(): Promise<Event[]> {
    return prisma.event.findMany({ orderBy: { dateTime: 'asc' } });
  }

  async findById(id: string): Promise<Event | null> {
    return prisma.event.findUnique({ where: { id } });
  }

  async findByEventCode(eventCode: string): Promise<Event | null> {
    return prisma.event.findUnique({ where: { eventCode } });
  }

  async search(filters: EventSearchFilters): Promise<Event[]> {
    const where: Prisma.EventWhereInput = {};

    if (filters.name) {
      where.name = { contains: filters.name, mode: 'insensitive' };
    }
    if (filters.venue) {
      where.venue = { contains: filters.venue, mode: 'insensitive' };
    }
    if (filters.category) {
      where.category = { equals: filters.category, mode: 'insensitive' };
    }
    if (filters.startDate || filters.endDate) {
      where.dateTime = {
        ...(filters.startDate ? { gte: filters.startDate } : {}),
        ...(filters.endDate ? { lte: filters.endDate } : {}),
      };
    }
    if (filters.minPrice !== undefined || filters.maxPrice !== undefined) {
      where.ticketPrice = {
        ...(filters.minPrice !== undefined ? { gte: filters.minPrice } : {}),
        ...(filters.maxPrice !== undefined ? { lte: filters.maxPrice } : {}),
      };
    }

    return prisma.event.findMany({
      where,
      orderBy: { dateTime: 'asc' },
    });
  }

  async create(data: CreateEventRepoData): Promise<Event> {
    try {
      return await prisma.event.create({ data });
    } catch (err) {
      return mapKnownPrismaError(err);
    }
  }

  async update(id: string, data: UpdateEventRepoData): Promise<Event> {
    try {
      return await prisma.event.update({ where: { id }, data });
    } catch (err) {
      return mapKnownPrismaError(err);
    }
  }

  async delete(id: string): Promise<void> {
    try {
      await prisma.event.delete({ where: { id } });
    } catch (err) {
      mapKnownPrismaError(err);
    }
  }

  async addSeats(id: string, seats: number): Promise<Event> {
    try {
      return await prisma.event.update({
        where: { id },
        data: { seatsAvailable: { increment: seats } },
      });
    } catch (err) {
      return mapKnownPrismaError(err);
    }
  }
}
