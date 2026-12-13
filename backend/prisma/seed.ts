import 'dotenv/config';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { Prisma, PrismaClient, Role } from '@prisma/client';
import bcrypt from 'bcrypt';
import { disconnectDb, prisma } from '../src/config/db.js';

const BCRYPT_SALT_ROUNDS = 10;

export interface SeedOptions {
  adminEmail?: string;
  adminPassword?: string;
  userEmail?: string;
  userPassword?: string;
  eventCodePrefix?: string;
}

interface SeedEventTemplate {
  suffix: string;
  name: string;
  venue: string;
  category: string;
  dateTime: Date;
  ticketPrice: string;
  seatsAvailable: number;
  description: string;
}

const SAMPLE_EVENTS: SeedEventTemplate[] = [
  {
    suffix: '001',
    name: 'Golden Hour Festival',
    venue: 'Rooftop, New York',
    category: 'concert',
    dateTime: new Date('2027-05-16T21:00:00.000Z'),
    ticketPrice: '799.00',
    seatsAvailable: 14,
    description:
      'An open-air sunset showcase featuring live indie sets, craft refreshments, and panoramic skyline views.',
  },
  {
    suffix: '002',
    name: 'Spring Design Summit',
    venue: 'Pier 27, San Francisco',
    category: 'conference',
    dateTime: new Date('2027-06-10T16:00:00.000Z'),
    ticketPrice: '2499.00',
    seatsAvailable: 60,
    description:
      'A full-day gathering of product designers, architects, and creative directors exploring tactile interfaces and typography.',
  },
  {
    suffix: '003',
    name: 'City Stadium Derby',
    venue: 'Metropolitan Arena, Chicago',
    category: 'sports',
    dateTime: new Date('2027-07-04T19:30:00.000Z'),
    ticketPrice: '1499.00',
    seatsAvailable: 120,
    description:
      'Rival clubs collide under the floodlights in an electric mid-summer championship fixture with reserved bowl seating.',
  },
  {
    suffix: '004',
    name: 'Midnight Symphony Gala',
    venue: 'Civic Theatre, Boston',
    category: 'theatre',
    dateTime: new Date('2027-08-22T20:00:00.000Z'),
    ticketPrice: '1999.00',
    seatsAvailable: 0,
    description:
      'An intimate black-tie chamber orchestra performance of modern nocturnal works in Boston’s historic Civic Theatre.',
  },
  {
    suffix: '005',
    name: 'Indie Horizon Nights',
    venue: 'The Echo Hall, Austin',
    category: 'concert',
    dateTime: new Date('2027-09-12T22:00:00.000Z'),
    ticketPrice: '1199.00',
    seatsAvailable: 40,
    description:
      'Late-evening double bill pairing emerging Austin synth-pop acts with analog visual projections.',
  },
];

function buildRandomSeedImageUrl(category: string, suffix: string): string {
  const randomToken = Math.random().toString(36).slice(2, 8);
  return `https://picsum.photos/seed/${category}-${suffix}-${randomToken}/960/640`;
}

/**
 * Seeds default admin/demo user accounts and sample events idempotently.
 */
export async function seedDatabase(
  client: PrismaClient,
  options: SeedOptions = {},
): Promise<{ adminEmail: string; userEmail: string; eventCount: number }> {
  const adminEmail = (
    options.adminEmail ??
    process.env.SEED_ADMIN_EMAIL ??
    'admin@eventpass.dev'
  )
    .trim()
    .toLowerCase();
  const adminPassword =
    options.adminPassword ?? process.env.SEED_ADMIN_PASSWORD ?? 'Admin1234!';

  const userEmail = (
    options.userEmail ??
    process.env.SEED_USER_EMAIL ??
    'alex@eventpass.dev'
  )
    .trim()
    .toLowerCase();
  const userPassword =
    options.userPassword ?? process.env.SEED_USER_PASSWORD ?? 'User1234!';

  const eventCodePrefix = options.eventCodePrefix ?? 'EVT-SEED-';

  const [adminPasswordHash, userPasswordHash] = await Promise.all([
    bcrypt.hash(adminPassword, BCRYPT_SALT_ROUNDS),
    bcrypt.hash(userPassword, BCRYPT_SALT_ROUNDS),
  ]);

  await client.user.upsert({
    where: { email: adminEmail },
    update: {
      name: 'Prestiva Admin',
      passwordHash: adminPasswordHash,
      role: Role.ADMIN,
    },
    create: {
      name: 'Prestiva Admin',
      email: adminEmail,
      passwordHash: adminPasswordHash,
      role: Role.ADMIN,
    },
  });

  await client.user.upsert({
    where: { email: userEmail },
    update: {
      name: 'Alex Harry',
      passwordHash: userPasswordHash,
      role: Role.USER,
    },
    create: {
      name: 'Alex Harry',
      email: userEmail,
      passwordHash: userPasswordHash,
      role: Role.USER,
    },
  });

  for (const item of SAMPLE_EVENTS) {
    const eventCode = `${eventCodePrefix}${item.suffix}`;
    const randomImageUrl = buildRandomSeedImageUrl(item.category, item.suffix);
    await client.event.upsert({
      where: { eventCode },
      update: {
        name: item.name,
        venue: item.venue,
        category: item.category,
        dateTime: item.dateTime,
        ticketPrice: new Prisma.Decimal(item.ticketPrice),
        seatsAvailable: item.seatsAvailable,
        description: item.description,
        imageUrl: randomImageUrl,
      },
      create: {
        eventCode,
        name: item.name,
        venue: item.venue,
        category: item.category,
        dateTime: item.dateTime,
        ticketPrice: new Prisma.Decimal(item.ticketPrice),
        seatsAvailable: item.seatsAvailable,
        description: item.description,
        imageUrl: randomImageUrl,
      },
    });
  }

  return {
    adminEmail,
    userEmail,
    eventCount: SAMPLE_EVENTS.length,
  };
}

const isMainEntry =
  process.argv[1] !== undefined &&
  path.resolve(process.argv[1]) === path.resolve(fileURLToPath(import.meta.url));

if (isMainEntry) {
  seedDatabase(prisma)
    .then((summary) => {
      console.info(
        `Seeded admin (${summary.adminEmail}), demo user (${summary.userEmail}), and ${summary.eventCount} events.`,
      );
    })
    .catch((error: unknown) => {
      console.error('Failed to seed database:', error);
      process.exitCode = 1;
    })
    .finally(async () => {
      await disconnectDb();
    });
}
