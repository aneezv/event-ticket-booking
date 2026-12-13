import 'dotenv/config';
import { Role } from '@prisma/client';
import bcrypt from 'bcrypt';
import { afterAll, describe, expect, it } from 'vitest';
import { seedDatabase } from '../../prisma/seed.js';
import { disconnectDb, prisma } from '../../src/config/db.js';

describe('Database seed script (seedDatabase)', () => {
  const uniqueSuffix = `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
  const adminEmail = `seed-admin-${uniqueSuffix}@example.com`;
  const userEmail = `seed-user-${uniqueSuffix}@example.com`;
  const eventCodePrefix = `EVT-TSEED-${uniqueSuffix.toUpperCase()}`;

  afterAll(async () => {
    await prisma.event.deleteMany({
      where: { eventCode: { startsWith: eventCodePrefix } },
    });
    await prisma.user.deleteMany({
      where: { email: { in: [adminEmail, userEmail] } },
    });
    await disconnectDb();
  });

  it('creates admin and demo user with bcrypt-hashed passwords, seeds multi-category events, and is idempotent', async () => {
    await seedDatabase(prisma, {
      adminEmail,
      adminPassword: 'AdminSeedPassword123!',
      userEmail,
      userPassword: 'UserSeedPassword123!',
      eventCodePrefix,
    });

    const adminUser = await prisma.user.findUnique({
      where: { email: adminEmail },
    });
    const demoUser = await prisma.user.findUnique({
      where: { email: userEmail },
    });

    expect(adminUser).not.toBeNull();
    expect(adminUser?.role).toBe(Role.ADMIN);
    expect(
      await bcrypt.compare(
        'AdminSeedPassword123!',
        adminUser?.passwordHash ?? '',
      ),
    ).toBe(true);

    expect(demoUser).not.toBeNull();
    expect(demoUser?.role).toBe(Role.USER);
    expect(
      await bcrypt.compare('UserSeedPassword123!', demoUser?.passwordHash ?? ''),
    ).toBe(true);

    const seededEvents = await prisma.event.findMany({
      where: { eventCode: { startsWith: eventCodePrefix } },
      orderBy: { eventCode: 'asc' },
    });

    expect(seededEvents).toHaveLength(5);
    expect(seededEvents.some((e) => e.seatsAvailable === 0)).toBe(true);
    expect(seededEvents.some((e) => e.seatsAvailable > 0)).toBe(true);
    expect(
      seededEvents.every(
        (e) => typeof e.description === 'string' && e.description.length > 0,
      ),
    ).toBe(true);
    expect(
      seededEvents.every((e) => Number(e.ticketPrice) >= 500),
    ).toBe(true);
    expect(
      seededEvents.every(
        (e) =>
          typeof e.imageUrl === 'string' && /^https?:\/\//.test(e.imageUrl),
      ),
    ).toBe(true);
    expect(new Set(seededEvents.map((e) => e.imageUrl)).size).toBe(5);

    // Re-running seedDatabase should succeed idempotently without duplicating rows
    await seedDatabase(prisma, {
      adminEmail,
      adminPassword: 'AdminSeedPassword123!',
      userEmail,
      userPassword: 'UserSeedPassword123!',
      eventCodePrefix,
    });

    const eventsAfterSecondRun = await prisma.event.findMany({
      where: { eventCode: { startsWith: eventCodePrefix } },
    });
    expect(eventsAfterSecondRun).toHaveLength(5);
  });
});
