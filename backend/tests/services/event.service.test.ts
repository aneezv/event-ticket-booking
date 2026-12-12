import { Event, Prisma } from '@prisma/client';
import { describe, expect, it, vi } from 'vitest';
import {
  BadRequestError,
  ConflictError,
  NotFoundError,
} from '../../src/errors/app-error.js';
import type { EventRepository } from '../../src/repositories/event.repository.js';
import { EventService } from '../../src/services/event.service.js';

const FUTURE_DATE = new Date('2027-06-15T19:30:00.000Z');

const buildEventRecord = (overrides: Partial<Event> = {}): Event => ({
  id: '11111111-1111-4111-8111-111111111111',
  eventCode: 'CONF-2027',
  name: 'Tech Summit',
  venue: 'Convention Center',
  category: 'conference',
  dateTime: FUTURE_DATE,
  ticketPrice: new Prisma.Decimal('49.9'),
  seatsAvailable: 100,
  description: null,
  imageUrl: null,
  createdAt: new Date('2026-12-12T00:00:00.000Z'),
  updatedAt: new Date('2026-12-12T00:00:00.000Z'),
  ...overrides,
});

const createMockRepo = (
  overrides: Partial<EventRepository> = {},
): EventRepository => ({
  findAll: vi.fn().mockResolvedValue([]),
  findById: vi.fn().mockResolvedValue(null),
  findByEventCode: vi.fn().mockResolvedValue(null),
  search: vi.fn().mockResolvedValue([]),
  create: vi.fn(),
  update: vi.fn(),
  delete: vi.fn(),
  addSeats: vi.fn(),
  ...overrides,
});

describe('EventService', () => {
  describe('createEvent', () => {
    it('trims text fields, stores Decimal ticketPrice, and returns formatted PublicEvent', async () => {
      const repo = createMockRepo({
        create: vi.fn(async (data) =>
          buildEventRecord({
            eventCode: data.eventCode,
            name: data.name,
            venue: data.venue,
            category: data.category,
            dateTime: data.dateTime,
            ticketPrice: data.ticketPrice,
            seatsAvailable: data.seatsAvailable,
          }),
        ),
      });

      const service = new EventService(repo);
      const result = await service.createEvent({
        eventCode: '  ROCK-001  ',
        name: '  Midnight Rock  ',
        venue: '  Main Arena  ',
        category: '  concert  ',
        dateTime: FUTURE_DATE,
        ticketPrice: '49.90',
        seatsAvailable: 250,
      });

      expect(repo.findByEventCode).toHaveBeenCalledWith('ROCK-001');
      expect(repo.create).toHaveBeenCalledWith({
        eventCode: 'ROCK-001',
        name: 'Midnight Rock',
        venue: 'Main Arena',
        category: 'concert',
        dateTime: FUTURE_DATE,
        ticketPrice: new Prisma.Decimal('49.90'),
        seatsAvailable: 250,
        description: null,
        imageUrl: null,
      });
      expect(result).toEqual({
        id: '11111111-1111-4111-8111-111111111111',
        eventCode: 'ROCK-001',
        name: 'Midnight Rock',
        venue: 'Main Arena',
        category: 'concert',
        dateTime: '2027-06-15T19:30:00.000Z',
        ticketPrice: '49.90',
        seatsAvailable: 250,
        description: null,
        imageUrl: null,
        createdAt: '2026-12-12T00:00:00.000Z',
        updatedAt: '2026-12-12T00:00:00.000Z',
      });
    });

    it('throws ConflictError when eventCode already exists without calling create', async () => {
      const repo = createMockRepo({
        findByEventCode: vi.fn().mockResolvedValue(buildEventRecord()),
      });

      const service = new EventService(repo);
      await expect(
        service.createEvent({
          eventCode: 'CONF-2027',
          name: 'Duplicate',
          venue: 'Hall A',
          category: 'conference',
          dateTime: FUTURE_DATE,
          ticketPrice: '20.00',
          seatsAvailable: 10,
        }),
      ).rejects.toBeInstanceOf(ConflictError);

      expect(repo.create).not.toHaveBeenCalled();
    });
  });

  describe('listEvents and getEventById', () => {
    it('serializes listEvents with two-decimal ticketPrice strings', async () => {
      const repo = createMockRepo({
        findAll: vi.fn().mockResolvedValue([buildEventRecord()]),
      });

      const events = await new EventService(repo).listEvents();
      expect(events).toHaveLength(1);
      expect(events[0]?.ticketPrice).toBe('49.90');
    });

    it('throws NotFoundError when getEventById finds no matching event', async () => {
      const repo = createMockRepo({ findById: vi.fn().mockResolvedValue(null) });

      await expect(
        new EventService(repo).getEventById('11111111-1111-4111-8111-111111111111'),
      ).rejects.toBeInstanceOf(NotFoundError);
    });
  });

  describe('searchEvents', () => {
    it('rejects inverted date or price ranges with BadRequestError without querying repository', async () => {
      const repo = createMockRepo();
      const service = new EventService(repo);

      await expect(
        service.searchEvents({
          startDate: new Date('2027-07-01T00:00:00.000Z'),
          endDate: new Date('2027-06-01T00:00:00.000Z'),
        }),
      ).rejects.toBeInstanceOf(BadRequestError);

      await expect(
        service.searchEvents({
          minPrice: new Prisma.Decimal('100.00'),
          maxPrice: new Prisma.Decimal('50.00'),
        }),
      ).rejects.toBeInstanceOf(BadRequestError);

      expect(repo.search).not.toHaveBeenCalled();
    });

    it('trims text filters and passes normalized search criteria to repository', async () => {
      const repo = createMockRepo({
        search: vi.fn().mockResolvedValue([buildEventRecord()]),
      });

      const results = await new EventService(repo).searchEvents({
        name: '  Tech  ',
        venue: '  Center ',
        category: '  conference ',
        minPrice: new Prisma.Decimal('10.00'),
        maxPrice: new Prisma.Decimal('80.00'),
      });

      expect(repo.search).toHaveBeenCalledWith({
        name: 'Tech',
        venue: 'Center',
        category: 'conference',
        minPrice: new Prisma.Decimal('10.00'),
        maxPrice: new Prisma.Decimal('80.00'),
      });
      expect(results).toHaveLength(1);
    });
  });

  describe('updateEvent', () => {
    it('throws NotFoundError when updating a missing event', async () => {
      const repo = createMockRepo({ findById: vi.fn().mockResolvedValue(null) });

      await expect(
        new EventService(repo).updateEvent('11111111-1111-4111-8111-111111111111', {
          name: 'Updated Name',
        }),
      ).rejects.toBeInstanceOf(NotFoundError);
    });

    it('throws ConflictError when changing eventCode to one owned by a different event', async () => {
      const existing = buildEventRecord({ id: '11111111-1111-4111-8111-111111111111', eventCode: 'OLD-1' });
      const other = buildEventRecord({ id: '22222222-2222-4222-8222-222222222222', eventCode: 'TAKEN-2' });
      const repo = createMockRepo({
        findById: vi.fn().mockResolvedValue(existing),
        findByEventCode: vi.fn().mockResolvedValue(other),
      });

      await expect(
        new EventService(repo).updateEvent(existing.id, { eventCode: 'TAKEN-2' }),
      ).rejects.toBeInstanceOf(ConflictError);

      expect(repo.update).not.toHaveBeenCalled();
    });

    it('allows updating an event while keeping its own eventCode', async () => {
      const existing = buildEventRecord({ id: '11111111-1111-4111-8111-111111111111', eventCode: 'SAME-1' });
      const repo = createMockRepo({
        findById: vi.fn().mockResolvedValue(existing),
        findByEventCode: vi.fn().mockResolvedValue(existing),
        update: vi.fn().mockResolvedValue(buildEventRecord({ id: existing.id, eventCode: 'SAME-1', name: 'Renamed' })),
      });

      const updated = await new EventService(repo).updateEvent(existing.id, {
        eventCode: 'SAME-1',
        name: '  Renamed  ',
      });

      expect(repo.update).toHaveBeenCalledWith(existing.id, {
        eventCode: 'SAME-1',
        name: 'Renamed',
      });
      expect(updated.name).toBe('Renamed');
    });
  });

  describe('deleteEvent', () => {
    it('throws NotFoundError when event does not exist', async () => {
      const repo = createMockRepo({ findById: vi.fn().mockResolvedValue(null) });

      await expect(
        new EventService(repo).deleteEvent('11111111-1111-4111-8111-111111111111'),
      ).rejects.toBeInstanceOf(NotFoundError);

      expect(repo.delete).not.toHaveBeenCalled();
    });

    it('deletes existing event via repository', async () => {
      const existing = buildEventRecord();
      const repo = createMockRepo({
        findById: vi.fn().mockResolvedValue(existing),
        delete: vi.fn().mockResolvedValue(undefined),
      });

      await new EventService(repo).deleteEvent(existing.id);
      expect(repo.delete).toHaveBeenCalledWith(existing.id);
    });
  });

  describe('addSeats', () => {
    it('rejects zero, negative, or fractional seat counts with BadRequestError', async () => {
      const repo = createMockRepo({
        findById: vi.fn().mockResolvedValue(buildEventRecord()),
      });
      const service = new EventService(repo);

      for (const badSeats of [0, -5, 1.5]) {
        await expect(
          service.addSeats('11111111-1111-4111-8111-111111111111', badSeats),
        ).rejects.toBeInstanceOf(BadRequestError);
      }
      expect(repo.addSeats).not.toHaveBeenCalled();
    });

    it('throws NotFoundError when event does not exist', async () => {
      const repo = createMockRepo({ findById: vi.fn().mockResolvedValue(null) });

      await expect(
        new EventService(repo).addSeats('11111111-1111-4111-8111-111111111111', 10),
      ).rejects.toBeInstanceOf(NotFoundError);
    });

    it('delegates atomic seat increment and returns updated PublicEvent', async () => {
      const existing = buildEventRecord({ seatsAvailable: 10 });
      const incremented = buildEventRecord({ seatsAvailable: 35 });
      const repo = createMockRepo({
        findById: vi.fn().mockResolvedValue(existing),
        addSeats: vi.fn().mockResolvedValue(incremented),
      });

      const updated = await new EventService(repo).addSeats(existing.id, 25);
      expect(repo.addSeats).toHaveBeenCalledWith(existing.id, 25);
      expect(updated.seatsAvailable).toBe(35);
    });
  });

  describe('description and imageUrl', () => {
    it('passes trimmed description and imageUrl on create and supports clearing them to null on update', async () => {
      const createdRecord = buildEventRecord({
        eventCode: 'EVT-MEDIA-1',
        name: 'Sunset Gala',
        venue: 'Skyline Roof',
        category: 'concert',
        dateTime: new Date('2027-05-16T21:00:00.000Z'),
        ticketPrice: new Prisma.Decimal('24.00'),
        seatsAvailable: 10,
        description: 'Acoustic rooftop evening',
        imageUrl: 'https://example.com/poster.jpg',
      });
      const clearedRecord = buildEventRecord({
        ...createdRecord,
        description: null,
        imageUrl: null,
      });

      const repo = createMockRepo({
        create: vi.fn().mockResolvedValue(createdRecord),
        findById: vi.fn().mockResolvedValue(createdRecord),
        update: vi.fn().mockResolvedValue(clearedRecord),
      });
      const eventService = new EventService(repo);

      const created = await eventService.createEvent({
        eventCode: 'EVT-MEDIA-1',
        name: 'Sunset Gala',
        venue: 'Skyline Roof',
        category: 'concert',
        dateTime: new Date('2027-05-16T21:00:00.000Z'),
        ticketPrice: 24,
        seatsAvailable: 10,
        description: '  Acoustic rooftop evening  ',
        imageUrl: '  https://example.com/poster.jpg  ',
      });

      expect(repo.create).toHaveBeenCalledWith(
        expect.objectContaining({
          description: 'Acoustic rooftop evening',
          imageUrl: 'https://example.com/poster.jpg',
        }),
      );
      expect(created.description).toBe('Acoustic rooftop evening');
      expect(created.imageUrl).toBe('https://example.com/poster.jpg');

      const cleared = await eventService.updateEvent(created.id, {
        description: null,
        imageUrl: null,
      });

      expect(repo.update).toHaveBeenCalledWith(created.id, {
        description: null,
        imageUrl: null,
      });
      expect(cleared.description).toBeNull();
      expect(cleared.imageUrl).toBeNull();
    });
  });
});
