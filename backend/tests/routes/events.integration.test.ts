import 'dotenv/config';
import { Prisma, Role } from '@prisma/client';
import request from 'supertest';
import { afterAll, afterEach, beforeAll, describe, expect, it } from 'vitest';
import app from '../../src/app.js';
import { disconnectDb, prisma } from '../../src/config/db.js';
import { signAuthToken } from '../../src/utils/jwt.js';

describe('Events API integration (/api/events)', () => {
  const createdEventIds: string[] = [];
  const createdUserIds: string[] = [];
  const createdBookingIds: string[] = [];

  const originalJwtSecret = process.env.JWT_SECRET;

  const uniqueSuffix = (): string =>
    `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;

  const createTokenForRole = async (role: Role): Promise<string> => {
    const suffix = uniqueSuffix();
    const user = await prisma.user.create({
      data: {
        name: `Test ${role}`,
        email: `events-${role.toLowerCase()}-${suffix}@example.com`,
        passwordHash: 'hashed-password-placeholder',
        role,
      },
    });
    createdUserIds.push(user.id);
    return signAuthToken({
      userId: user.id,
      email: user.email,
      role: role === Role.ADMIN ? 'admin' : 'user',
    });
  };

  const seedEvent = async (overrides: {
    eventCode?: string;
    name?: string;
    venue?: string;
    category?: string;
    dateTime?: Date;
    ticketPrice?: string;
    seatsAvailable?: number;
  } = {}) => {
    const suffix = uniqueSuffix();
    const event = await prisma.event.create({
      data: {
        eventCode: overrides.eventCode ?? `EVT-${suffix}`,
        name: overrides.name ?? `Event ${suffix}`,
        venue: overrides.venue ?? 'Main Hall',
        category: overrides.category ?? 'concert',
        dateTime: overrides.dateTime ?? new Date(Date.now() + 86_400_000),
        ticketPrice: new Prisma.Decimal(overrides.ticketPrice ?? '45.00'),
        seatsAvailable: overrides.seatsAvailable ?? 50,
      },
    });
    createdEventIds.push(event.id);
    return event;
  };

  beforeAll(() => {
    process.env.JWT_SECRET ??= 'events-integration-secret-at-least-32-chars';
  });

  afterEach(async () => {
    if (createdBookingIds.length > 0) {
      await prisma.booking.deleteMany({
        where: { id: { in: createdBookingIds } },
      });
      createdBookingIds.length = 0;
    }
    if (createdEventIds.length > 0) {
      await prisma.event.deleteMany({
        where: { id: { in: createdEventIds } },
      });
      createdEventIds.length = 0;
    }
    if (createdUserIds.length > 0) {
      await prisma.user.deleteMany({
        where: { id: { in: createdUserIds } },
      });
      createdUserIds.length = 0;
    }
  });

  afterAll(async () => {
    if (originalJwtSecret === undefined) {
      delete process.env.JWT_SECRET;
    } else {
      process.env.JWT_SECRET = originalJwtSecret;
    }
    await disconnectDb();
  });

  describe('Protected read endpoints', () => {
    it('returns 401 when listing or searching events without a JWT', async () => {
      const listRes = await request(app).get('/api/events');
      expect(listRes.status).toBe(401);

      const searchRes = await request(app).get('/api/events/search?name=rock');
      expect(searchRes.status).toBe(401);
    });

    it('lists events ordered by dateTime with exact 2-decimal ticketPrice', async () => {
      const token = await createTokenForRole(Role.USER);
      const later = await seedEvent({
        name: 'Later Show',
        dateTime: new Date('2027-08-10T20:00:00.000Z'),
        ticketPrice: '75.50',
      });
      const earlier = await seedEvent({
        name: 'Earlier Show',
        dateTime: new Date('2027-07-10T20:00:00.000Z'),
        ticketPrice: '20.00',
      });

      const res = await request(app)
        .get('/api/events')
        .set('Authorization', `Bearer ${token}`);

      expect(res.status).toBe(200);
      const ids = (res.body.events as Array<{ id: string }>).map((e) => e.id);
      expect(ids.indexOf(earlier.id)).toBeGreaterThanOrEqual(0);
      expect(ids.indexOf(later.id)).toBeGreaterThan(ids.indexOf(earlier.id));

      const earlierDto = (
        res.body.events as Array<{ id: string; ticketPrice: string }>
      ).find((e) => e.id === earlier.id);
      expect(earlierDto?.ticketPrice).toBe('20.00');
    });

    it('gets a single event by UUID and handles 400 invalid UUID and 404 missing', async () => {
      const token = await createTokenForRole(Role.USER);
      const seeded = await seedEvent({ name: 'Single Event', ticketPrice: '33.25' });

      const okRes = await request(app)
        .get(`/api/events/${seeded.id}`)
        .set('Authorization', `Bearer ${token}`);
      expect(okRes.status).toBe(200);
      expect(okRes.body.event).toMatchObject({
        id: seeded.id,
        name: 'Single Event',
        ticketPrice: '33.25',
      });

      const badIdRes = await request(app)
        .get('/api/events/not-a-uuid')
        .set('Authorization', `Bearer ${token}`);
      expect(badIdRes.status).toBe(400);

      const missingRes = await request(app)
        .get('/api/events/00000000-0000-4000-8000-000000000000')
        .set('Authorization', `Bearer ${token}`);
      expect(missingRes.status).toBe(404);
    });

    it('searches events by name, venue, category, date range, and price range', async () => {
      const token = await createTokenForRole(Role.USER);
      const target = await seedEvent({
        name: 'Neon Jazz Festival',
        venue: 'Grand Symphony Hall',
        category: 'concert',
        dateTime: new Date('2027-05-15T18:00:00.000Z'),
        ticketPrice: '60.00',
      });
      await seedEvent({
        name: 'Cloud Conf',
        venue: 'Grand Symphony Hall',
        category: 'conference',
        dateTime: new Date('2027-05-15T18:00:00.000Z'),
        ticketPrice: '60.00',
      });
      await seedEvent({
        name: 'Neon Jazz Acoustic',
        venue: 'Small Club',
        category: 'concert',
        dateTime: new Date('2027-09-20T18:00:00.000Z'),
        ticketPrice: '150.00',
      });

      const res = await request(app)
        .get('/api/events/search')
        .query({
          name: 'neon jazz',
          venue: 'symphony',
          category: 'CONCERT',
          startDate: '2027-05-01T00:00:00.000Z',
          endDate: '2027-06-01T00:00:00.000Z',
          minPrice: '40',
          maxPrice: '100',
        })
        .set('Authorization', `Bearer ${token}`);

      expect(res.status).toBe(200);
      expect(res.body.events).toHaveLength(1);
      expect(res.body.events[0].id).toBe(target.id);
    });

    it.each([
      { label: 'invalid startDate', query: { startDate: 'not-a-date' } },
      {
        label: 'startDate after endDate',
        query: {
          startDate: '2027-08-01T00:00:00.000Z',
          endDate: '2027-07-01T00:00:00.000Z',
        },
      },
      { label: 'negative minPrice', query: { minPrice: '-5' } },
      {
        label: 'minPrice greater than maxPrice',
        query: { minPrice: '100', maxPrice: '50' },
      },
    ])('returns 400 on search when $label', async ({ query }) => {
      const token = await createTokenForRole(Role.USER);

      const res = await request(app)
        .get('/api/events/search')
        .query(query)
        .set('Authorization', `Bearer ${token}`);

      expect(res.status).toBe(400);
      expect(res.body).toEqual({ error: expect.any(String) });
    });
  });
});
