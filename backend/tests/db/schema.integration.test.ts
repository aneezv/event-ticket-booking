import 'dotenv/config';
import { Prisma } from '@prisma/client';
import { afterAll, afterEach, describe, expect, it } from 'vitest';
import { disconnectDb, prisma } from '../../src/config/db.js';

describe('Database schema constraints and transactional safety', () => {
  const createdBookingIds: string[] = [];
  const createdEventIds: string[] = [];
  const createdUserIds: string[] = [];

  const uniqueSuffix = (): string =>
    `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;

  const createTestUser = async (overrides?: { email?: string }) => {
    const user = await prisma.user.create({
      data: {
        name: 'Test User',
        email: overrides?.email ?? `user-${uniqueSuffix()}@example.com`,
        passwordHash: 'hashed-password-placeholder',
      },
    });
    createdUserIds.push(user.id);
    return user;
  };

  const createTestEvent = async (overrides?: {
    eventCode?: string;
    seatsAvailable?: number;
    ticketPrice?: string;
  }) => {
    const event = await prisma.event.create({
      data: {
        eventCode: overrides?.eventCode ?? `EVT-${uniqueSuffix()}`,
        name: 'Test Concert',
        venue: 'Main Arena',
        category: 'concert',
        dateTime: new Date(Date.now() + 86_400_000),
        ticketPrice: new Prisma.Decimal(overrides?.ticketPrice ?? '49.99'),
        seatsAvailable: overrides?.seatsAvailable ?? 10,
      },
    });
    createdEventIds.push(event.id);
    return event;
  };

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
    await disconnectDb();
  });

  it('rejects duplicate user email with unique constraint error', async () => {
    const email = `dup-${uniqueSuffix()}@example.com`;
    await createTestUser({ email });

    await expect(createTestUser({ email })).rejects.toMatchObject({
      code: 'P2002',
    });
  });

  it('rejects duplicate eventCode with unique constraint error', async () => {
    const eventCode = `CODE-${uniqueSuffix()}`;
    await createTestEvent({ eventCode });

    await expect(createTestEvent({ eventCode })).rejects.toMatchObject({
      code: 'P2002',
    });
  });

  it('prevents deleting an event that has existing bookings (onDelete: Restrict)', async () => {
    const user = await createTestUser();
    const event = await createTestEvent({ seatsAvailable: 5, ticketPrice: '25.00' });

    const booking = await prisma.booking.create({
      data: {
        userId: user.id,
        eventId: event.id,
        tickets: 2,
        totalPrice: new Prisma.Decimal('50.00'),
      },
    });
    createdBookingIds.push(booking.id);

    await expect(
      prisma.event.delete({ where: { id: event.id } }),
    ).rejects.toMatchObject({
      code: 'P2003',
    });
  });

  it('enforces PostgreSQL CHECK constraints on seatsAvailable, ticketPrice, tickets, and totalPrice', async () => {
    const user = await createTestUser();
    const event = await createTestEvent({ seatsAvailable: 5, ticketPrice: '20.00' });

    await expect(
      prisma.event.update({
        where: { id: event.id },
        data: { seatsAvailable: -1 },
      }),
    ).rejects.toThrow();

    await expect(
      prisma.event.update({
        where: { id: event.id },
        data: { ticketPrice: new Prisma.Decimal('-5.00') },
      }),
    ).rejects.toThrow();

    await expect(
      prisma.booking.create({
        data: {
          userId: user.id,
          eventId: event.id,
          tickets: 0,
          totalPrice: new Prisma.Decimal('0.00'),
        },
      }),
    ).rejects.toThrow();

    await expect(
      prisma.booking.create({
        data: {
          userId: user.id,
          eventId: event.id,
          tickets: 1,
          totalPrice: new Prisma.Decimal('-10.00'),
        },
      }),
    ).rejects.toThrow();
  });

  it('prevents overselling under concurrent booking transactions', async () => {
    const user1 = await createTestUser();
    const user2 = await createTestUser();
    const event = await createTestEvent({ seatsAvailable: 2, ticketPrice: '30.00' });

    const attemptBook = async (userId: string, tickets: number) => {
      return prisma.$transaction(async (tx) => {
        const updated = await tx.event.updateMany({
          where: { id: event.id, seatsAvailable: { gte: tickets } },
          data: { seatsAvailable: { decrement: tickets } },
        });

        if (updated.count === 0) {
          throw new Error('INSUFFICIENT_SEATS');
        }

        const booking = await tx.booking.create({
          data: {
            userId,
            eventId: event.id,
            tickets,
            totalPrice: event.ticketPrice.mul(tickets),
          },
        });
        createdBookingIds.push(booking.id);
        return booking;
      });
    };

    const results = await Promise.allSettled([
      attemptBook(user1.id, 2),
      attemptBook(user2.id, 2),
    ]);

    const fulfilled = results.filter((r) => r.status === 'fulfilled');
    const rejected = results.filter((r) => r.status === 'rejected');

    expect(fulfilled).toHaveLength(1);
    expect(rejected).toHaveLength(1);

    const refreshed = await prisma.event.findUniqueOrThrow({
      where: { id: event.id },
    });
    expect(refreshed.seatsAvailable).toBe(0);
  });
});
