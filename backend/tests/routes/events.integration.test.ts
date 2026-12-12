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

  describe('Admin event management', () => {
    it('enforces 401 unauthenticated and 403 non-admin across all admin routes', async () => {
      const userToken = await createTokenForRole(Role.USER);
      const seeded = await seedEvent();

      const requests = [
        () =>
          request(app).post('/api/events').send({
            eventCode: `RBAC-${uniqueSuffix()}`,
            name: 'Blocked',
            venue: 'Hall',
            category: 'concert',
            dateTime: '2027-08-01T18:00:00.000Z',
            ticketPrice: '25.00',
            seatsAvailable: 10,
          }),
        () => request(app).put(`/api/events/${seeded.id}`).send({ name: 'Blocked' }),
        () => request(app).delete(`/api/events/${seeded.id}`),
        () => request(app).post(`/api/events/${seeded.id}/add-seats`).send({ seats: 5 }),
      ];

      for (const makeReq of requests) {
        const unauthRes = await makeReq();
        expect(unauthRes.status).toBe(401);

        const userRes = await makeReq().set('Authorization', `Bearer ${userToken}`);
        expect(userRes.status).toBe(403);
      }
    });

    describe('POST /api/events', () => {
      it('creates an event in PostgreSQL and returns 201', async () => {
        const adminToken = await createTokenForRole(Role.ADMIN);
        const eventCode = `POST-${uniqueSuffix()}`;

        const res = await request(app)
          .post('/api/events')
          .set('Authorization', `Bearer ${adminToken}`)
          .send({
            eventCode,
            name: 'Autumn Gala',
            venue: 'Opera House',
            category: 'theatre',
            dateTime: '2027-10-12T19:00:00.000Z',
            ticketPrice: 89.5,
            seatsAvailable: 120,
          });

        expect(res.status).toBe(201);
        expect(res.body.event).toMatchObject({
          id: expect.any(String),
          eventCode,
          name: 'Autumn Gala',
          venue: 'Opera House',
          category: 'theatre',
          dateTime: '2027-10-12T19:00:00.000Z',
          ticketPrice: '89.50',
          seatsAvailable: 120,
        });
        createdEventIds.push(res.body.event.id);

        const stored = await prisma.event.findUniqueOrThrow({
          where: { id: res.body.event.id },
        });
        expect(stored.eventCode).toBe(eventCode);
        expect(stored.ticketPrice.toFixed(2)).toBe('89.50');
      });

      it.each([
        { label: 'blank name', overrides: { name: '   ' } },
        { label: 'invalid dateTime', overrides: { dateTime: 'not-a-date' } },
        { label: 'negative ticketPrice', overrides: { ticketPrice: -10 } },
        { label: 'negative seatsAvailable', overrides: { seatsAvailable: -1 } },
        { label: 'fractional seatsAvailable', overrides: { seatsAvailable: 2.5 } },
      ])('returns 400 for $label without inserting a row', async ({ overrides }) => {
        const adminToken = await createTokenForRole(Role.ADMIN);
        const eventCode = `BAD-${uniqueSuffix()}`;

        const res = await request(app)
          .post('/api/events')
          .set('Authorization', `Bearer ${adminToken}`)
          .send({
            eventCode,
            name: 'Valid Name',
            venue: 'Valid Venue',
            category: 'concert',
            dateTime: '2027-10-12T19:00:00.000Z',
            ticketPrice: '20.00',
            seatsAvailable: 10,
            ...overrides,
          });

        expect(res.status).toBe(400);
        const row = await prisma.event.findUnique({ where: { eventCode } });
        expect(row).toBeNull();
      });

      it('returns 409 when creating an event with duplicate eventCode', async () => {
        const adminToken = await createTokenForRole(Role.ADMIN);
        const existing = await seedEvent({ eventCode: `DUP-${uniqueSuffix()}` });

        const res = await request(app)
          .post('/api/events')
          .set('Authorization', `Bearer ${adminToken}`)
          .send({
            eventCode: existing.eventCode,
            name: 'Duplicate Event',
            venue: 'Hall B',
            category: 'concert',
            dateTime: '2027-11-01T18:00:00.000Z',
            ticketPrice: '30.00',
            seatsAvailable: 20,
          });

        expect(res.status).toBe(409);
      });
    });

    describe('PUT /api/events/:id', () => {
      it('updates event fields and allows keeping its own eventCode', async () => {
        const adminToken = await createTokenForRole(Role.ADMIN);
        const seeded = await seedEvent({ name: 'Original Name', ticketPrice: '40.00' });

        const res = await request(app)
          .put(`/api/events/${seeded.id}`)
          .set('Authorization', `Bearer ${adminToken}`)
          .send({
            eventCode: seeded.eventCode,
            name: 'Updated Name',
            ticketPrice: '55.25',
          });

        expect(res.status).toBe(200);
        expect(res.body.event).toMatchObject({
          id: seeded.id,
          eventCode: seeded.eventCode,
          name: 'Updated Name',
          ticketPrice: '55.25',
        });
      });

      it('returns 400 on empty payload or invalid UUID and 404 on missing event', async () => {
        const adminToken = await createTokenForRole(Role.ADMIN);
        const seeded = await seedEvent();

        const emptyRes = await request(app)
          .put(`/api/events/${seeded.id}`)
          .set('Authorization', `Bearer ${adminToken}`)
          .send({});
        expect(emptyRes.status).toBe(400);

        const badUuidRes = await request(app)
          .put('/api/events/bad-id')
          .set('Authorization', `Bearer ${adminToken}`)
          .send({ name: 'Valid' });
        expect(badUuidRes.status).toBe(400);

        const missingRes = await request(app)
          .put('/api/events/00000000-0000-4000-8000-000000000000')
          .set('Authorization', `Bearer ${adminToken}`)
          .send({ name: 'Valid' });
        expect(missingRes.status).toBe(404);
      });

      it('returns 409 when changing eventCode to one belonging to another event', async () => {
        const adminToken = await createTokenForRole(Role.ADMIN);
        const first = await seedEvent({ eventCode: `FIRST-${uniqueSuffix()}` });
        const second = await seedEvent({ eventCode: `SECOND-${uniqueSuffix()}` });

        const res = await request(app)
          .put(`/api/events/${second.id}`)
          .set('Authorization', `Bearer ${adminToken}`)
          .send({ eventCode: first.eventCode });

        expect(res.status).toBe(409);
      });
    });

    describe('DELETE /api/events/:id', () => {
      it('deletes an unbooked event and returns 404 on unknown UUID', async () => {
        const adminToken = await createTokenForRole(Role.ADMIN);
        const seeded = await seedEvent();

        const delRes = await request(app)
          .delete(`/api/events/${seeded.id}`)
          .set('Authorization', `Bearer ${adminToken}`);
        expect(delRes.status).toBe(200);

        const gone = await prisma.event.findUnique({ where: { id: seeded.id } });
        expect(gone).toBeNull();

        const missingRes = await request(app)
          .delete('/api/events/00000000-0000-4000-8000-000000000000')
          .set('Authorization', `Bearer ${adminToken}`);
        expect(missingRes.status).toBe(404);
      });

      it('returns 409 when deleting an event that has existing bookings', async () => {
        const adminToken = await createTokenForRole(Role.ADMIN);
        const user = await prisma.user.create({
          data: {
            name: 'Booker',
            email: `booker-${uniqueSuffix()}@example.com`,
            passwordHash: 'placeholder',
          },
        });
        createdUserIds.push(user.id);

        const seeded = await seedEvent({ seatsAvailable: 10, ticketPrice: '25.00' });
        const booking = await prisma.booking.create({
          data: {
            userId: user.id,
            eventId: seeded.id,
            tickets: 2,
            totalPrice: new Prisma.Decimal('50.00'),
          },
        });
        createdBookingIds.push(booking.id);

        const res = await request(app)
          .delete(`/api/events/${seeded.id}`)
          .set('Authorization', `Bearer ${adminToken}`);

        expect(res.status).toBe(409);
        const stillExists = await prisma.event.findUnique({ where: { id: seeded.id } });
        expect(stillExists).not.toBeNull();
      });
    });

    describe('POST /api/events/:id/add-seats', () => {
      it('atomically increments seatsAvailable across concurrent requests', async () => {
        const adminToken = await createTokenForRole(Role.ADMIN);
        const seeded = await seedEvent({ seatsAvailable: 10 });

        const [res1, res2] = await Promise.all([
          request(app)
            .post(`/api/events/${seeded.id}/add-seats`)
            .set('Authorization', `Bearer ${adminToken}`)
            .send({ seats: 5 }),
          request(app)
            .post(`/api/events/${seeded.id}/add-seats`)
            .set('Authorization', `Bearer ${adminToken}`)
            .send({ seats: 5 }),
        ]);

        expect(res1.status).toBe(200);
        expect(res2.status).toBe(200);

        const refreshed = await prisma.event.findUniqueOrThrow({
          where: { id: seeded.id },
        });
        expect(refreshed.seatsAvailable).toBe(20);
      });

      it('returns 400 for invalid seat counts and 404 for unknown event', async () => {
        const adminToken = await createTokenForRole(Role.ADMIN);
        const seeded = await seedEvent({ seatsAvailable: 10 });

        for (const badBody of [{ seats: 0 }, { seats: -3 }, { seats: 1.5 }, {}]) {
          const res = await request(app)
            .post(`/api/events/${seeded.id}/add-seats`)
            .set('Authorization', `Bearer ${adminToken}`)
            .send(badBody);
          expect(res.status).toBe(400);
        }

        const missingRes = await request(app)
          .post('/api/events/00000000-0000-4000-8000-000000000000/add-seats')
          .set('Authorization', `Bearer ${adminToken}`)
          .send({ seats: 5 });
        expect(missingRes.status).toBe(404);
      });
    });

    describe('description and imageUrl validation', () => {
      it('creates, updates, and clears optional description and imageUrl and rejects unsafe imageUrl schemes', async () => {
        const adminToken = await createTokenForRole(Role.ADMIN);

        const createRes = await request(app)
          .post('/api/events')
          .set('Authorization', `Bearer ${adminToken}`)
          .send({
            eventCode: `EVT-MEDIA-INT-${uniqueSuffix()}`,
            name: 'Media Integration Event',
            venue: 'Main Stage',
            category: 'concert',
            dateTime: '2027-07-01T19:00:00.000Z',
            ticketPrice: 40,
            seatsAvailable: 25,
            description: 'Live orchestra performance',
            imageUrl: '/uploads/events/poster-1.png',
          });

        expect(createRes.status).toBe(201);
        createdEventIds.push(createRes.body.event.id);
        expect(createRes.body.event.description).toBe('Live orchestra performance');
        expect(createRes.body.event.imageUrl).toBe('/uploads/events/poster-1.png');

        const invalidRes = await request(app)
          .put(`/api/events/${createRes.body.event.id}`)
          .set('Authorization', `Bearer ${adminToken}`)
          .send({ imageUrl: 'javascript:alert(1)' });

        expect(invalidRes.status).toBe(400);

        const dataUriRes = await request(app)
          .put(`/api/events/${createRes.body.event.id}`)
          .set('Authorization', `Bearer ${adminToken}`)
          .send({ imageUrl: 'data:image/png;base64,iVBORw0KGgo=' });

        expect(dataUriRes.status).toBe(400);

        const traversalRes = await request(app)
          .put(`/api/events/${createRes.body.event.id}`)
          .set('Authorization', `Bearer ${adminToken}`)
          .send({ imageUrl: '/uploads/events/../secret.png' });

        expect(traversalRes.status).toBe(400);

        const tooLongDescRes = await request(app)
          .put(`/api/events/${createRes.body.event.id}`)
          .set('Authorization', `Bearer ${adminToken}`)
          .send({ description: 'a'.repeat(1001) });

        expect(tooLongDescRes.status).toBe(400);

        const clearRes = await request(app)
          .put(`/api/events/${createRes.body.event.id}`)
          .set('Authorization', `Bearer ${adminToken}`)
          .send({ description: '', imageUrl: '' });

        expect(clearRes.status).toBe(200);
        expect(clearRes.body.event.description).toBeNull();
        expect(clearRes.body.event.imageUrl).toBeNull();
      });
    });
  });
});
