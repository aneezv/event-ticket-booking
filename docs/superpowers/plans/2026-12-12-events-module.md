# Events Module Test & Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Design and implement a comprehensive, strict-TDD test suite (unit tests for `EventService` and HTTP + PostgreSQL integration tests for `/api/events`) and the minimal production implementation for browsing, searching, creating, updating, deleting, and adding seats to events.

**Architecture:** Mirror the Auth module's layered SOLID architecture:
1. **Shared validation & errors:** Add `NotFoundError` (`404`) to `backend/src/errors/app-error.ts` and extract reusable Zod boundary helpers (`parseWithSchema`, `parseUuidParam`) into `backend/src/utils/validation.ts` (refactoring `auth.controller.ts` to share them).
2. **Repository + Service layer:** Isolate Prisma queries and constraint translation (`P2002` -> `409`, `P2003` -> `409`, `P2025` -> `404`) in `PrismaEventRepository` behind `EventRepository`, and enforce domain rules + `PublicEvent` serialization (`Prisma.Decimal.toFixed(2)`) in `EventService`.
3. **Controller + Routes + Middleware:** Mount `/api/events` in `backend/src/app.ts` with `authenticate` on all routes (`GET /api/events`, `GET /api/events/search`, `GET /api/events/:id`) and `requireRole('admin')` on admin mutations (`POST /api/events`, `PUT /api/events/:id`, `DELETE /api/events/:id`, `POST /api/events/:id/add-seats`). Note: `/search` MUST be registered before `/:id`.

**Tech Stack:** TypeScript 5.9 (`NodeNext`, `strict: true`), Express 5, Prisma 7 (`@prisma/client` + `@prisma/adapter-pg`), PostgreSQL 17, Zod 4, Vitest 5, Supertest 7.

**Spec / Rules:** `AGENTS.md` (Section 4 Domain & Business Rules, Section 5 TDD Workflow, Section 6 Guardrails) and `docs/superpowers/specs/2026-12-12-database-schema-design.md`.

## Global Constraints

- Follow strict TypeScript (`strict: true`, no `any`, no `@ts-ignore`, `.js` extensions on all relative ESM imports per `NodeNext`).
- Never install new third-party packages without asking for confirmation first (none needed for Events).
- Never read, print, commit, or modify `.env`.
- Never use SQLite `:memory:` or mock arrays for integration tests — run HTTP integration tests against persistent PostgreSQL.
- Follow strict Red -> Green -> Refactor with **separate commits**: commit failing tests (`test(events): ...`) after verifying RED, then commit minimal implementation (`feat(events): ...`) after verifying GREEN.
- Include **two blank lines** before `Co-authored-by: Antigravity <AI@users.noreply.github.com>` on every AI-assisted commit (use `git commit --cleanup=verbatim -F <file>` with UTF-8 no-BOM).

---

## Test Matrix (Break-Oriented Design)

| Layer | File | Test Case | Production Break Caught |
|-------|------|-----------|-------------------------|
| Service (Unit) | `tests/services/event.service.test.ts` | `createEvent` trims fields, parses `ticketPrice` decimal, formats `"49.99"`, rejects duplicate `eventCode` (`409`) | Floating-point price drift, untrimmed fields, or missing duplicate check |
| Service (Unit) | `tests/services/event.service.test.ts` | `listEvents` & `getEventById` serialize ISO dates + 2-decimal `ticketPrice`, throw `NotFoundError` (`404`) when missing | Returning raw `Prisma.Decimal` objects or `null` instead of `404` |
| Service (Unit) | `tests/services/event.service.test.ts` | `searchEvents` rejects `startDate > endDate` or `minPrice > maxPrice` (`400`) and forwards valid filters | Inverted range accepted or filters dropped |
| Service (Unit) | `tests/services/event.service.test.ts` | `updateEvent` throws `NotFoundError` (`404`) when missing, `ConflictError` (`409`) on another event's `eventCode`, allows own `eventCode` | Blocking updates when keeping own `eventCode` or allowing duplicate `eventCode` |
| Service (Unit) | `tests/services/event.service.test.ts` | `deleteEvent` throws `NotFoundError` (`404`) when missing and delegates deletion when present | Missing existence check |
| Service (Unit) | `tests/services/event.service.test.ts` | `addSeats` rejects non-integer or `<= 0` seats (`400`), missing event (`404`), and increments via repo | Decrementing/overwriting seats or allowing fractional/zero additions |
| HTTP Integration | `tests/routes/events.integration.test.ts` | `GET /api/events` requires JWT (`401`) and returns events ordered by `dateTime` with exact `"XX.XX"` prices (`200`) | Unauthenticated access or unsorted/unformatted response |
| HTTP Integration | `tests/routes/events.integration.test.ts` | `GET /api/events/:id` returns `200` for valid UUID, `400` for non-UUID, `404` for unknown UUID, `401` unauthenticated | Route collision with `/search` or Prisma `P2023` 500 on invalid UUID |
| HTTP Integration | `tests/routes/events.integration.test.ts` | `GET /api/events/search` filters by `name`, `venue`, `category` (case-insensitive), `startDate`/`endDate`, `minPrice`/`maxPrice`, combined filters, and rejects invalid/inverted ranges (`400`) | Broken filter composition, case-sensitive search, or bad query error status |
| HTTP Integration | `tests/routes/events.integration.test.ts` | Admin RBAC (`401` missing token, `403` `'user'` token) enforced on `POST`, `PUT`, `DELETE`, and `add-seats` | Missing `authenticate` or `requireRole('admin')` on admin endpoints |
| HTTP Integration | `tests/routes/events.integration.test.ts` | `POST /api/events` persists event in PostgreSQL (`201`), rejects invalid payloads (`400`), rejects duplicate `eventCode` (`409`) | Missing validation, bad status code, or `P2002` leaking as `500` |
| HTTP Integration | `tests/routes/events.integration.test.ts` | `PUT /api/events/:id` updates event (`200`), allows keeping own `eventCode`, rejects invalid UUID/body (`400`), missing event (`404`), conflicting `eventCode` (`409`) | Overwriting unrelated fields or `P2002` 500 |
| HTTP Integration | `tests/routes/events.integration.test.ts` | `DELETE /api/events/:id` deletes unbooked event (`200`), returns `400`/`404`, returns `409` when `Booking` exists (`onDelete: Restrict`) | Allowing deletion of booked events or returning `500` on `P2003` |
| HTTP Integration | `tests/routes/events.integration.test.ts` | `POST /api/events/:id/add-seats` atomically increments `seatsAvailable` (verified under concurrent requests), rejects `seats <= 0` / floats (`400`) and missing event (`404`) | Lost updates under concurrency or non-integer seat increments |

---

## File Structure

### Test Files (Create / Extend)
- `backend/tests/services/event.service.test.ts` — Unit tests for `EventService`.
- `backend/tests/routes/events.integration.test.ts` — End-to-end Supertest + PostgreSQL integration tests for all `/api/events` routes.

### Production Files (Create / Modify)
- `backend/src/errors/app-error.ts` (Modify) — Add `NotFoundError` (`404`).
- `backend/src/utils/validation.ts` (Create) — Shared `parseWithSchema` and `parseUuidParam` Zod helpers.
- `backend/src/controllers/auth.controller.ts` (Modify) — Reuse `parseWithSchema` from `../utils/validation.js` (DRY refactor).
- `backend/src/types/event.types.ts` (Create) — `PublicEvent`, `CreateEventInput`, `UpdateEventInput`, `EventSearchFilters`.
- `backend/src/repositories/event.repository.ts` (Create) — `EventRepository` interface + `PrismaEventRepository`.
- `backend/src/services/event.service.ts` (Create) — `EventService` (`createEvent`, `listEvents`, `getEventById`, `searchEvents`, `updateEvent`, `deleteEvent`, `addSeats`).
- `backend/src/controllers/event.controller.ts` (Create) — Zod schemas and thin Express handlers for Events.
- `backend/src/routes/event.routes.ts` (Create) — Protected and admin-only Express routes (`/search` before `/:id`).
- `backend/src/app.ts` (Modify) — Mount `app.use('/api/events', eventRouter)` before the 404 handler.

---

### Task 1: `EventService` Unit Tests & Core Service Layer (RED -> GREEN)

**Files:**
- Test (Create in Step 1 — RED): `backend/tests/services/event.service.test.ts`
- Modify (Step 3 — GREEN): `backend/src/errors/app-error.ts`, `backend/src/controllers/auth.controller.ts`
- Create (Step 3 — GREEN): `backend/src/utils/validation.ts`, `backend/src/types/event.types.ts`, `backend/src/repositories/event.repository.ts`, `backend/src/services/event.service.ts`

**Interfaces:**
- `EventRepository`:
  - `findAll(): Promise<Event[]>`
  - `findById(id: string): Promise<Event | null>`
  - `findByEventCode(eventCode: string): Promise<Event | null>`
  - `search(filters: NormalizedEventSearchFilters): Promise<Event[]>`
  - `create(data: CreateEventRepoData): Promise<Event>`
  - `update(id: string, data: UpdateEventRepoData): Promise<Event>`
  - `delete(id: string): Promise<void>`
  - `addSeats(id: string, seats: number): Promise<Event>`
- `EventService`:
  - `constructor(eventRepository: EventRepository)`
  - `createEvent(input: CreateEventInput): Promise<PublicEvent>`
  - `listEvents(): Promise<PublicEvent[]>`
  - `getEventById(id: string): Promise<PublicEvent>`
  - `searchEvents(filters: EventSearchFilters): Promise<PublicEvent[]>`
  - `updateEvent(id: string, input: UpdateEventInput): Promise<PublicEvent>`
  - `deleteEvent(id: string): Promise<void>`
  - `addSeats(id: string, seats: number): Promise<PublicEvent>`

- [ ] **Step 1: Write failing unit tests in `backend/tests/services/event.service.test.ts` (RED)**

```typescript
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
});
```

- [ ] **Step 2: Run unit test to verify RED and commit failing test**

Run from `backend/`:
```powershell
node .\node_modules\vitest\vitest.mjs run tests/services/event.service.test.ts
```
Expected: FAIL (`Cannot find module '../../src/repositories/event.repository.js'` / `'../../src/services/event.service.js'`).

Commit failing test (two blank lines before `Co-authored-by:`):
```powershell
git add backend/tests/services/event.service.test.ts
# commit with --cleanup=verbatim and message:
# test(events): add failing unit tests for EventService
#
#
# Co-authored-by: Antigravity <AI@users.noreply.github.com>
```

- [ ] **Step 3: Implement shared errors/validation + `EventRepository` + `EventService` (GREEN)**

1. Add `NotFoundError` to `backend/src/errors/app-error.ts`:
```typescript
export class NotFoundError extends AppError {
  constructor(message = 'Resource not found') {
    super(404, message);
  }
}
```

2. Create `backend/src/utils/validation.ts` and refactor `backend/src/controllers/auth.controller.ts` to reuse `parseWithSchema`:
```typescript
import { z } from 'zod';
import { BadRequestError } from '../errors/app-error.js';

const uuidSchema = z.string().uuid('Invalid resource ID format');

export const parseWithSchema = <T>(
  schema: z.ZodType<T>,
  data: unknown,
  fallbackMessage: string,
): T => {
  const parsed = schema.safeParse(data);
  if (!parsed.success) {
    throw new BadRequestError(
      parsed.error.issues[0]?.message ?? fallbackMessage,
    );
  }
  return parsed.data;
};

export const parseUuidParam = (id: unknown): string =>
  parseWithSchema(uuidSchema, id, 'Invalid resource ID format');
```

Update `backend/src/controllers/auth.controller.ts` to remove its local `parseBody` and import `parseWithSchema` from `../utils/validation.js`:
```typescript
import { Request, Response } from 'express';
import { z } from 'zod';
import { PrismaUserRepository } from '../repositories/user.repository.js';
import { AuthService } from '../services/auth.service.js';
import { parseWithSchema } from '../utils/validation.js';
```
Replace `parseBody(...)` calls with `parseWithSchema(...)`.

3. Create `backend/src/types/event.types.ts`:
```typescript
import { Prisma } from '@prisma/client';

export interface PublicEvent {
  id: string;
  eventCode: string;
  name: string;
  venue: string;
  category: string;
  dateTime: string;
  ticketPrice: string;
  seatsAvailable: number;
  createdAt: string;
  updatedAt: string;
}

export interface CreateEventInput {
  eventCode: string;
  name: string;
  venue: string;
  category: string;
  dateTime: Date;
  ticketPrice: number | string | Prisma.Decimal;
  seatsAvailable: number;
}

export interface UpdateEventInput {
  eventCode?: string;
  name?: string;
  venue?: string;
  category?: string;
  dateTime?: Date;
  ticketPrice?: number | string | Prisma.Decimal;
  seatsAvailable?: number;
}

export interface EventSearchFilters {
  name?: string;
  venue?: string;
  category?: string;
  startDate?: Date;
  endDate?: Date;
  minPrice?: Prisma.Decimal;
  maxPrice?: Prisma.Decimal;
}
```

4. Create `backend/src/repositories/event.repository.ts`:
```typescript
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
}

export interface UpdateEventRepoData {
  eventCode?: string;
  name?: string;
  venue?: string;
  category?: string;
  dateTime?: Date;
  ticketPrice?: Prisma.Decimal;
  seatsAvailable?: number;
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
```

5. Create `backend/src/services/event.service.ts`:
```typescript
import { Event, Prisma } from '@prisma/client';
import {
  BadRequestError,
  ConflictError,
  NotFoundError,
} from '../errors/app-error.js';
import type {
  EventRepository,
  UpdateEventRepoData,
} from '../repositories/event.repository.js';
import type {
  CreateEventInput,
  EventSearchFilters,
  PublicEvent,
  UpdateEventInput,
} from '../types/event.types.js';

const toPublicEvent = (event: Event): PublicEvent => ({
  id: event.id,
  eventCode: event.eventCode,
  name: event.name,
  venue: event.venue,
  category: event.category,
  dateTime: event.dateTime.toISOString(),
  ticketPrice: event.ticketPrice.toFixed(2),
  seatsAvailable: event.seatsAvailable,
  createdAt: event.createdAt.toISOString(),
  updatedAt: event.updatedAt.toISOString(),
});

const trimOptional = (value: string | undefined): string | undefined => {
  if (value === undefined) return undefined;
  const trimmed = value.trim();
  return trimmed.length > 0 ? trimmed : undefined;
};

export class EventService {
  constructor(private readonly eventRepository: EventRepository) {}

  async createEvent(input: CreateEventInput): Promise<PublicEvent> {
    const eventCode = input.eventCode.trim();
    const existing = await this.eventRepository.findByEventCode(eventCode);
    if (existing) {
      throw new ConflictError('An event with this eventCode already exists');
    }

    const created = await this.eventRepository.create({
      eventCode,
      name: input.name.trim(),
      venue: input.venue.trim(),
      category: input.category.trim(),
      dateTime: input.dateTime,
      ticketPrice: new Prisma.Decimal(input.ticketPrice),
      seatsAvailable: input.seatsAvailable,
    });

    return toPublicEvent(created);
  }

  async listEvents(): Promise<PublicEvent[]> {
    const events = await this.eventRepository.findAll();
    return events.map(toPublicEvent);
  }

  async getEventById(id: string): Promise<PublicEvent> {
    const event = await this.eventRepository.findById(id);
    if (!event) {
      throw new NotFoundError('Event not found');
    }
    return toPublicEvent(event);
  }

  async searchEvents(filters: EventSearchFilters): Promise<PublicEvent[]> {
    if (
      filters.startDate &&
      filters.endDate &&
      filters.startDate.getTime() > filters.endDate.getTime()
    ) {
      throw new BadRequestError('startDate must be before or equal to endDate');
    }

    if (
      filters.minPrice !== undefined &&
      filters.maxPrice !== undefined &&
      filters.minPrice.gt(filters.maxPrice)
    ) {
      throw new BadRequestError('minPrice must be less than or equal to maxPrice');
    }

    const normalized: EventSearchFilters = {
      ...(trimOptional(filters.name) ? { name: trimOptional(filters.name) } : {}),
      ...(trimOptional(filters.venue) ? { venue: trimOptional(filters.venue) } : {}),
      ...(trimOptional(filters.category)
        ? { category: trimOptional(filters.category) }
        : {}),
      ...(filters.startDate ? { startDate: filters.startDate } : {}),
      ...(filters.endDate ? { endDate: filters.endDate } : {}),
      ...(filters.minPrice !== undefined ? { minPrice: filters.minPrice } : {}),
      ...(filters.maxPrice !== undefined ? { maxPrice: filters.maxPrice } : {}),
    };

    const events = await this.eventRepository.search(normalized);
    return events.map(toPublicEvent);
  }

  async updateEvent(id: string, input: UpdateEventInput): Promise<PublicEvent> {
    const existing = await this.eventRepository.findById(id);
    if (!existing) {
      throw new NotFoundError('Event not found');
    }

    const data: UpdateEventRepoData = {};

    if (input.eventCode !== undefined) {
      const nextCode = input.eventCode.trim();
      const collision = await this.eventRepository.findByEventCode(nextCode);
      if (collision && collision.id !== id) {
        throw new ConflictError('An event with this eventCode already exists');
      }
      data.eventCode = nextCode;
    }
    if (input.name !== undefined) data.name = input.name.trim();
    if (input.venue !== undefined) data.venue = input.venue.trim();
    if (input.category !== undefined) data.category = input.category.trim();
    if (input.dateTime !== undefined) data.dateTime = input.dateTime;
    if (input.ticketPrice !== undefined) {
      data.ticketPrice = new Prisma.Decimal(input.ticketPrice);
    }
    if (input.seatsAvailable !== undefined) {
      data.seatsAvailable = input.seatsAvailable;
    }

    const updated = await this.eventRepository.update(id, data);
    return toPublicEvent(updated);
  }

  async deleteEvent(id: string): Promise<void> {
    const existing = await this.eventRepository.findById(id);
    if (!existing) {
      throw new NotFoundError('Event not found');
    }
    await this.eventRepository.delete(id);
  }

  async addSeats(id: string, seats: number): Promise<PublicEvent> {
    if (!Number.isInteger(seats) || seats < 1) {
      throw new BadRequestError('seats must be a whole integer of at least 1');
    }

    const existing = await this.eventRepository.findById(id);
    if (!existing) {
      throw new NotFoundError('Event not found');
    }

    const updated = await this.eventRepository.addSeats(id, seats);
    return toPublicEvent(updated);
  }
}
```

- [ ] **Step 4: Run typecheck & full suite (GREEN), then commit**

Run from `backend/`:
```powershell
node .\node_modules\typescript\bin\tsc --noEmit
node .\node_modules\vitest\vitest.mjs run
```
Expected: `tsc --noEmit` exits `0`; all 6 test files pass.

Commit GREEN implementation:
```powershell
git add backend/src/errors/app-error.ts backend/src/utils/validation.ts backend/src/controllers/auth.controller.ts backend/src/types/event.types.ts backend/src/repositories/event.repository.ts backend/src/services/event.service.ts
# commit with --cleanup=verbatim and message:
# feat(events): implement EventService, EventRepository, and shared validation
#
#
# Co-authored-by: Antigravity <AI@users.noreply.github.com>
```

---

### Task 2: Events Protected Read & Search Integration Tests (RED -> GREEN)

**Files:**
- Test (Create in Step 1 — RED): `backend/tests/routes/events.integration.test.ts`
- Create (Step 3 — GREEN): `backend/src/controllers/event.controller.ts` (read/search handlers), `backend/src/routes/event.routes.ts`
- Modify (Step 3 — GREEN): `backend/src/app.ts`

- [ ] **Step 1: Write failing integration tests for `GET /api/events`, `GET /api/events/search`, and `GET /api/events/:id` (RED)**

```typescript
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
```

- [ ] **Step 2: Run integration test to verify RED and commit failing test**

Run from `backend/`:
```powershell
node .\node_modules\vitest\vitest.mjs run tests/routes/events.integration.test.ts
```
Expected: FAIL (`404` on `/api/events` and `/api/events/search` instead of `401`/`200`).

Commit failing test:
```powershell
git add backend/tests/routes/events.integration.test.ts
# commit with --cleanup=verbatim:
# test(events): add failing integration tests for GET /api/events and /search
#
#
# Co-authored-by: Antigravity <AI@users.noreply.github.com>
```

- [ ] **Step 3: Implement read/search controller, routes, and mount `/api/events` in `app.ts` (GREEN)**

Create `backend/src/controllers/event.controller.ts`:
```typescript
import { Prisma } from '@prisma/client';
import { Request, Response } from 'express';
import { z } from 'zod';
import { PrismaEventRepository } from '../repositories/event.repository.js';
import { EventService } from '../services/event.service.js';
import { parseUuidParam, parseWithSchema } from '../utils/validation.js';

const optionalNonEmptyString = z
  .string()
  .trim()
  .transform((v) => (v.length > 0 ? v : undefined))
  .optional();

const optionalDateQuery = z
  .string()
  .trim()
  .refine((v) => !Number.isNaN(Date.parse(v)), 'Invalid date format')
  .transform((v) => new Date(v))
  .optional();

const optionalPriceQuery = z
  .string()
  .trim()
  .regex(
    /^\d+(\.\d{1,2})?$/,
    'Price filter must be a non-negative decimal with up to 2 decimal places',
  )
  .transform((v) => new Prisma.Decimal(v))
  .optional();

const searchQuerySchema = z.object({
  name: optionalNonEmptyString,
  venue: optionalNonEmptyString,
  category: optionalNonEmptyString,
  startDate: optionalDateQuery,
  endDate: optionalDateQuery,
  minPrice: optionalPriceQuery,
  maxPrice: optionalPriceQuery,
});

export const eventService = new EventService(new PrismaEventRepository());

export const listEventsHandler = async (
  _req: Request,
  res: Response,
): Promise<void> => {
  const events = await eventService.listEvents();
  res.status(200).json({ events });
};

export const getEventByIdHandler = async (
  req: Request,
  res: Response,
): Promise<void> => {
  const id = parseUuidParam(req.params.id);
  const event = await eventService.getEventById(id);
  res.status(200).json({ event });
};

export const searchEventsHandler = async (
  req: Request,
  res: Response,
): Promise<void> => {
  const filters = parseWithSchema(
    searchQuerySchema,
    req.query,
    'Invalid search query parameters',
  );
  const events = await eventService.searchEvents(filters);
  res.status(200).json({ events });
};
```

Create `backend/src/routes/event.routes.ts` (register `/search` BEFORE `/:id`):
```typescript
import { Router } from 'express';
import {
  getEventByIdHandler,
  listEventsHandler,
  searchEventsHandler,
} from '../controllers/event.controller.js';
import { authenticate } from '../middleware/auth.middleware.js';

const eventRouter = Router();

eventRouter.get('/', authenticate, listEventsHandler);
eventRouter.get('/search', authenticate, searchEventsHandler);
eventRouter.get('/:id', authenticate, getEventByIdHandler);

export default eventRouter;
```

Update `backend/src/app.ts` to import `eventRouter` from `./routes/event.routes.js` and mount `app.use('/api/events', eventRouter);` right after `app.use('/api/auth', authRouter);` (before the 404 handler).

- [ ] **Step 4: Run typecheck & full suite (GREEN), then commit**

Run from `backend/`:
```powershell
node .\node_modules\typescript\bin\tsc --noEmit
node .\node_modules\vitest\vitest.mjs run
```
Expected: `tsc --noEmit` exits `0`; all 7 test files pass.

Commit GREEN implementation:
```powershell
git add backend/src/controllers/event.controller.ts backend/src/routes/event.routes.ts backend/src/app.ts
# commit with --cleanup=verbatim:
# feat(events): implement protected event listing, detail, and search endpoints
#
#
# Co-authored-by: Antigravity <AI@users.noreply.github.com>
```

---

### Task 3: Admin Event CRUD & `add-seats` Integration Tests (RED -> GREEN)

**Files:**
- Test (Modify in Step 1 — RED): `backend/tests/routes/events.integration.test.ts`
- Modify (Step 3 — GREEN): `backend/src/controllers/event.controller.ts`, `backend/src/routes/event.routes.ts`

- [ ] **Step 1: Add failing integration tests for `POST /api/events`, `PUT /api/events/:id`, `DELETE /api/events/:id`, and `POST /api/events/:id/add-seats` (RED)**

Append this `describe` block inside `Events API integration (/api/events)` in `backend/tests/routes/events.integration.test.ts`:

```typescript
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
  });
```

- [ ] **Step 2: Run integration test to verify RED and commit failing tests**

Run from `backend/`:
```powershell
node .\node_modules\vitest\vitest.mjs run tests/routes/events.integration.test.ts
```
Expected: FAIL (`404` on admin mutation endpoints).

Commit failing tests:
```powershell
git add backend/tests/routes/events.integration.test.ts
# commit with --cleanup=verbatim:
# test(events): add failing integration tests for admin CRUD and add-seats
#
#
# Co-authored-by: Antigravity <AI@users.noreply.github.com>
```

- [ ] **Step 3: Implement admin handlers & wire `requireRole('admin')` routes (GREEN)**

Extend `backend/src/controllers/event.controller.ts` with schemas and handlers:
```typescript
const priceInputSchema = z
  .union([z.number(), z.string()])
  .transform((val, ctx) => {
    const str = typeof val === 'number' ? String(val) : val.trim();
    if (!/^\d+(\.\d{1,2})?$/.test(str)) {
      ctx.addIssue({
        code: 'custom',
        message:
          'ticketPrice must be a non-negative amount with up to 2 decimal places',
      });
      return z.NEVER;
    }
    return str;
  });

const dateTimeSchema = z
  .string()
  .trim()
  .refine((v) => !Number.isNaN(Date.parse(v)), 'Valid ISO dateTime is required')
  .transform((v) => new Date(v));

const createEventSchema = z.object({
  eventCode: z.string().trim().min(1, 'eventCode is required'),
  name: z.string().trim().min(1, 'name is required'),
  venue: z.string().trim().min(1, 'venue is required'),
  category: z.string().trim().min(1, 'category is required'),
  dateTime: dateTimeSchema,
  ticketPrice: priceInputSchema,
  seatsAvailable: z
    .number()
    .int('seatsAvailable must be a whole integer')
    .min(0, 'seatsAvailable cannot be negative'),
});

const updateEventSchema = createEventSchema
  .partial()
  .refine(
    (data) => Object.values(data).some((v) => v !== undefined),
    'At least one field must be provided for update',
  );

const addSeatsSchema = z.object({
  seats: z
    .number()
    .int('seats must be a whole integer')
    .min(1, 'seats must be at least 1'),
});

export const createEventHandler = async (
  req: Request,
  res: Response,
): Promise<void> => {
  const input = parseWithSchema(
    createEventSchema,
    req.body,
    'Invalid event creation payload',
  );
  const event = await eventService.createEvent(input);
  res.status(201).json({ event });
};

export const updateEventHandler = async (
  req: Request,
  res: Response,
): Promise<void> => {
  const id = parseUuidParam(req.params.id);
  const input = parseWithSchema(
    updateEventSchema,
    req.body,
    'Invalid event update payload',
  );
  const event = await eventService.updateEvent(id, input);
  res.status(200).json({ event });
};

export const deleteEventHandler = async (
  req: Request,
  res: Response,
): Promise<void> => {
  const id = parseUuidParam(req.params.id);
  await eventService.deleteEvent(id);
  res.status(200).json({ message: 'Event deleted' });
};

export const addSeatsHandler = async (
  req: Request,
  res: Response,
): Promise<void> => {
  const id = parseUuidParam(req.params.id);
  const { seats } = parseWithSchema(
    addSeatsSchema,
    req.body,
    'Invalid add-seats payload',
  );
  const event = await eventService.addSeats(id, seats);
  res.status(200).json({ event });
};
```

Update `backend/src/routes/event.routes.ts`:
```typescript
import { Router } from 'express';
import {
  addSeatsHandler,
  createEventHandler,
  deleteEventHandler,
  getEventByIdHandler,
  listEventsHandler,
  searchEventsHandler,
  updateEventHandler,
} from '../controllers/event.controller.js';
import { authenticate, requireRole } from '../middleware/auth.middleware.js';

const eventRouter = Router();

eventRouter.get('/', authenticate, listEventsHandler);
eventRouter.get('/search', authenticate, searchEventsHandler);
eventRouter.get('/:id', authenticate, getEventByIdHandler);

eventRouter.post('/', authenticate, requireRole('admin'), createEventHandler);
eventRouter.put('/:id', authenticate, requireRole('admin'), updateEventHandler);
eventRouter.delete('/:id', authenticate, requireRole('admin'), deleteEventHandler);
eventRouter.post(
  '/:id/add-seats',
  authenticate,
  requireRole('admin'),
  addSeatsHandler,
);

export default eventRouter;
```

- [ ] **Step 4: Run typecheck & full test suite (GREEN), then commit**

Run from `backend/`:
```powershell
node .\node_modules\typescript\bin\tsc --noEmit
node .\node_modules\vitest\vitest.mjs run
```
Expected: `tsc --noEmit` exits `0`; all 7 test files pass cleanly.

Commit GREEN implementation:
```powershell
git add backend/src/controllers/event.controller.ts backend/src/routes/event.routes.ts
# commit with --cleanup=verbatim:
# feat(events): implement admin event CRUD and atomic add-seats endpoints
#
#
# Co-authored-by: Antigravity <AI@users.noreply.github.com>
```
