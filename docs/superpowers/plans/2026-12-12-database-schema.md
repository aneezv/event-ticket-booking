# Database Schema Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Implement the PostgreSQL Prisma schema (`User`, `Event`, `Booking`), apply the initial migration with SQL `CHECK` constraints, and verify all database constraints and atomic seat concurrency against a live PostgreSQL instance.

**Architecture:** Use Prisma 7 (`prisma-client-js` + `@prisma/adapter-pg`) configured via `backend/prisma.config.ts` and `backend/src/config/db.ts`. Enforce referential integrity (`onDelete: Restrict`) and relational indexes in `backend/prisma/schema.prisma`, enforce non-negative/positive numeric invariants via PostgreSQL `CHECK` constraints in the initial migration SQL, and validate behavior with Vitest integration tests against real PostgreSQL.

**Tech Stack:** TypeScript 5.9 (strict), Prisma 7.10.1 (`@prisma/client`, `@prisma/adapter-pg`), PostgreSQL 17 (via Docker Compose), Vitest 5.1.2.

**Spec:** [2026-12-12-database-schema-design.md](../specs/2026-12-12-database-schema-design.md)

## Global Constraints

- Follow strict TypeScript (`strict: true`, no `any`, no `@ts-ignore`, `.js` extensions on relative ESM imports per `NodeNext`).
- Never read, print, commit, or modify `.env`.
- Never use SQLite `:memory:` or mock arrays — all database tests run against persistent PostgreSQL (`backend/docker-compose.yml`).
- Never run destructive database commands (`migrate:fresh`, `db:reset`, `DROP TABLE`).
- Follow TDD Red-Green-Refactor and include `Co-authored-by: Antigravity <AI@users.noreply.github.com>` after two blank lines on AI-assisted commits.

---

## File Structure

- `backend/prisma/schema.prisma` (Create): Authoritative Prisma 7 data model (`Role`, `BookingStatus`, `User`, `Event`, `Booking`).
- `backend/tests/db/schema.integration.test.ts` (Create): Integration tests covering unique constraints, `onDelete: Restrict`, SQL `CHECK` constraints, and concurrent booking atomicity.
- `backend/prisma/migrations/<timestamp>_init_schema/migration.sql` (Create via Prisma CLI + append `CHECK` constraints): Initial DDL migration applied to PostgreSQL.
- `backend/src/config/db.ts` (Existing — verified unchanged): Exports `prisma`, `connectDb`, `disconnectDb`.

---

### Task 1: Author `schema.prisma` and Generate Prisma Client

**Files:**
- Create: `backend/prisma/schema.prisma`
- Verify: `backend/src/config/db.ts`

**Interfaces:**
- Produces: Generated `@prisma/client` exports (`PrismaClient`, `Prisma`, `Role`, `BookingStatus`, `User`, `Event`, `Booking`) consumed by `backend/src/config/db.ts` and Task 2 tests.

- [ ] **Step 1: Confirm `db.ts` currently fails typecheck before `schema.prisma` exists**

Run from `backend/`:
```powershell
node .\node_modules\typescript\bin\tsc --noEmit
```
Expected: FAIL with `src/config/db.ts(2,10): error TS2305: Module '"@prisma/client"' has no exported member 'PrismaClient'.`

- [ ] **Step 2: Create `backend/prisma/schema.prisma`**

```prisma
generator client {
  provider = "prisma-client-js"
}

datasource db {
  provider = "postgresql"
}

enum Role {
  USER  @map("user")
  ADMIN @map("admin")
}

enum BookingStatus {
  CONFIRMED @map("confirmed")
  CANCELLED @map("cancelled")
}

model User {
  id           String    @id @default(uuid()) @db.Uuid
  name         String
  email        String    @unique
  passwordHash String    @map("password_hash")
  role         Role      @default(USER)
  createdAt    DateTime  @default(now()) @map("created_at")
  updatedAt    DateTime  @updatedAt @map("updated_at")
  bookings     Booking[]

  @@map("users")
}

model Event {
  id             String    @id @default(uuid()) @db.Uuid
  eventCode      String    @unique @map("event_code")
  name           String
  venue          String
  category       String
  dateTime       DateTime  @map("date_time")
  ticketPrice    Decimal   @map("ticket_price") @db.Decimal(10, 2)
  seatsAvailable Int       @map("seats_available")
  createdAt      DateTime  @default(now()) @map("created_at")
  updatedAt      DateTime  @updatedAt @map("updated_at")
  bookings       Booking[]

  @@index([category, dateTime])
  @@index([ticketPrice])
  @@map("events")
}

model Booking {
  id         String        @id @default(uuid()) @db.Uuid
  userId     String        @map("user_id") @db.Uuid
  eventId    String        @map("event_id") @db.Uuid
  tickets    Int
  totalPrice Decimal       @map("total_price") @db.Decimal(10, 2)
  status     BookingStatus @default(CONFIRMED)
  bookedAt   DateTime      @default(now()) @map("booked_at")
  updatedAt  DateTime      @updatedAt @map("updated_at")

  user  User  @relation(fields: [userId], references: [id], onDelete: Restrict)
  event Event @relation(fields: [eventId], references: [id], onDelete: Restrict)

  @@index([userId, bookedAt])
  @@index([eventId])
  @@map("bookings")
}
```

- [ ] **Step 3: Validate schema and generate Prisma Client**

Run from `backend/`:
```powershell
node .\node_modules\prisma\build\index.js validate
node .\node_modules\prisma\build\index.js generate
```
Expected:
- `The schema at prisma/schema.prisma is valid 🚀`
- `Generated Prisma Client (7.10.1)`

- [ ] **Step 4: Verify TypeScript compilation passes**

Run from `backend/`:
```powershell
node .\node_modules\typescript\bin\tsc --noEmit
```
Expected: PASS (exit code `0`, no output).

- [ ] **Step 5: Commit `schema.prisma` (and Prisma CLI alignment if uncommitted)**

```powershell
git add backend/prisma/schema.prisma backend/package.json backend/package-lock.json
git commit -m "feat(db): add Prisma schema for User, Event, and Booking" -m "" -m "Co-authored-by: Antigravity <AI@users.noreply.github.com>"
```

---

### Task 2: Write Failing Database Integrity Integration Tests (TDD Red)

**Files:**
- Create: `backend/tests/db/schema.integration.test.ts`

**Interfaces:**
- Consumes: `prisma`, `disconnectDb` from `../../src/config/db.js`, `Prisma` from `@prisma/client`.
- Produces: Executable Vitest integration suite verifying unique constraints, `onDelete: Restrict`, SQL `CHECK` constraints, and concurrent seat booking atomicity.

- [ ] **Step 1: Create `backend/tests/db/schema.integration.test.ts`**

```ts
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
```

- [ ] **Step 2: Run typecheck and verify the new test file compiles cleanly**

Run from `backend/`:
```powershell
node .\node_modules\typescript\bin\tsc --noEmit
```
Expected: PASS (exit code `0`).

- [ ] **Step 3: Run the integration test before applying the migration (TDD Red)**

Run from `backend/`:
```powershell
node .\node_modules\vitest\vitest.mjs run tests/db/schema.integration.test.ts
```
Expected: FAIL (tables `users` / `events` / `bookings` do not exist yet, or DB connection error if Postgres is not yet started).

- [ ] **Step 4: Commit the failing test**

```powershell
git add backend/tests/db/schema.integration.test.ts
git commit -m "test(db): add failing schema integrity and concurrency tests" -m "" -m "Co-authored-by: Antigravity <AI@users.noreply.github.com>"
```

---

### Task 3: Create and Apply Initial Migration with PostgreSQL `CHECK` Constraints (TDD Green)

**Files:**
- Create: `backend/prisma/migrations/<timestamp>_init_schema/migration.sql`

**Interfaces:**
- Consumes: `backend/prisma/schema.prisma`, `backend/docker-compose.yml`.
- Produces: Live PostgreSQL tables (`users`, `events`, `bookings`), enums (`Role`, `BookingStatus`), indexes, foreign keys (`ON DELETE RESTRICT`), and SQL `CHECK` constraints making all Task 2 tests pass.

- [ ] **Step 1: Ensure PostgreSQL is running**

Run from `backend/` (outside sandbox if Docker pipe is blocked in sandbox):
```powershell
docker compose up -d
docker ps --filter "name=event_booking_db"
```
Expected: `event_booking_db` status shows `(healthy)`.

- [ ] **Step 2: Generate the initial migration SQL without applying it yet**

Run from `backend/`:
```powershell
node .\node_modules\prisma\build\index.js migrate dev --create-only --name init_schema
```
Expected: Creates `backend/prisma/migrations/<timestamp>_init_schema/migration.sql`.

- [ ] **Step 3: Append the PostgreSQL `CHECK` constraints to the generated `migration.sql`**

Append to the end of `backend/prisma/migrations/<timestamp>_init_schema/migration.sql`:
```sql
ALTER TABLE "events"
  ADD CONSTRAINT "events_seats_available_non_negative" CHECK ("seats_available" >= 0),
  ADD CONSTRAINT "events_ticket_price_non_negative" CHECK ("ticket_price" >= 0);

ALTER TABLE "bookings"
  ADD CONSTRAINT "bookings_tickets_positive" CHECK ("tickets" >= 1),
  ADD CONSTRAINT "bookings_total_price_non_negative" CHECK ("total_price" >= 0);
```

- [ ] **Step 4: Apply the migration and verify migration status**

Run from `backend/`:
```powershell
node .\node_modules\prisma\build\index.js migrate dev
node .\node_modules\prisma\build\index.js migrate status
```
Expected: Migration applies cleanly and `migrate status` reports `Database schema is up to date!`.

- [ ] **Step 5: Run the integration tests and typechecker (TDD Green)**

Run from `backend/`:
```powershell
node .\node_modules\vitest\vitest.mjs run tests/db/schema.integration.test.ts
node .\node_modules\typescript\bin\tsc --noEmit
```
Expected: All 5 tests in `tests/db/schema.integration.test.ts` PASS, and `tsc --noEmit` exits `0`.

- [ ] **Step 6: Commit the migration**

```powershell
git add backend/prisma/migrations
git commit -m "feat(db): apply initial schema migration with check constraints" -m "" -m "Co-authored-by: Antigravity <AI@users.noreply.github.com>"
```
