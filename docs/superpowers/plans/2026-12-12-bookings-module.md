# Bookings Module Test & Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Design and implement a comprehensive, strict-TDD test suite (unit tests for `BookingService` and HTTP + PostgreSQL integration tests including concurrency safety) and minimal production code for booking event tickets, listing a user's bookings, and cancelling bookings.

**Architecture:** Mirror the Auth and Events modules' SOLID layering:
1. **Transactional Repository + Service Layer:** `PrismaBookingRepository` exposes `runInTransaction(fn)` wrapping `prisma.$transaction` and `findByUserIdWithEvent(userId)`. `BookingService` enforces every domain rule (`tickets >= 1` integer, upcoming event check, conditional atomic seat decrement, exact `Prisma.Decimal` `totalPrice`, owner-only cancellation before `dateTime`, no double-cancellation, atomic seat restoration).
2. **Controller + Routes:** `booking.controller.ts` validates boundary params/bodies with `parseUuidParam` and `parseWithSchema` from `backend/src/utils/validation.ts` and reads `req.user.userId` from `authenticate`.
   - `POST /api/events/:id/book` mounts on `backend/src/routes/event.routes.ts` (protected by `authenticate`).
   - `GET /api/bookings/me` and `POST /api/bookings/:id/cancel` mount on `backend/src/routes/booking.routes.ts` under `/api/bookings` in `backend/src/app.ts` (protected by `authenticate`).

**Tech Stack:** TypeScript 5.9 (`NodeNext`, `strict: true`), Express 5, Prisma 7 (`@prisma/client` + `@prisma/adapter-pg`), PostgreSQL 17, Zod 4, Vitest 5, Supertest 7.

**Spec / Rules:** `AGENTS.md` (Section 4 Domain & Business Rules, Section 5 TDD Workflow, Section 6 Guardrails) and `docs/superpowers/specs/2026-12-12-database-schema-design.md`.

## Global Constraints

- Follow strict TypeScript (`strict: true`, no `any`, no `@ts-ignore`, `.js` extensions on all relative ESM imports per `NodeNext`).
- Never install new third-party packages without asking for confirmation first (none needed for Bookings).
- Never read, print, commit, or modify `.env`.
- Never use SQLite `:memory:` or mock arrays for integration tests — run HTTP and concurrency tests against persistent PostgreSQL.
- Follow strict Red -> Green -> Refactor with **separate commits**: commit failing tests (`test(bookings): ...`) after verifying RED, then commit minimal implementation (`feat(bookings): ...`) after verifying GREEN.
- Include **two blank lines** before `Co-authored-by: Antigravity <AI@users.noreply.github.com>` on every AI-assisted commit (UTF-8 no-BOM + `git commit --cleanup=verbatim -F <file>`).

---

## Test Matrix (Break-Oriented Design)

| Layer | File | Test Case | Production Break Caught |
|-------|------|-----------|-------------------------|
| Service (Unit) | `tests/services/booking.service.test.ts` | `bookTickets` validates integer `tickets >= 1` (`400`), missing event (`404`), past/started event (`400`) without decrementing seats | Booking past events or fractional/zero tickets |
| Service (Unit) | `tests/services/booking.service.test.ts` | `bookTickets` throws `ConflictError` (`409`) when `decrementEventSeatsIfAvailable` returns `false` without creating booking | Overselling seats when `seatsAvailable < tickets` |
| Service (Unit) | `tests/services/booking.service.test.ts` | `bookTickets` computes exact `Prisma.Decimal` `totalPrice` (`ticketPrice * tickets`) and serializes `status: 'confirmed'` | Floating-point price drift or uppercase `CONFIRMED` status |
| Service (Unit) | `tests/services/booking.service.test.ts` | `getMyBookings` returns user's serialized bookings with summary `event` fields and lowercase `status` | Missing event summary or wrong decimal/status serialization |
| Service (Unit) | `tests/services/booking.service.test.ts` | `cancelBooking` throws `NotFoundError` (`404`), `ForbiddenError` (`403`) for non-owner, `ConflictError` (`409`) if already cancelled, `BadRequestError` (`400`) if event started/passed | Allowing others to cancel, double-refunding, or cancelling past events |
| Service (Unit) | `tests/services/booking.service.test.ts` | `cancelBooking` throws `ConflictError` (`409`) without incrementing seats if atomic status flip returns `false`, and restores exact `tickets` on success | Race-condition double seat restoration |
| HTTP Integration | `tests/routes/bookings.integration.test.ts` | `POST /api/events/:id/book` returns `401` unauthenticated, `400` invalid UUID / bad `tickets` / past event, `404` missing event, `409` when `tickets > seatsAvailable` without changing DB seats | Missing auth/validation, booking past events, or mutating seats on failed request |
| HTTP Integration | `tests/routes/bookings.integration.test.ts` | `POST /api/events/:id/book` persists `Booking` in PostgreSQL (`201`), deducts `seatsAvailable`, and prevents overselling under concurrent `Promise.allSettled` bookings | Non-atomic seat check causing oversell under concurrency |
| HTTP Integration | `tests/routes/bookings.integration.test.ts` | `GET /api/bookings/me` requires JWT (`401`), isolates bookings to authenticated user, orders by `bookedAt` desc, and includes `event` metadata | Cross-user data leak or missing event metadata |
| HTTP Integration | `tests/routes/bookings.integration.test.ts` | `POST /api/bookings/:id/cancel` enforces `401` unauthenticated, `400` invalid UUID / past event, `403` non-owner, `404` missing booking, `409` double-cancel | Unauthorized cancel, cancelling past events, or double-cancel |
| HTTP Integration | `tests/routes/bookings.integration.test.ts` | `POST /api/bookings/:id/cancel` marks `CANCELLED` (`200`), restores `seatsAvailable` in PostgreSQL, and prevents double-refund under concurrent `Promise.allSettled` cancels | Failing to return seats or double-incrementing seats under concurrency |

---

## File Structure

### Test Files (Create / Extend)
- `backend/tests/services/booking.service.test.ts` — Unit tests for `BookingService`.
- `backend/tests/routes/bookings.integration.test.ts` — End-to-end Supertest + PostgreSQL integration & concurrency tests for booking and cancellation endpoints.

### Production Files (Create / Modify)
- `backend/src/types/booking.types.ts` (Create) — `BookingStatusDto`, `PublicBooking`, `BookingEventSummary`, `PublicBookingWithEvent`, `BookingWithEvent`.
- `backend/src/repositories/booking.repository.ts` (Create) — `BookingTransactionContext`, `BookingRepository`, `PrismaBookingRepository`.
- `backend/src/services/booking.service.ts` (Create) — `BookingService` (`bookTickets`, `getMyBookings`, `cancelBooking`).
- `backend/src/controllers/booking.controller.ts` (Create) — Zod validation + thin handlers (`bookTicketsHandler`, `getMyBookingsHandler`, `cancelBookingHandler`).
- `backend/src/routes/booking.routes.ts` (Create) — `GET /me`, `POST /:id/cancel` protected by `authenticate`.
- `backend/src/routes/event.routes.ts` (Modify) — Add `POST /:id/book` protected by `authenticate`.
- `backend/src/app.ts` (Modify) — Mount `app.use('/api/bookings', bookingRouter)` before the 404 handler.

---

### Task 1: `BookingService` Unit Tests & Core Repository/Service Layer (RED -> GREEN)

**Files:**
- Test (Create in Step 1 — RED): `backend/tests/services/booking.service.test.ts`
- Create (Step 3 — GREEN): `backend/src/types/booking.types.ts`, `backend/src/repositories/booking.repository.ts`, `backend/src/services/booking.service.ts`

**Interfaces:**
- `BookingTransactionContext`:
  - `findEventById(eventId: string): Promise<Event | null>`
  - `decrementEventSeatsIfAvailable(eventId: string, tickets: number): Promise<boolean>`
  - `createBooking(data: { userId: string; eventId: string; tickets: number; totalPrice: Prisma.Decimal }): Promise<Booking>`
  - `findBookingWithEventById(bookingId: string): Promise<BookingWithEvent | null>`
  - `markBookingCancelledIfConfirmed(bookingId: string): Promise<boolean>`
  - `incrementEventSeats(eventId: string, seats: number): Promise<void>`
  - `findBookingById(bookingId: string): Promise<Booking | null>`
- `BookingRepository`:
  - `runInTransaction<T>(fn: (tx: BookingTransactionContext) => Promise<T>): Promise<T>`
  - `findByUserIdWithEvent(userId: string): Promise<BookingWithEvent[]>`
- `BookingService`:
  - `constructor(bookingRepository: BookingRepository)`
  - `bookTickets(userId: string, eventId: string, tickets: number): Promise<PublicBooking>`
  - `getMyBookings(userId: string): Promise<PublicBookingWithEvent[]>`
  - `cancelBooking(userId: string, bookingId: string): Promise<PublicBooking>`

- [ ] **Step 1: Write failing unit tests in `backend/tests/services/booking.service.test.ts` (RED)**

```typescript
import { Booking, BookingStatus, Event, Prisma } from '@prisma/client';
import { describe, expect, it, vi } from 'vitest';
import {
  BadRequestError,
  ConflictError,
  ForbiddenError,
  NotFoundError,
} from '../../src/errors/app-error.js';
import type {
  BookingRepository,
  BookingTransactionContext,
} from '../../src/repositories/booking.repository.js';
import { BookingService } from '../../src/services/booking.service.js';
import type { BookingWithEvent } from '../../src/types/booking.types.js';

const FUTURE_DATE = new Date('2028-05-01T18:00:00.000Z');
const PAST_DATE = new Date('2020-01-01T18:00:00.000Z');

const USER_ID = '11111111-1111-4111-8111-111111111111';
const OTHER_USER_ID = '22222222-2222-4222-8222-222222222222';
const EVENT_ID = '33333333-3333-4333-8333-333333333333';
const BOOKING_ID = '44444444-4444-4444-8444-444444444444';

const buildEvent = (overrides: Partial<Event> = {}): Event => ({
  id: EVENT_ID,
  eventCode: 'EVT-2028',
  name: 'Symphony Night',
  venue: 'Grand Hall',
  category: 'concert',
  dateTime: FUTURE_DATE,
  ticketPrice: new Prisma.Decimal('19.99'),
  seatsAvailable: 10,
  createdAt: new Date('2026-12-12T00:00:00.000Z'),
  updatedAt: new Date('2026-12-12T00:00:00.000Z'),
  ...overrides,
});

const buildBooking = (overrides: Partial<Booking> = {}): Booking => ({
  id: BOOKING_ID,
  userId: USER_ID,
  eventId: EVENT_ID,
  tickets: 3,
  totalPrice: new Prisma.Decimal('59.97'),
  status: BookingStatus.CONFIRMED,
  bookedAt: new Date('2026-12-12T10:00:00.000Z'),
  updatedAt: new Date('2026-12-12T10:00:00.000Z'),
  ...overrides,
});

const buildBookingWithEvent = (
  bookingOverrides: Partial<Booking> = {},
  eventOverrides: Partial<Event> = {},
): BookingWithEvent => ({
  ...buildBooking(bookingOverrides),
  event: buildEvent(eventOverrides),
});

const createMockRepo = (
  txOverrides: Partial<BookingTransactionContext> = {},
  repoOverrides: Partial<BookingRepository> = {},
): { repo: BookingRepository; tx: BookingTransactionContext } => {
  const tx: BookingTransactionContext = {
    findEventById: vi.fn().mockResolvedValue(null),
    decrementEventSeatsIfAvailable: vi.fn().mockResolvedValue(false),
    createBooking: vi.fn(),
    findBookingWithEventById: vi.fn().mockResolvedValue(null),
    markBookingCancelledIfConfirmed: vi.fn().mockResolvedValue(false),
    incrementEventSeats: vi.fn().mockResolvedValue(undefined),
    findBookingById: vi.fn().mockResolvedValue(null),
    ...txOverrides,
  };

  const repo: BookingRepository = {
    runInTransaction: vi.fn(async (fn) => fn(tx)),
    findByUserIdWithEvent: vi.fn().mockResolvedValue([]),
    ...repoOverrides,
  };

  return { repo, tx };
};

describe('BookingService', () => {
  describe('bookTickets', () => {
    it('rejects zero, negative, or non-integer ticket counts with BadRequestError', async () => {
      const { repo } = createMockRepo();
      const service = new BookingService(repo);

      for (const badCount of [0, -2, 1.5]) {
        await expect(
          service.bookTickets(USER_ID, EVENT_ID, badCount),
        ).rejects.toBeInstanceOf(BadRequestError);
      }
      expect(repo.runInTransaction).not.toHaveBeenCalled();
    });

    it('throws NotFoundError when event does not exist', async () => {
      const { repo, tx } = createMockRepo({
        findEventById: vi.fn().mockResolvedValue(null),
      });

      await expect(
        new BookingService(repo).bookTickets(USER_ID, EVENT_ID, 2),
      ).rejects.toBeInstanceOf(NotFoundError);

      expect(tx.decrementEventSeatsIfAvailable).not.toHaveBeenCalled();
    });

    it('throws BadRequestError when booking a past event without touching seats', async () => {
      const { repo, tx } = createMockRepo({
        findEventById: vi.fn().mockResolvedValue(buildEvent({ dateTime: PAST_DATE })),
      });

      await expect(
        new BookingService(repo).bookTickets(USER_ID, EVENT_ID, 2),
      ).rejects.toBeInstanceOf(BadRequestError);

      expect(tx.decrementEventSeatsIfAvailable).not.toHaveBeenCalled();
    });

    it('throws ConflictError when seats are insufficient without creating booking', async () => {
      const { repo, tx } = createMockRepo({
        findEventById: vi.fn().mockResolvedValue(buildEvent({ seatsAvailable: 2 })),
        decrementEventSeatsIfAvailable: vi.fn().mockResolvedValue(false),
      });

      await expect(
        new BookingService(repo).bookTickets(USER_ID, EVENT_ID, 5),
      ).rejects.toBeInstanceOf(ConflictError);

      expect(tx.createBooking).not.toHaveBeenCalled();
    });

    it('atomically deducts seats, computes exact Decimal totalPrice, and returns confirmed PublicBooking', async () => {
      const event = buildEvent({
        ticketPrice: new Prisma.Decimal('19.99'),
        seatsAvailable: 10,
      });
      const { repo, tx } = createMockRepo({
        findEventById: vi.fn().mockResolvedValue(event),
        decrementEventSeatsIfAvailable: vi.fn().mockResolvedValue(true),
        createBooking: vi.fn(async (data) =>
          buildBooking({
            userId: data.userId,
            eventId: data.eventId,
            tickets: data.tickets,
            totalPrice: data.totalPrice,
          }),
        ),
      });

      const booking = await new BookingService(repo).bookTickets(USER_ID, EVENT_ID, 3);

      expect(tx.decrementEventSeatsIfAvailable).toHaveBeenCalledWith(EVENT_ID, 3);
      expect(tx.createBooking).toHaveBeenCalledWith({
        userId: USER_ID,
        eventId: EVENT_ID,
        tickets: 3,
        totalPrice: new Prisma.Decimal('59.97'),
      });
      expect(booking).toEqual({
        id: BOOKING_ID,
        userId: USER_ID,
        eventId: EVENT_ID,
        tickets: 3,
        totalPrice: '59.97',
        status: 'confirmed',
        bookedAt: '2026-12-12T10:00:00.000Z',
        updatedAt: '2026-12-12T10:00:00.000Z',
      });
    });
  });

  describe('getMyBookings', () => {
    it('returns serialized bookings with event summary and lowercase status', async () => {
      const { repo } = createMockRepo(
        {},
        {
          findByUserIdWithEvent: vi
            .fn()
            .mockResolvedValue([
              buildBookingWithEvent({ status: BookingStatus.CANCELLED }),
            ]),
        },
      );

      const results = await new BookingService(repo).getMyBookings(USER_ID);

      expect(repo.findByUserIdWithEvent).toHaveBeenCalledWith(USER_ID);
      expect(results).toEqual([
        {
          id: BOOKING_ID,
          userId: USER_ID,
          eventId: EVENT_ID,
          tickets: 3,
          totalPrice: '59.97',
          status: 'cancelled',
          bookedAt: '2026-12-12T10:00:00.000Z',
          updatedAt: '2026-12-12T10:00:00.000Z',
          event: {
            id: EVENT_ID,
            eventCode: 'EVT-2028',
            name: 'Symphony Night',
            venue: 'Grand Hall',
            category: 'concert',
            dateTime: '2028-05-01T18:00:00.000Z',
            ticketPrice: '19.99',
          },
        },
      ]);
    });
  });

  describe('cancelBooking', () => {
    it('throws NotFoundError when booking does not exist', async () => {
      const { repo } = createMockRepo({
        findBookingWithEventById: vi.fn().mockResolvedValue(null),
      });

      await expect(
        new BookingService(repo).cancelBooking(USER_ID, BOOKING_ID),
      ).rejects.toBeInstanceOf(NotFoundError);
    });

    it('throws ForbiddenError when another user attempts to cancel the booking', async () => {
      const { repo, tx } = createMockRepo({
        findBookingWithEventById: vi
          .fn()
          .mockResolvedValue(buildBookingWithEvent({ userId: USER_ID })),
      });

      await expect(
        new BookingService(repo).cancelBooking(OTHER_USER_ID, BOOKING_ID),
      ).rejects.toBeInstanceOf(ForbiddenError);

      expect(tx.markBookingCancelledIfConfirmed).not.toHaveBeenCalled();
      expect(tx.incrementEventSeats).not.toHaveBeenCalled();
    });

    it('throws ConflictError when booking is already cancelled', async () => {
      const { repo, tx } = createMockRepo({
        findBookingWithEventById: vi
          .fn()
          .mockResolvedValue(
            buildBookingWithEvent({ status: BookingStatus.CANCELLED }),
          ),
      });

      await expect(
        new BookingService(repo).cancelBooking(USER_ID, BOOKING_ID),
      ).rejects.toBeInstanceOf(ConflictError);

      expect(tx.incrementEventSeats).not.toHaveBeenCalled();
    });

    it('throws BadRequestError when cancelling after event dateTime has passed', async () => {
      const { repo, tx } = createMockRepo({
        findBookingWithEventById: vi
          .fn()
          .mockResolvedValue(buildBookingWithEvent({}, { dateTime: PAST_DATE })),
      });

      await expect(
        new BookingService(repo).cancelBooking(USER_ID, BOOKING_ID),
      ).rejects.toBeInstanceOf(BadRequestError);

      expect(tx.markBookingCancelledIfConfirmed).not.toHaveBeenCalled();
      expect(tx.incrementEventSeats).not.toHaveBeenCalled();
    });

    it('throws ConflictError without restoring seats if atomic status transition fails', async () => {
      const { repo, tx } = createMockRepo({
        findBookingWithEventById: vi.fn().mockResolvedValue(buildBookingWithEvent()),
        markBookingCancelledIfConfirmed: vi.fn().mockResolvedValue(false),
      });

      await expect(
        new BookingService(repo).cancelBooking(USER_ID, BOOKING_ID),
      ).rejects.toBeInstanceOf(ConflictError);

      expect(tx.incrementEventSeats).not.toHaveBeenCalled();
    });

    it('marks booking cancelled, returns booked tickets to event, and returns cancelled PublicBooking', async () => {
      const cancelledRecord = buildBooking({ status: BookingStatus.CANCELLED });
      const { repo, tx } = createMockRepo({
        findBookingWithEventById: vi
          .fn()
          .mockResolvedValue(buildBookingWithEvent({ tickets: 4 })),
        markBookingCancelledIfConfirmed: vi.fn().mockResolvedValue(true),
        findBookingById: vi.fn().mockResolvedValue(cancelledRecord),
      });

      const result = await new BookingService(repo).cancelBooking(USER_ID, BOOKING_ID);

      expect(tx.markBookingCancelledIfConfirmed).toHaveBeenCalledWith(BOOKING_ID);
      expect(tx.incrementEventSeats).toHaveBeenCalledWith(EVENT_ID, 4);
      expect(result.status).toBe('cancelled');
    });
  });
});
```

- [ ] **Step 2: Run unit test to verify RED and commit failing test**

Run from `backend/`:
```powershell
node .\node_modules\vitest\vitest.mjs run tests/services/booking.service.test.ts
```
Expected: FAIL (`Cannot find module '../../src/repositories/booking.repository.js'`).

Commit failing test (`test(bookings): add failing unit tests for BookingService`) with two blank lines before `Co-authored-by: Antigravity <AI@users.noreply.github.com>`.

- [ ] **Step 3: Implement `booking.types.ts`, `booking.repository.ts`, and `booking.service.ts` (GREEN)**

Create `backend/src/types/booking.types.ts`:
```typescript
import { Booking, Event } from '@prisma/client';

export type BookingStatusDto = 'confirmed' | 'cancelled';

export interface PublicBooking {
  id: string;
  userId: string;
  eventId: string;
  tickets: number;
  totalPrice: string;
  status: BookingStatusDto;
  bookedAt: string;
  updatedAt: string;
}

export interface BookingEventSummary {
  id: string;
  eventCode: string;
  name: string;
  venue: string;
  category: string;
  dateTime: string;
  ticketPrice: string;
}

export interface PublicBookingWithEvent extends PublicBooking {
  event: BookingEventSummary;
}

export type BookingWithEvent = Booking & { event: Event };
```

Create `backend/src/repositories/booking.repository.ts`:
```typescript
import { Booking, BookingStatus, Event, Prisma } from '@prisma/client';
import { prisma } from '../config/db.js';
import type { BookingWithEvent } from '../types/booking.types.js';

export interface CreateBookingRepoData {
  userId: string;
  eventId: string;
  tickets: number;
  totalPrice: Prisma.Decimal;
}

export interface BookingTransactionContext {
  findEventById(eventId: string): Promise<Event | null>;
  decrementEventSeatsIfAvailable(
    eventId: string,
    tickets: number,
  ): Promise<boolean>;
  createBooking(data: CreateBookingRepoData): Promise<Booking>;
  findBookingWithEventById(bookingId: string): Promise<BookingWithEvent | null>;
  markBookingCancelledIfConfirmed(bookingId: string): Promise<boolean>;
  incrementEventSeats(eventId: string, seats: number): Promise<void>;
  findBookingById(bookingId: string): Promise<Booking | null>;
}

export interface BookingRepository {
  runInTransaction<T>(
    fn: (tx: BookingTransactionContext) => Promise<T>,
  ): Promise<T>;
  findByUserIdWithEvent(userId: string): Promise<BookingWithEvent[]>;
}

const createTxContext = (
  tx: Prisma.TransactionClient,
): BookingTransactionContext => ({
  findEventById: (eventId) =>
    tx.event.findUnique({ where: { id: eventId } }),

  decrementEventSeatsIfAvailable: async (eventId, tickets) => {
    const result = await tx.event.updateMany({
      where: { id: eventId, seatsAvailable: { gte: tickets } },
      data: { seatsAvailable: { decrement: tickets } },
    });
    return result.count > 0;
  },

  createBooking: (data) =>
    tx.booking.create({
      data: {
        userId: data.userId,
        eventId: data.eventId,
        tickets: data.tickets,
        totalPrice: data.totalPrice,
        status: BookingStatus.CONFIRMED,
      },
    }),

  findBookingWithEventById: (bookingId) =>
    tx.booking.findUnique({
      where: { id: bookingId },
      include: { event: true },
    }),

  markBookingCancelledIfConfirmed: async (bookingId) => {
    const result = await tx.booking.updateMany({
      where: { id: bookingId, status: BookingStatus.CONFIRMED },
      data: { status: BookingStatus.CANCELLED },
    });
    return result.count > 0;
  },

  incrementEventSeats: async (eventId, seats) => {
    await tx.event.update({
      where: { id: eventId },
      data: { seatsAvailable: { increment: seats } },
    });
  },

  findBookingById: (bookingId) =>
    tx.booking.findUnique({ where: { id: bookingId } }),
});

export class PrismaBookingRepository implements BookingRepository {
  async runInTransaction<T>(
    fn: (tx: BookingTransactionContext) => Promise<T>,
  ): Promise<T> {
    return prisma.$transaction((tx) => fn(createTxContext(tx)));
  }

  async findByUserIdWithEvent(userId: string): Promise<BookingWithEvent[]> {
    return prisma.booking.findMany({
      where: { userId },
      include: { event: true },
      orderBy: { bookedAt: 'desc' },
    });
  }
}
```

Create `backend/src/services/booking.service.ts`:
```typescript
import { Booking, BookingStatus } from '@prisma/client';
import {
  BadRequestError,
  ConflictError,
  ForbiddenError,
  NotFoundError,
} from '../errors/app-error.js';
import type { BookingRepository } from '../repositories/booking.repository.js';
import type {
  BookingStatusDto,
  BookingWithEvent,
  PublicBooking,
  PublicBookingWithEvent,
} from '../types/booking.types.js';

const toStatusDto = (status: BookingStatus): BookingStatusDto =>
  status === BookingStatus.CANCELLED ? 'cancelled' : 'confirmed';

const toPublicBooking = (booking: Booking): PublicBooking => ({
  id: booking.id,
  userId: booking.userId,
  eventId: booking.eventId,
  tickets: booking.tickets,
  totalPrice: booking.totalPrice.toFixed(2),
  status: toStatusDto(booking.status),
  bookedAt: booking.bookedAt.toISOString(),
  updatedAt: booking.updatedAt.toISOString(),
});

const toPublicBookingWithEvent = (
  record: BookingWithEvent,
): PublicBookingWithEvent => ({
  ...toPublicBooking(record),
  event: {
    id: record.event.id,
    eventCode: record.event.eventCode,
    name: record.event.name,
    venue: record.event.venue,
    category: record.event.category,
    dateTime: record.event.dateTime.toISOString(),
    ticketPrice: record.event.ticketPrice.toFixed(2),
  },
});

export class BookingService {
  constructor(private readonly bookingRepository: BookingRepository) {}

  async bookTickets(
    userId: string,
    eventId: string,
    tickets: number,
  ): Promise<PublicBooking> {
    if (!Number.isInteger(tickets) || tickets < 1) {
      throw new BadRequestError('tickets must be a whole integer of at least 1');
    }

    const created = await this.bookingRepository.runInTransaction(async (tx) => {
      const event = await tx.findEventById(eventId);
      if (!event) {
        throw new NotFoundError('Event not found');
      }
      if (event.dateTime.getTime() <= Date.now()) {
        throw new BadRequestError('Past events cannot be booked');
      }

      const decremented = await tx.decrementEventSeatsIfAvailable(
        eventId,
        tickets,
      );
      if (!decremented) {
        throw new ConflictError('Not enough seats available for this event');
      }

      const totalPrice = event.ticketPrice.mul(tickets);
      return tx.createBooking({
        userId,
        eventId,
        tickets,
        totalPrice,
      });
    });

    return toPublicBooking(created);
  }

  async getMyBookings(userId: string): Promise<PublicBookingWithEvent[]> {
    const bookings = await this.bookingRepository.findByUserIdWithEvent(userId);
    return bookings.map(toPublicBookingWithEvent);
  }

  async cancelBooking(
    userId: string,
    bookingId: string,
  ): Promise<PublicBooking> {
    const cancelled = await this.bookingRepository.runInTransaction(
      async (tx) => {
        const booking = await tx.findBookingWithEventById(bookingId);
        if (!booking) {
          throw new NotFoundError('Booking not found');
        }
        if (booking.userId !== userId) {
          throw new ForbiddenError('You can only cancel your own bookings');
        }
        if (booking.status === BookingStatus.CANCELLED) {
          throw new ConflictError('Booking is already cancelled');
        }
        if (booking.event.dateTime.getTime() <= Date.now()) {
          throw new BadRequestError(
            'Cannot cancel booking for an event that has already started',
          );
        }

        const transitioned = await tx.markBookingCancelledIfConfirmed(bookingId);
        if (!transitioned) {
          throw new ConflictError('Booking is already cancelled');
        }

        await tx.incrementEventSeats(booking.eventId, booking.tickets);

        const updated = await tx.findBookingById(bookingId);
        if (!updated) {
          throw new NotFoundError('Booking not found');
        }
        return updated;
      },
    );

    return toPublicBooking(cancelled);
  }
}
```

- [ ] **Step 4: Run typecheck & full test suite (GREEN), then commit**

Run from `backend/`:
```powershell
node .\node_modules\typescript\bin\tsc --noEmit
node .\node_modules\vitest\vitest.mjs run
```
Expected: `tsc --noEmit` exits `0`; all 8 test files pass.

Commit GREEN implementation (`feat(bookings): implement BookingService, BookingRepository, and booking types`) with two blank lines before `Co-authored-by: Antigravity <AI@users.noreply.github.com>`.

---

### Task 2: Book Tickets & My Bookings Integration Tests (RED -> GREEN)

**Files:**
- Test (Create in Step 1 — RED): `backend/tests/routes/bookings.integration.test.ts`
- Create (Step 3 — GREEN): `backend/src/controllers/booking.controller.ts` (`bookTicketsHandler`, `getMyBookingsHandler`), `backend/src/routes/booking.routes.ts` (`GET /me`)
- Modify (Step 3 — GREEN): `backend/src/routes/event.routes.ts` (`POST /:id/book`), `backend/src/app.ts` (mount `/api/bookings`)

- [ ] **Step 1: Write failing integration tests for `POST /api/events/:id/book` and `GET /api/bookings/me` (RED)**

```typescript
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
  } = {}) => {
    const suffix = uniqueSuffix();
    const event = await prisma.event.create({
      data: {
        eventCode: `BK-EVT-${suffix}`,
        name: `Booking Concert ${suffix}`,
        venue: 'City Arena',
        category: 'concert',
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
      const eventB = await createTestEvent({ ticketPrice: '25.00', seatsAvailable: 10 });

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
      });
    });
  });
});
```

- [ ] **Step 2: Run integration test to verify RED and commit failing tests**

Run from `backend/`:
```powershell
node .\node_modules\vitest\vitest.mjs run tests/routes/bookings.integration.test.ts
```
Expected: FAIL (`404` on `/api/events/:id/book` and `/api/bookings/me`).

Commit failing tests (`test(bookings): add failing integration tests for booking and my-bookings endpoints`) with two blank lines before `Co-authored-by: Antigravity <AI@users.noreply.github.com>`.

- [ ] **Step 3: Implement `booking.controller.ts`, `booking.routes.ts`, wire `POST /:id/book` in `event.routes.ts`, and mount `/api/bookings` in `app.ts` (GREEN)**

Create `backend/src/controllers/booking.controller.ts`:
```typescript
import { Request, Response } from 'express';
import { z } from 'zod';
import { UnauthorizedError } from '../errors/app-error.js';
import { PrismaBookingRepository } from '../repositories/booking.repository.js';
import { BookingService } from '../services/booking.service.js';
import { parseUuidParam, parseWithSchema } from '../utils/validation.js';

const bookTicketsSchema = z.object({
  tickets: z
    .number()
    .int('tickets must be a whole integer')
    .min(1, 'tickets must be at least 1')
    .max(2_147_483_647, 'tickets exceeds maximum allowed value'),
});

const bookingService = new BookingService(new PrismaBookingRepository());

const requireUserId = (req: Request): string => {
  if (!req.user) {
    throw new UnauthorizedError('Authentication required');
  }
  return req.user.userId;
};

export const bookTicketsHandler = async (
  req: Request,
  res: Response,
): Promise<void> => {
  const userId = requireUserId(req);
  const eventId = parseUuidParam(req.params.id);
  const { tickets } = parseWithSchema(
    bookTicketsSchema,
    req.body,
    'Invalid booking payload',
  );
  const booking = await bookingService.bookTickets(userId, eventId, tickets);
  res.status(201).json({ booking });
};

export const getMyBookingsHandler = async (
  req: Request,
  res: Response,
): Promise<void> => {
  const userId = requireUserId(req);
  const bookings = await bookingService.getMyBookings(userId);
  res.status(200).json({ bookings });
};
```

Create `backend/src/routes/booking.routes.ts`:
```typescript
import { Router } from 'express';
import { getMyBookingsHandler } from '../controllers/booking.controller.js';
import { authenticate } from '../middleware/auth.middleware.js';

const bookingRouter = Router();

bookingRouter.get('/me', authenticate, getMyBookingsHandler);

export default bookingRouter;
```

Update `backend/src/routes/event.routes.ts` to add `bookTicketsHandler` from `../controllers/booking.controller.js`:
```typescript
eventRouter.post('/:id/book', authenticate, bookTicketsHandler);
```

Update `backend/src/app.ts` to import `bookingRouter` from `./routes/booking.routes.js` and mount `app.use('/api/bookings', bookingRouter);` right after `app.use('/api/events', eventRouter);`.

- [ ] **Step 4: Run typecheck & full suite (GREEN), then commit**

Run from `backend/`:
```powershell
node .\node_modules\typescript\bin\tsc --noEmit
node .\node_modules\vitest\vitest.mjs run
```
Expected: `tsc --noEmit` exits `0`; all 8 test files pass.

Commit GREEN implementation (`feat(bookings): implement book tickets and my-bookings endpoints`) with two blank lines before `Co-authored-by: Antigravity <AI@users.noreply.github.com>`.

---

### Task 3: Cancel Booking Integration Tests & Endpoint (RED -> GREEN)

**Files:**
- Test (Modify in Step 1 — RED): `backend/tests/routes/bookings.integration.test.ts`
- Modify (Step 3 — GREEN): `backend/src/controllers/booking.controller.ts`, `backend/src/routes/booking.routes.ts`

- [ ] **Step 1: Append failing integration tests for `POST /api/bookings/:id/cancel` to `backend/tests/routes/bookings.integration.test.ts` (RED)**

Append inside `Bookings API integration` in `backend/tests/routes/bookings.integration.test.ts`:
```typescript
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
```

- [ ] **Step 2: Run integration test to verify RED and commit failing tests**

Run from `backend/`:
```powershell
node .\node_modules\vitest\vitest.mjs run tests/routes/bookings.integration.test.ts
```
Expected: FAIL (`404` on `/api/bookings/:id/cancel`).

Commit failing tests (`test(bookings): add failing integration tests for booking cancellation`) with two blank lines before `Co-authored-by: Antigravity <AI@users.noreply.github.com>`.

- [ ] **Step 3: Implement `cancelBookingHandler` and wire `POST /:id/cancel` (GREEN)**

Add `cancelBookingHandler` to `backend/src/controllers/booking.controller.ts`:
```typescript
export const cancelBookingHandler = async (
  req: Request,
  res: Response,
): Promise<void> => {
  const userId = requireUserId(req);
  const bookingId = parseUuidParam(req.params.id);
  const booking = await bookingService.cancelBooking(userId, bookingId);
  res.status(200).json({ booking });
};
```

Update `backend/src/routes/booking.routes.ts`:
```typescript
import { Router } from 'express';
import {
  cancelBookingHandler,
  getMyBookingsHandler,
} from '../controllers/booking.controller.js';
import { authenticate } from '../middleware/auth.middleware.js';

const bookingRouter = Router();

bookingRouter.get('/me', authenticate, getMyBookingsHandler);
bookingRouter.post('/:id/cancel', authenticate, cancelBookingHandler);

export default bookingRouter;
```

- [ ] **Step 4: Run typecheck & full test suite (GREEN), then commit**

Run from `backend/`:
```powershell
node .\node_modules\typescript\bin\tsc --noEmit
node .\node_modules\vitest\vitest.mjs run
```
Expected: `tsc --noEmit` exits `0`; all 8 test files pass cleanly.

Commit GREEN implementation (`feat(bookings): implement booking cancellation endpoint`) with two blank lines before `Co-authored-by: Antigravity <AI@users.noreply.github.com>`.
