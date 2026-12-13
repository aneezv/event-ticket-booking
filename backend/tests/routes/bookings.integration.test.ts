import 'dotenv/config';
import { BookingStatus, Prisma, Role } from '@prisma/client';
import request from 'supertest';
import { afterAll, afterEach, beforeAll, describe, expect, it } from 'vitest';
import app from '../../src/app.js';
import { disconnectDb, prisma } from '../../src/config/db.js';
import { signAuthToken } from '../../src/utils/jwt.js';

describe('Bookings API integration (/api/events/:id/book & /api/bookings)', () => {
  const createdBookingIds: string[] = [];
  const createdEventIds: string[] = [];
  const createdUserIds: string[] = [];

  const originalJwtSecret = process.env.JWT_SECRET;

  const uniqueSuffix = (): string =>
    `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;

  const createTestUser = async (role: Role = Role.USER) => {
    const suffix = uniqueSuffix();
    const user = await prisma.user.create({
      data: {
        name: `Booking User ${suffix}`,
        email: `booking-${suffix}@example.com`,
        passwordHash: 'hashed-password-placeholder',
        role,
      },
    });
    createdUserIds.push(user.id);
    const token = signAuthToken({
      userId: user.id,
      email: user.email,
      role: role === Role.ADMIN ? 'admin' : 'user',
    });
    return { user, token };
  };

  const createTestEvent = async (overrides: {
    dateTime?: Date;
    ticketPrice?: string;
    seatsAvailable?: number;
    imageUrl?: string | null;
  } = {}) => {
    const suffix = uniqueSuffix();
    const event = await prisma.event.create({
      data: {
        eventCode: `BK-EVT-${suffix}`,
        name: `Booking Concert ${suffix}`,
        venue: 'City Arena',
        category: 'concert',
        imageUrl: overrides.imageUrl ?? null,
        dateTime: overrides.dateTime ?? new Date(Date.now() + 86_400_000),
        ticketPrice: new Prisma.Decimal(overrides.ticketPrice ?? '29.99'),
        seatsAvailable: overrides.seatsAvailable ?? 10,
      },
    });
    createdEventIds.push(event.id);
    return event;
  };

  beforeAll(() => {
    process.env.JWT_SECRET ??= 'bookings-integration-secret-at-least-32-chars';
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

  describe('POST /api/events/:id/book', () => {
    it('returns 401 when unauthenticated', async () => {
      const event = await createTestEvent();
      const res = await request(app)
        .post(`/api/events/${event.id}/book`)
        .send({ tickets: 1 });
      expect(res.status).toBe(401);
    });

    it('books tickets atomically, persists Decimal totalPrice, and deducts seatsAvailable', async () => {
      const { user, token } = await createTestUser();
      const event = await createTestEvent({
        ticketPrice: '29.99',
        seatsAvailable: 10,
      });

      const res = await request(app)
        .post(`/api/events/${event.id}/book`)
        .set('Authorization', `Bearer ${token}`)
        .send({ tickets: 3 });

      expect(res.status).toBe(201);
      expect(res.body.booking).toMatchObject({
        id: expect.any(String),
        userId: user.id,
        eventId: event.id,
        tickets: 3,
        totalPrice: '89.97',
        status: 'confirmed',
      });
      createdBookingIds.push(res.body.booking.id);

      const refreshedEvent = await prisma.event.findUniqueOrThrow({
        where: { id: event.id },
      });
      expect(refreshedEvent.seatsAvailable).toBe(7);

      const storedBooking = await prisma.booking.findUniqueOrThrow({
        where: { id: res.body.booking.id },
      });
      expect(storedBooking.totalPrice.toFixed(2)).toBe('89.97');
      expect(storedBooking.status).toBe(BookingStatus.CONFIRMED);
    });

    it.each([
      { label: 'zero tickets', body: { tickets: 0 } },
      { label: 'negative tickets', body: { tickets: -2 } },
      { label: 'fractional tickets', body: { tickets: 1.5 } },
      { label: 'missing tickets', body: {} },
    ])('returns 400 for $label without modifying seatsAvailable', async ({ body }) => {
      const { token } = await createTestUser();
      const event = await createTestEvent({ seatsAvailable: 8 });

      const res = await request(app)
        .post(`/api/events/${event.id}/book`)
        .set('Authorization', `Bearer ${token}`)
        .send(body);

      expect(res.status).toBe(400);
      const refreshed = await prisma.event.findUniqueOrThrow({
        where: { id: event.id },
      });
      expect(refreshed.seatsAvailable).toBe(8);
    });

    it('returns 400 for invalid event UUID or past event, and 404 for unknown event', async () => {
      const { token } = await createTestUser();
      const pastEvent = await createTestEvent({
        dateTime: new Date(Date.now() - 60_000),
        seatsAvailable: 5,
      });

      const badUuidRes = await request(app)
        .post('/api/events/not-a-uuid/book')
        .set('Authorization', `Bearer ${token}`)
        .send({ tickets: 1 });
      expect(badUuidRes.status).toBe(400);

      const pastRes = await request(app)
        .post(`/api/events/${pastEvent.id}/book`)
        .set('Authorization', `Bearer ${token}`)
        .send({ tickets: 1 });
      expect(pastRes.status).toBe(400);

      const refreshedPast = await prisma.event.findUniqueOrThrow({
        where: { id: pastEvent.id },
      });
      expect(refreshedPast.seatsAvailable).toBe(5);

      const missingRes = await request(app)
        .post('/api/events/00000000-0000-4000-8000-000000000000/book')
        .set('Authorization', `Bearer ${token}`)
        .send({ tickets: 1 });
      expect(missingRes.status).toBe(404);
    });

    it('returns 409 when requested tickets exceed seatsAvailable without modifying seats', async () => {
      const { token } = await createTestUser();
      const event = await createTestEvent({ seatsAvailable: 2 });

      const res = await request(app)
        .post(`/api/events/${event.id}/book`)
        .set('Authorization', `Bearer ${token}`)
        .send({ tickets: 3 });

      expect(res.status).toBe(409);
      const refreshed = await prisma.event.findUniqueOrThrow({
        where: { id: event.id },
      });
      expect(refreshed.seatsAvailable).toBe(2);
    });

    it('prevents overselling under concurrent HTTP booking requests', async () => {
      const user1 = await createTestUser();
      const user2 = await createTestUser();
      const event = await createTestEvent({ seatsAvailable: 2, ticketPrice: '40.00' });

      const [res1, res2] = await Promise.all([
        request(app)
          .post(`/api/events/${event.id}/book`)
          .set('Authorization', `Bearer ${user1.token}`)
          .send({ tickets: 2 }),
        request(app)
          .post(`/api/events/${event.id}/book`)
          .set('Authorization', `Bearer ${user2.token}`)
          .send({ tickets: 2 }),
      ]);

      const statuses = [res1.status, res2.status].sort();
      expect(statuses).toEqual([201, 409]);

      for (const res of [res1, res2]) {
        if (res.status === 201) {
          createdBookingIds.push(res.body.booking.id);
        }
      }

      const refreshed = await prisma.event.findUniqueOrThrow({
        where: { id: event.id },
      });
      expect(refreshed.seatsAvailable).toBe(0);
    });
  });

  describe('GET /api/bookings/me', () => {
    it('returns 401 when unauthenticated', async () => {
      const res = await request(app).get('/api/bookings/me');
      expect(res.status).toBe(401);
    });

    it('returns only the authenticated user bookings with event details ordered newest first', async () => {
      const owner = await createTestUser();
      const other = await createTestUser();
      const eventA = await createTestEvent({ ticketPrice: '15.00', seatsAvailable: 10 });
      const eventB = await createTestEvent({
        ticketPrice: '25.00',
        seatsAvailable: 10,
        imageUrl: '/uploads/events/booked-poster.png',
      });

      const firstRes = await request(app)
        .post(`/api/events/${eventA.id}/book`)
        .set('Authorization', `Bearer ${owner.token}`)
        .send({ tickets: 1 });
      expect(firstRes.status).toBe(201);
      createdBookingIds.push(firstRes.body.booking.id);

      const secondRes = await request(app)
        .post(`/api/events/${eventB.id}/book`)
        .set('Authorization', `Bearer ${owner.token}`)
        .send({ tickets: 2 });
      expect(secondRes.status).toBe(201);
      createdBookingIds.push(secondRes.body.booking.id);

      const otherRes = await request(app)
        .post(`/api/events/${eventA.id}/book`)
        .set('Authorization', `Bearer ${other.token}`)
        .send({ tickets: 1 });
      expect(otherRes.status).toBe(201);
      createdBookingIds.push(otherRes.body.booking.id);

      const meRes = await request(app)
        .get('/api/bookings/me')
        .set('Authorization', `Bearer ${owner.token}`);

      expect(meRes.status).toBe(200);
      expect(meRes.body.bookings).toHaveLength(2);
      expect(meRes.body.bookings[0].id).toBe(secondRes.body.booking.id);
      expect(meRes.body.bookings[1].id).toBe(firstRes.body.booking.id);
      expect(meRes.body.bookings[0].event).toMatchObject({
        id: eventB.id,
        eventCode: eventB.eventCode,
        name: eventB.name,
        ticketPrice: '25.00',
        imageUrl: '/uploads/events/booked-poster.png',
      });
      expect(meRes.body.bookings[1].event.imageUrl).toBeNull();
    });
  });

  describe('POST /api/bookings/:id/cancel', () => {
    it('returns 401 when unauthenticated', async () => {
      const res = await request(app).post(
        '/api/bookings/00000000-0000-4000-8000-000000000000/cancel',
      );
      expect(res.status).toBe(401);
    });

    it('cancels confirmed booking, returns tickets to event, and rejects double-cancel with 409', async () => {
      const { token } = await createTestUser();
      const event = await createTestEvent({ seatsAvailable: 10, ticketPrice: '20.00' });

      const bookRes = await request(app)
        .post(`/api/events/${event.id}/book`)
        .set('Authorization', `Bearer ${token}`)
        .send({ tickets: 4 });
      expect(bookRes.status).toBe(201);
      const bookingId = bookRes.body.booking.id as string;
      createdBookingIds.push(bookingId);

      const cancelRes = await request(app)
        .post(`/api/bookings/${bookingId}/cancel`)
        .set('Authorization', `Bearer ${token}`);

      expect(cancelRes.status).toBe(200);
      expect(cancelRes.body.booking).toMatchObject({
        id: bookingId,
        status: 'cancelled',
        tickets: 4,
      });

      const refreshedEvent = await prisma.event.findUniqueOrThrow({
        where: { id: event.id },
      });
      expect(refreshedEvent.seatsAvailable).toBe(10);

      const doubleCancelRes = await request(app)
        .post(`/api/bookings/${bookingId}/cancel`)
        .set('Authorization', `Bearer ${token}`);
      expect(doubleCancelRes.status).toBe(409);

      const afterDoubleCancel = await prisma.event.findUniqueOrThrow({
        where: { id: event.id },
      });
      expect(afterDoubleCancel.seatsAvailable).toBe(10);
    });

    it('returns 403 when another user attempts to cancel a booking', async () => {
      const owner = await createTestUser();
      const attacker = await createTestUser();
      const event = await createTestEvent({ seatsAvailable: 5 });

      const bookRes = await request(app)
        .post(`/api/events/${event.id}/book`)
        .set('Authorization', `Bearer ${owner.token}`)
        .send({ tickets: 2 });
      expect(bookRes.status).toBe(201);
      const bookingId = bookRes.body.booking.id as string;
      createdBookingIds.push(bookingId);

      const forbidRes = await request(app)
        .post(`/api/bookings/${bookingId}/cancel`)
        .set('Authorization', `Bearer ${attacker.token}`);
      expect(forbidRes.status).toBe(403);

      const stored = await prisma.booking.findUniqueOrThrow({
        where: { id: bookingId },
      });
      expect(stored.status).toBe(BookingStatus.CONFIRMED);
    });

    it('returns 400 for invalid booking UUID or past event, and 404 for unknown booking', async () => {
      const { user, token } = await createTestUser();
      const pastEvent = await createTestEvent({
        dateTime: new Date(Date.now() - 60_000),
        seatsAvailable: 5,
      });
      const pastBooking = await prisma.booking.create({
        data: {
          userId: user.id,
          eventId: pastEvent.id,
          tickets: 2,
          totalPrice: new Prisma.Decimal('59.98'),
        },
      });
      createdBookingIds.push(pastBooking.id);

      const badUuidRes = await request(app)
        .post('/api/bookings/bad-id/cancel')
        .set('Authorization', `Bearer ${token}`);
      expect(badUuidRes.status).toBe(400);

      const pastCancelRes = await request(app)
        .post(`/api/bookings/${pastBooking.id}/cancel`)
        .set('Authorization', `Bearer ${token}`);
      expect(pastCancelRes.status).toBe(400);

      const missingRes = await request(app)
        .post('/api/bookings/00000000-0000-4000-8000-000000000000/cancel')
        .set('Authorization', `Bearer ${token}`);
      expect(missingRes.status).toBe(404);
    });

    it('restores seats only once under concurrent cancel requests', async () => {
      const { token } = await createTestUser();
      const event = await createTestEvent({ seatsAvailable: 6 });

      const bookRes = await request(app)
        .post(`/api/events/${event.id}/book`)
        .set('Authorization', `Bearer ${token}`)
        .send({ tickets: 4 });
      expect(bookRes.status).toBe(201);
      const bookingId = bookRes.body.booking.id as string;
      createdBookingIds.push(bookingId);

      const [res1, res2] = await Promise.all([
        request(app)
          .post(`/api/bookings/${bookingId}/cancel`)
          .set('Authorization', `Bearer ${token}`),
        request(app)
          .post(`/api/bookings/${bookingId}/cancel`)
          .set('Authorization', `Bearer ${token}`),
      ]);

      expect([res1.status, res2.status].sort()).toEqual([200, 409]);

      const refreshedEvent = await prisma.event.findUniqueOrThrow({
        where: { id: event.id },
      });
      expect(refreshedEvent.seatsAvailable).toBe(6);
    });
  });
});
