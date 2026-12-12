# Events & Bookings UI Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Build the Prestiva-styled Events Dashboard (browsing, category/multi-criteria search, booking flow with sold-out/past-event enforcement) and My Bookings view (booking history with upcoming confirmed-only cancellation) under strict TDD.

**Architecture:** Domain rules (`isEventBookable`, `canCancelBooking`, currency/date formatters, and filter normalization) live in `src/utils/event-helpers.ts` and `src/schemas/booking.schema.ts` rather than inside JSX. `src/services/events.api.ts` and `src/services/bookings.api.ts` communicate with the Express endpoints over `apiClient`, wrapped by TanStack Query hooks (`use-events.ts`, `use-bookings.ts`) that coordinate cache invalidation across `events` and `bookings.me()`. Pages (`EventsDashboardPage`, `MyBookingsPage`) compose focused presentational components while keeping page `<h1>` headings mounted during loading states so route-guard tests remain deterministic.

**Tech Stack:** React 19, TypeScript (strict), Tailwind CSS v4, React Router v7, Axios, TanStack React Query v5, React Hook Form + `@hookform/resolvers/zod`, Zod v4, Lucide React, Vitest, React Testing Library, user-event, MSW v2.

**Spec:** [docs/superpowers/specs/2026-12-12-frontend-stack-design.md](../specs/2026-12-12-frontend-stack-design.md) (Phase 3 — Events & Bookings UI)

## Global Constraints

- Strict TypeScript (`"strict": true`, no `any`, no `@ts-ignore`).
- File naming: `kebab-case` for non-component files (`event-helpers.ts`, `booking.schema.ts`, `events.api.ts`, `bookings.api.ts`, `use-events.ts`, `use-bookings.ts`) and `PascalCase` for React components, pages, and TypeScript types.
- Domain rules from `AGENTS.md`:
  - Disable the `"Book"` button if an event is sold out (`seatsAvailable === 0`) or has already started (`new Date(event.dateTime) <= new Date()`).
  - Booking ticket count must be a whole integer `>= 1` and `<= seatsAvailable`.
  - Show `"Cancel"` only on `confirmed`, upcoming bookings (`booking.status === 'confirmed' && new Date(booking.event.dateTime) > new Date()`).
- Keep business logic and raw HTTP calls out of React components (`AGENTS.md`).
- Strict Red-Green-Refactor TDD: failing tests first, verify failure, commit Red (`test(...): ...`), minimal implementation, verify typecheck + lint (`--max-warnings=0`) + format check + tests + build, commit Green (`feat(...): ...` / `fix(...): ...`).
- Every AI-assisted commit must include two blank lines followed by `Co-authored-by: Antigravity <AI@users.noreply.github.com>`.
- NEVER read, print, commit, or modify `.env` files.
- Always render the page `<h1>` heading (`Events Dashboard`, `My Bookings`) unconditionally above loading/error/content states so route-guard assertions remain synchronous and stable.
- On Windows PowerShell 5.1, use `;` (not `&&`), run local `frontend/node_modules` binaries directly if `npm.cmd` hits sandbox EPERM, and write commit messages in UTF-8 without BOM.

---

### Task 1: Align `BookingEventSummary`, Domain Helpers (`event-helpers.ts`), & Booking Schema (`booking.schema.ts`) [TDD]

**Files:**
- Modify: `frontend/src/types/booking.types.ts:13-20`
- Modify: `frontend/tests/mocks/handlers.ts:21-38`
- Create: `frontend/src/utils/event-helpers.ts`
- Create: `frontend/src/schemas/booking.schema.ts`
- Test: `frontend/tests/utils/event-helpers.test.ts`
- Test: `frontend/tests/schemas/booking.schema.test.ts`

**Interfaces:**
- Consumes: `PublicEvent`, `EventSearchFilters` (`src/types/event.types.ts`), `PublicBookingWithEvent` (`src/types/booking.types.ts`)
- Produces:
  - `BookingEventSummary` with `ticketPrice: string` (`booking.types.ts`)
  - `formatCurrency(amount: string | number): string`
  - `formatEventDateTime(isoString: string): string`
  - `isEventPast(dateTimeIso: string, now?: Date): boolean`
  - `isEventBookable(event: Pick<PublicEvent, 'dateTime' | 'seatsAvailable'>, now?: Date): boolean`
  - `canCancelBooking(booking: Pick<PublicBookingWithEvent, 'status' | 'event'>, now?: Date): boolean`
  - `normalizeEventSearchFilters(filters: EventSearchFilters): EventSearchFilters`
  - `createBookTicketsSchema(seatsAvailable: number)` & `BookTicketsFormValues` (`src/schemas/booking.schema.ts`)

- [ ] **Step 1: Write failing tests for domain helpers and booking ticket schema**

Create `frontend/tests/utils/event-helpers.test.ts`:
```typescript
import { describe, expect, it } from 'vitest';
import {
  canCancelBooking,
  formatCurrency,
  formatEventDateTime,
  isEventBookable,
  isEventPast,
  normalizeEventSearchFilters,
} from '../../src/utils/event-helpers';

describe('event-helpers', () => {
  const referenceNow = new Date('2026-12-12T12:00:00.000Z');

  it('formats numeric and string currency values cleanly', () => {
    expect(formatCurrency('24.00')).toBe('$24.00');
    expect(formatCurrency(48.5)).toBe('$48.50');
  });

  it('formats valid ISO date strings and handles invalid input gracefully', () => {
    expect(formatEventDateTime('2027-05-16T21:00:00.000Z')).not.toBe(
      'Invalid Date',
    );
    expect(formatEventDateTime('not-a-date')).toBe('not-a-date');
  });

  it('detects past vs upcoming event timestamps accurately', () => {
    expect(isEventPast('2026-12-12T11:59:59.000Z', referenceNow)).toBe(true);
    expect(isEventPast('2026-12-12T12:00:00.000Z', referenceNow)).toBe(true);
    expect(isEventPast('2026-12-12T12:00:01.000Z', referenceNow)).toBe(false);
  });

  it('allows booking only when event is in the future and has seatsAvailable > 0', () => {
    expect(
      isEventBookable(
        { dateTime: '2026-12-13T12:00:00.000Z', seatsAvailable: 5 },
        referenceNow,
      ),
    ).toBe(true);
    expect(
      isEventBookable(
        { dateTime: '2026-12-13T12:00:00.000Z', seatsAvailable: 0 },
        referenceNow,
      ),
    ).toBe(false);
    expect(
      isEventBookable(
        { dateTime: '2026-12-11T12:00:00.000Z', seatsAvailable: 5 },
        referenceNow,
      ),
    ).toBe(false);
  });

  it('allows cancellation only for confirmed upcoming bookings', () => {
    expect(
      canCancelBooking(
        {
          status: 'confirmed',
          event: { dateTime: '2026-12-13T12:00:00.000Z' },
        },
        referenceNow,
      ),
    ).toBe(true);
    expect(
      canCancelBooking(
        {
          status: 'cancelled',
          event: { dateTime: '2026-12-13T12:00:00.000Z' },
        },
        referenceNow,
      ),
    ).toBe(false);
    expect(
      canCancelBooking(
        {
          status: 'confirmed',
          event: { dateTime: '2026-12-11T12:00:00.000Z' },
        },
        referenceNow,
      ),
    ).toBe(false);
  });

  it('normalizes search filters by trimming strings and stripping empty/NaN values', () => {
    expect(
      normalizeEventSearchFilters({
        name: '  Golden Hour  ',
        venue: '   ',
        category: '',
        startDate: '2027-01-01',
        endDate: '',
        minPrice: 10,
        maxPrice: Number.NaN,
      }),
    ).toEqual({
      name: 'Golden Hour',
      startDate: '2027-01-01',
      minPrice: 10,
    });
  });
});
```

Create `frontend/tests/schemas/booking.schema.test.ts`:
```typescript
import { describe, expect, it } from 'vitest';
import { createBookTicketsSchema } from '../../src/schemas/booking.schema';

describe('createBookTicketsSchema', () => {
  const schema = createBookTicketsSchema(4);

  it('accepts whole integers between 1 and seatsAvailable inclusive', () => {
    expect(schema.safeParse({ tickets: 1 }).success).toBe(true);
    expect(schema.safeParse({ tickets: 4 }).success).toBe(true);
  });

  it('rejects 0, negative, fractional, and above-seatsAvailable counts', () => {
    const zeroResult = schema.safeParse({ tickets: 0 });
    expect(zeroResult.success).toBe(false);

    const decimalResult = schema.safeParse({ tickets: 1.5 });
    expect(decimalResult.success).toBe(false);

    const overResult = schema.safeParse({ tickets: 5 });
    expect(overResult.success).toBe(false);
    if (!overResult.success) {
      expect(overResult.error.flatten().fieldErrors.tickets).toContain(
        'Cannot exceed 4 available seats',
      );
    }
  });
});
```

- [ ] **Step 2: Run targeted tests to verify they fail, then commit Red**

Run from `frontend/`:
```powershell
node .\node_modules\vitest\vitest.mjs run tests/utils/event-helpers.test.ts tests/schemas/booking.schema.test.ts
```
Expected: FAIL (missing `event-helpers` and `booking.schema`).

Commit Red from repo root:
```powershell
git add frontend/tests/utils/event-helpers.test.ts frontend/tests/schemas/booking.schema.test.ts
[System.IO.File]::WriteAllText('.git/COMMIT_MSG_EV_T1_RED', "test(frontend): add failing event helper and booking schema tests`n`n`nCo-authored-by: Antigravity <AI@users.noreply.github.com>`n", [System.Text.UTF8Encoding]::new($false))
git commit --cleanup=verbatim -F .git/COMMIT_MSG_EV_T1_RED
Remove-Item .git/COMMIT_MSG_EV_T1_RED -ErrorAction SilentlyContinue
```

- [ ] **Step 3: Implement DTO parity update, `event-helpers.ts`, and `booking.schema.ts`**

Update `frontend/src/types/booking.types.ts` to add `ticketPrice: string;` to `BookingEventSummary`:
```typescript
export interface BookingEventSummary {
  id: string;
  eventCode: string;
  name: string;
  venue: string;
  category: string;
  dateTime: string;
  ticketPrice: string;
}
```

Update `mockBookings` in `frontend/tests/mocks/handlers.ts` to include `ticketPrice: mockEvents[0].ticketPrice` on `event`.

Create `frontend/src/utils/event-helpers.ts`:
```typescript
import type { PublicBookingWithEvent } from '../types/booking.types';
import type { EventSearchFilters, PublicEvent } from '../types/event.types';

export function formatCurrency(amount: string | number): string {
  const numeric = typeof amount === 'number' ? amount : Number(amount);
  if (!Number.isFinite(numeric)) {
    return '$0.00';
  }
  return `$${numeric.toFixed(2)}`;
}

export function formatEventDateTime(isoString: string): string {
  const parsed = new Date(isoString);
  if (Number.isNaN(parsed.getTime())) {
    return isoString;
  }
  return new Intl.DateTimeFormat('en-US', {
    dateStyle: 'medium',
    timeStyle: 'short',
  }).format(parsed);
}

export function isEventPast(
  dateTimeIso: string,
  now: Date = new Date(),
): boolean {
  const eventTimestamp = Date.parse(dateTimeIso);
  if (Number.isNaN(eventTimestamp)) {
    return true;
  }
  return eventTimestamp <= now.getTime();
}

export function isEventBookable(
  event: Pick<PublicEvent, 'dateTime' | 'seatsAvailable'>,
  now: Date = new Date(),
): boolean {
  return event.seatsAvailable > 0 && !isEventPast(event.dateTime, now);
}

export function canCancelBooking(
  booking: {
    status: PublicBookingWithEvent['status'];
    event: { dateTime: string };
  },
  now: Date = new Date(),
): boolean {
  return (
    booking.status === 'confirmed' && !isEventPast(booking.event.dateTime, now)
  );
}

export function normalizeEventSearchFilters(
  filters: EventSearchFilters,
): EventSearchFilters {
  const normalized: EventSearchFilters = {};

  const trimmedName = filters.name?.trim();
  if (trimmedName) {
    normalized.name = trimmedName;
  }

  const trimmedVenue = filters.venue?.trim();
  if (trimmedVenue) {
    normalized.venue = trimmedVenue;
  }

  const trimmedCategory = filters.category?.trim();
  if (trimmedCategory) {
    normalized.category = trimmedCategory;
  }

  const trimmedStartDate = filters.startDate?.trim();
  if (trimmedStartDate) {
    normalized.startDate = trimmedStartDate;
  }

  const trimmedEndDate = filters.endDate?.trim();
  if (trimmedEndDate) {
    normalized.endDate = trimmedEndDate;
  }

  if (
    typeof filters.minPrice === 'number' &&
    Number.isFinite(filters.minPrice) &&
    filters.minPrice >= 0
  ) {
    normalized.minPrice = filters.minPrice;
  }

  if (
    typeof filters.maxPrice === 'number' &&
    Number.isFinite(filters.maxPrice) &&
    filters.maxPrice >= 0
  ) {
    normalized.maxPrice = filters.maxPrice;
  }

  return normalized;
}
```

Create `frontend/src/schemas/booking.schema.ts`:
```typescript
import { z } from 'zod';

export function createBookTicketsSchema(seatsAvailable: number) {
  return z.object({
    tickets: z
      .number({ error: 'Tickets must be a whole number' })
      .int('Tickets must be a whole number')
      .min(1, 'Select at least 1 ticket')
      .max(seatsAvailable, `Cannot exceed ${seatsAvailable} available seats`),
  });
}

export interface BookTicketsFormValues {
  tickets: number;
}
```

- [ ] **Step 4: Run verification checks and commit Green**

Run from `frontend/`:
```powershell
node .\node_modules\prettier\bin\prettier.cjs --write .; node .\node_modules\typescript\bin\tsc --noEmit; node .\node_modules\eslint\bin\eslint.js . --max-warnings=0; node .\node_modules\prettier\bin\prettier.cjs --check .; node .\node_modules\vitest\vitest.mjs run tests/utils/event-helpers.test.ts tests/schemas/booking.schema.test.ts
```
Expected: All checks and 8 new tests pass.

Commit Green from repo root:
```powershell
git add frontend/src/types/booking.types.ts frontend/tests/mocks/handlers.ts frontend/src/utils/event-helpers.ts frontend/src/schemas/booking.schema.ts
[System.IO.File]::WriteAllText('.git/COMMIT_MSG_EV_T1_GREEN', "feat(frontend): add event domain helpers, booking schema, and BookingEventSummary ticketPrice`n`n`nCo-authored-by: Antigravity <AI@users.noreply.github.com>`n", [System.Text.UTF8Encoding]::new($false))
git commit --cleanup=verbatim -F .git/COMMIT_MSG_EV_T1_GREEN
Remove-Item .git/COMMIT_MSG_EV_T1_RED -ErrorAction SilentlyContinue
Remove-Item .git/COMMIT_MSG_EV_T1_GREEN -ErrorAction SilentlyContinue
```

---

### Task 2: Events & Bookings API Modules (`events.api.ts`, `bookings.api.ts`), Hooks (`use-events.ts`, `use-bookings.ts`), & QueryClient Retry Guard [TDD]

**Files:**
- Create: `frontend/src/services/events.api.ts`
- Create: `frontend/src/services/bookings.api.ts`
- Create: `frontend/src/hooks/use-events.ts`
- Create: `frontend/src/hooks/use-bookings.ts`
- Modify: `frontend/src/main.tsx:1-12`
- Test: `frontend/tests/services/events.api.test.ts`
- Test: `frontend/tests/services/bookings.api.test.ts`
- Test: `frontend/tests/hooks/use-events-bookings.test.tsx`

**Interfaces:**
- Consumes: `apiClient`, `queryKeys`, `normalizeEventSearchFilters`, `PublicEvent`, `EventSearchFilters`, `PublicBooking`, `PublicBookingWithEvent`, `BookTicketsInput`, `ApiClientError`
- Produces:
  - `fetchEvents(): Promise<PublicEvent[]>`, `searchEvents(filters: EventSearchFilters): Promise<PublicEvent[]>`, `fetchEventById(eventId: string): Promise<PublicEvent>` (`events.api.ts`)
  - `bookTickets(eventId: string, input: BookTicketsInput): Promise<PublicBooking>`, `fetchMyBookings(): Promise<PublicBookingWithEvent[]>`, `cancelBooking(bookingId: string): Promise<PublicBooking>` (`bookings.api.ts`)
  - `useEventsQuery(filters: EventSearchFilters)` (`use-events.ts`)
  - `useMyBookingsQuery()`, `useBookTicketsMutation()`, `useCancelBookingMutation()` (`use-bookings.ts`)

- [ ] **Step 1: Write failing tests for API services and React Query hooks**

Create `frontend/tests/services/events.api.test.ts`:
```typescript
import { http, HttpResponse } from 'msw';
import { describe, expect, it } from 'vitest';
import {
  fetchEventById,
  fetchEvents,
  searchEvents,
} from '../../src/services/events.api';
import { API_BASE_URL, mockEvents } from '../mocks/handlers';
import { server } from '../mocks/server';

describe('events.api', () => {
  it('fetchEvents retrieves GET /events and unwraps events array', async () => {
    const events = await fetchEvents();
    expect(events).toEqual(mockEvents);
  });

  it('searchEvents sends only normalized non-empty query parameters to GET /events/search', async () => {
    let capturedUrl = '';
    server.use(
      http.get(`${API_BASE_URL}/events/search`, ({ request }) => {
        capturedUrl = request.url;
        return HttpResponse.json({ events: mockEvents }, { status: 200 });
      }),
    );

    const events = await searchEvents({
      name: ' Golden ',
      venue: '',
      category: 'concert',
      startDate: '',
      minPrice: 10,
      maxPrice: 50,
    });

    const parsed = new URL(capturedUrl);
    expect(parsed.searchParams.get('name')).toBe('Golden');
    expect(parsed.searchParams.get('category')).toBe('concert');
    expect(parsed.searchParams.get('minPrice')).toBe('10');
    expect(parsed.searchParams.get('maxPrice')).toBe('50');
    expect(parsed.searchParams.has('venue')).toBe(false);
    expect(parsed.searchParams.has('startDate')).toBe(false);
    expect(events).toEqual(mockEvents);
  });

  it('fetchEventById retrieves GET /events/:id and unwraps event', async () => {
    server.use(
      http.get(`${API_BASE_URL}/events/${mockEvents[0].id}`, () => {
        return HttpResponse.json({ event: mockEvents[0] }, { status: 200 });
      }),
    );

    const event = await fetchEventById(mockEvents[0].id);
    expect(event).toEqual(mockEvents[0]);
  });
});
```

Create `frontend/tests/services/bookings.api.test.ts`:
```typescript
import { http, HttpResponse } from 'msw';
import { describe, expect, it } from 'vitest';
import {
  bookTickets,
  cancelBooking,
  fetchMyBookings,
} from '../../src/services/bookings.api';
import { API_BASE_URL, mockBookings, mockEvents } from '../mocks/handlers';
import { server } from '../mocks/server';

describe('bookings.api', () => {
  it('fetchMyBookings retrieves GET /bookings/me', async () => {
    const bookings = await fetchMyBookings();
    expect(bookings).toEqual(mockBookings);
  });

  it('bookTickets posts { tickets } to POST /events/:id/book and unwraps booking', async () => {
    let capturedBody: unknown;
    server.use(
      http.post(
        `${API_BASE_URL}/events/${mockEvents[0].id}/book`,
        async ({ request }) => {
          capturedBody = await request.json();
          return HttpResponse.json(
            { booking: mockBookings[0] },
            { status: 201 },
          );
        },
      ),
    );

    const booking = await bookTickets(mockEvents[0].id, { tickets: 2 });
    expect(capturedBody).toEqual({ tickets: 2 });
    expect(booking).toEqual(mockBookings[0]);
  });

  it('cancelBooking posts to POST /bookings/:id/cancel and propagates 409 error', async () => {
    server.use(
      http.post(`${API_BASE_URL}/bookings/b-1/cancel`, () => {
        return HttpResponse.json(
          { error: 'Booking is already cancelled' },
          { status: 409 },
        );
      }),
    );

    await expect(cancelBooking('b-1')).rejects.toMatchObject({
      name: 'ApiClientError',
      status: 409,
      message: 'Booking is already cancelled',
    });
  });
});
```

Create `frontend/tests/hooks/use-events-bookings.test.tsx`:
```tsx
import { QueryClientProvider } from '@tanstack/react-query';
import { act, renderHook, waitFor } from '@testing-library/react';
import { http, HttpResponse } from 'msw';
import type { ReactNode } from 'react';
import { MemoryRouter } from 'react-router-dom';
import { describe, expect, it } from 'vitest';
import { AuthProvider } from '../../src/context/AuthContext';
import {
  useBookTicketsMutation,
  useCancelBookingMutation,
  useMyBookingsQuery,
} from '../../src/hooks/use-bookings';
import { useEventsQuery } from '../../src/hooks/use-events';
import { API_BASE_URL, mockBookings, mockEvents } from '../mocks/handlers';
import { server } from '../mocks/server';
import { createTestQueryClient } from '../test-utils';

function createHookHarness() {
  const queryClient = createTestQueryClient();
  function Wrapper({ children }: { children: ReactNode }) {
    return (
      <QueryClientProvider client={queryClient}>
        <MemoryRouter>
          <AuthProvider>{children}</AuthProvider>
        </MemoryRouter>
      </QueryClientProvider>
    );
  }
  return { queryClient, Wrapper };
}

describe('useEventsQuery & useBookings hooks', () => {
  it('calls GET /events when filters are empty and GET /events/search when filters exist', async () => {
    let hitList = 0;
    let hitSearch = 0;

    server.use(
      http.get(`${API_BASE_URL}/events`, () => {
        hitList += 1;
        return HttpResponse.json({ events: mockEvents });
      }),
      http.get(`${API_BASE_URL}/events/search`, () => {
        hitSearch += 1;
        return HttpResponse.json({ events: mockEvents });
      }),
    );

    const { Wrapper } = createHookHarness();
    const { result, rerender } = renderHook(
      ({ filters }) => useEventsQuery(filters),
      {
        initialProps: { filters: { name: '   ' } },
        wrapper: Wrapper,
      },
    );

    await waitFor(() => expect(result.current.isSuccess).toBe(true));
    expect(hitList).toBe(1);
    expect(hitSearch).toBe(0);

    rerender({ filters: { name: 'Golden' } });
    await waitFor(() => expect(hitSearch).toBe(1));
  });

  it('useBookTicketsMutation and useCancelBookingMutation invalidate events and myBookings queries', async () => {
    let bookingsFetchCount = 0;
    let eventsFetchCount = 0;

    server.use(
      http.get(`${API_BASE_URL}/events`, () => {
        eventsFetchCount += 1;
        return HttpResponse.json({ events: mockEvents });
      }),
      http.get(`${API_BASE_URL}/bookings/me`, () => {
        bookingsFetchCount += 1;
        return HttpResponse.json({ bookings: mockBookings });
      }),
      http.post(`${API_BASE_URL}/events/${mockEvents[0].id}/book`, () => {
        return HttpResponse.json({ booking: mockBookings[0] }, { status: 201 });
      }),
      http.post(`${API_BASE_URL}/bookings/${mockBookings[0].id}/cancel`, () => {
        return HttpResponse.json(
          { booking: { ...mockBookings[0], status: 'cancelled' } },
          { status: 200 },
        );
      }),
    );

    const { Wrapper } = createHookHarness();
    const { result } = renderHook(
      () => ({
        events: useEventsQuery({}),
        bookings: useMyBookingsQuery(),
        book: useBookTicketsMutation(),
        cancel: useCancelBookingMutation(),
      }),
      { wrapper: Wrapper },
    );

    await waitFor(() => {
      expect(result.current.events.isSuccess).toBe(true);
      expect(result.current.bookings.isSuccess).toBe(true);
    });

    const initialEventsCount = eventsFetchCount;
    const initialBookingsCount = bookingsFetchCount;

    await act(async () => {
      await result.current.book.mutateAsync({
        eventId: mockEvents[0].id,
        input: { tickets: 1 },
      });
    });

    await waitFor(() => {
      expect(eventsFetchCount).toBeGreaterThan(initialEventsCount);
      expect(bookingsFetchCount).toBeGreaterThan(initialBookingsCount);
    });

    const afterBookEvents = eventsFetchCount;
    const afterBookBookings = bookingsFetchCount;

    await act(async () => {
      await result.current.cancel.mutateAsync(mockBookings[0].id);
    });

    await waitFor(() => {
      expect(eventsFetchCount).toBeGreaterThan(afterBookEvents);
      expect(bookingsFetchCount).toBeGreaterThan(afterBookBookings);
    });
  });
});
```

- [ ] **Step 2: Run targeted tests to verify they fail, then commit Red**

Run from `frontend/`:
```powershell
node .\node_modules\vitest\vitest.mjs run tests/services/events.api.test.ts tests/services/bookings.api.test.ts tests/hooks/use-events-bookings.test.tsx
```
Expected: FAIL (missing `events.api`, `bookings.api`, `use-events`, `use-bookings`).

Commit Red from repo root:
```powershell
git add frontend/tests/services/events.api.test.ts frontend/tests/services/bookings.api.test.ts frontend/tests/hooks/use-events-bookings.test.tsx
[System.IO.File]::WriteAllText('.git/COMMIT_MSG_EV_T2_RED', "test(frontend): add failing events/bookings API and React Query hook tests`n`n`nCo-authored-by: Antigravity <AI@users.noreply.github.com>`n", [System.Text.UTF8Encoding]::new($false))
git commit --cleanup=verbatim -F .git/COMMIT_MSG_EV_T2_RED
Remove-Item .git/COMMIT_MSG_EV_T2_RED -ErrorAction SilentlyContinue
```

- [ ] **Step 3: Implement `events.api.ts`, `bookings.api.ts`, `use-events.ts`, `use-bookings.ts`, and `main.tsx` retry guard**

Create `frontend/src/services/events.api.ts`:
```typescript
import type { EventSearchFilters, PublicEvent } from '../types/event.types';
import { normalizeEventSearchFilters } from '../utils/event-helpers';
import { apiClient } from './api-client';

interface EventsListResponse {
  events: PublicEvent[];
}

interface EventSingleResponse {
  event: PublicEvent;
}

export async function fetchEvents(): Promise<PublicEvent[]> {
  const response = await apiClient.get<EventsListResponse>('/events');
  return response.data.events;
}

export async function searchEvents(
  filters: EventSearchFilters,
): Promise<PublicEvent[]> {
  const params = normalizeEventSearchFilters(filters);
  const response = await apiClient.get<EventsListResponse>('/events/search', {
    params,
  });
  return response.data.events;
}

export async function fetchEventById(eventId: string): Promise<PublicEvent> {
  const response = await apiClient.get<EventSingleResponse>(
    `/events/${eventId}`,
  );
  return response.data.event;
}
```

Create `frontend/src/services/bookings.api.ts`:
```typescript
import type {
  BookTicketsInput,
  PublicBooking,
  PublicBookingWithEvent,
} from '../types/booking.types';
import { apiClient } from './api-client';

interface BookingSingleResponse {
  booking: PublicBooking;
}

interface MyBookingsResponse {
  bookings: PublicBookingWithEvent[];
}

export async function bookTickets(
  eventId: string,
  input: BookTicketsInput,
): Promise<PublicBooking> {
  const response = await apiClient.post<BookingSingleResponse>(
    `/events/${eventId}/book`,
    input,
  );
  return response.data.booking;
}

export async function fetchMyBookings(): Promise<PublicBookingWithEvent[]> {
  const response = await apiClient.get<MyBookingsResponse>('/bookings/me');
  return response.data.bookings;
}

export async function cancelBooking(bookingId: string): Promise<PublicBooking> {
  const response = await apiClient.post<BookingSingleResponse>(
    `/bookings/${bookingId}/cancel`,
  );
  return response.data.booking;
}
```

Create `frontend/src/hooks/use-events.ts`:
```typescript
import { useQuery } from '@tanstack/react-query';
import { fetchEvents, searchEvents } from '../services/events.api';
import { ApiClientError } from '../types/api.types';
import type { EventSearchFilters, PublicEvent } from '../types/event.types';
import { normalizeEventSearchFilters } from '../utils/event-helpers';
import { queryKeys } from './query-keys';

export function useEventsQuery(filters: EventSearchFilters) {
  const normalized = normalizeEventSearchFilters(filters);
  const hasFilters = Object.keys(normalized).length > 0;

  return useQuery<PublicEvent[], ApiClientError>({
    queryKey: hasFilters
      ? queryKeys.events.search(normalized)
      : queryKeys.events.list(),
    queryFn: () => (hasFilters ? searchEvents(normalized) : fetchEvents()),
  });
}
```

Create `frontend/src/hooks/use-bookings.ts`:
```typescript
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  bookTickets,
  cancelBooking,
  fetchMyBookings,
} from '../services/bookings.api';
import { ApiClientError } from '../types/api.types';
import type {
  BookTicketsInput,
  PublicBooking,
  PublicBookingWithEvent,
} from '../types/booking.types';
import { queryKeys } from './query-keys';

interface BookTicketsVariables {
  eventId: string;
  input: BookTicketsInput;
}

export function useMyBookingsQuery() {
  return useQuery<PublicBookingWithEvent[], ApiClientError>({
    queryKey: queryKeys.bookings.me(),
    queryFn: fetchMyBookings,
  });
}

function useInvalidateEventAndBookingQueries() {
  const queryClient = useQueryClient();
  return () =>
    Promise.all([
      queryClient.invalidateQueries({ queryKey: queryKeys.events.all }),
      queryClient.invalidateQueries({ queryKey: queryKeys.bookings.me() }),
    ]);
}

export function useBookTicketsMutation() {
  const invalidate = useInvalidateEventAndBookingQueries();

  return useMutation<PublicBooking, ApiClientError, BookTicketsVariables>({
    mutationFn: ({ eventId, input }) => bookTickets(eventId, input),
    onSuccess: invalidate,
  });
}

export function useCancelBookingMutation() {
  const invalidate = useInvalidateEventAndBookingQueries();

  return useMutation<PublicBooking, ApiClientError, string>({
    mutationFn: cancelBooking,
    onSuccess: invalidate,
  });
}
```

Update `frontend/src/main.tsx` so 4xx `ApiClientError` responses do not trigger unnecessary retries:
```tsx
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { BrowserRouter } from 'react-router-dom';
import App from './App';
import { AuthProvider } from './context/AuthContext';
import './index.css';
import { ApiClientError } from './types/api.types';

const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      retry: (failureCount, error) => {
        if (
          error instanceof ApiClientError &&
          error.status >= 400 &&
          error.status < 500
        ) {
          return false;
        }
        return failureCount < 2;
      },
    },
  },
});

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <QueryClientProvider client={queryClient}>
      <BrowserRouter>
        <AuthProvider>
          <App />
        </AuthProvider>
      </BrowserRouter>
    </QueryClientProvider>
  </StrictMode>,
);
```

- [ ] **Step 4: Run verification checks and commit Green**

Run from `frontend/`:
```powershell
node .\node_modules\prettier\bin\prettier.cjs --write .; node .\node_modules\typescript\bin\tsc --noEmit; node .\node_modules\eslint\bin\eslint.js . --max-warnings=0; node .\node_modules\prettier\bin\prettier.cjs --check .; node .\node_modules\vitest\vitest.mjs run tests/services/events.api.test.ts tests/services/bookings.api.test.ts tests/hooks/use-events-bookings.test.tsx
```
Expected: All 8 new tests pass; typecheck, lint, format pass.

Commit Green from repo root:
```powershell
git add frontend/src/services/events.api.ts frontend/src/services/bookings.api.ts frontend/src/hooks/use-events.ts frontend/src/hooks/use-bookings.ts frontend/src/main.tsx
[System.IO.File]::WriteAllText('.git/COMMIT_MSG_EV_T2_GREEN', "feat(frontend): add events and bookings API clients, hooks, and 4xx retry guard`n`n`nCo-authored-by: Antigravity <AI@users.noreply.github.com>`n", [System.Text.UTF8Encoding]::new($false))
git commit --cleanup=verbatim -F .git/COMMIT_MSG_EV_T2_GREEN
Remove-Item .git/COMMIT_MSG_EV_T2_GREEN -ErrorAction SilentlyContinue
```

---

### Task 3: Prestiva Event UI Components (`CategoryBrowser`, `EventFiltersBar`, `EventCard`, `BookTicketModal`) [TDD]

**Files:**
- Create: `frontend/src/components/CategoryBrowser.tsx`
- Create: `frontend/src/components/EventFiltersBar.tsx`
- Create: `frontend/src/components/EventCard.tsx`
- Create: `frontend/src/components/BookTicketModal.tsx`
- Test: `frontend/tests/components/event-card.test.tsx`
- Test: `frontend/tests/components/book-ticket-modal.test.tsx`

**Interfaces:**
- Consumes: `PublicEvent`, `EventSearchFilters`, `isEventBookable`, `isEventPast`, `formatCurrency`, `formatEventDateTime`, `createBookTicketsSchema`, `ErrorAlert`
- Produces:
  - `CategoryBrowser({ selectedCategory, onSelectCategory })`
  - `EventFiltersBar({ filters, onChange, onReset })`
  - `EventCard({ event, onBook })`
  - `BookTicketModal({ event, isOpen, isSubmitting, errorMessage, onClose, onConfirm })`

- [ ] **Step 1: Write failing tests for `EventCard` and `BookTicketModal`**

Create `frontend/tests/components/event-card.test.tsx`:
```tsx
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { EventCard } from '../../src/components/EventCard';
import type { PublicEvent } from '../../src/types/event.types';

const upcomingEvent: PublicEvent = {
  id: 'evt-1',
  eventCode: 'EVT-2027-001',
  name: 'Golden Hour Festival',
  venue: 'Rooftop, New York',
  category: 'concert',
  dateTime: '2027-05-16T21:00:00.000Z',
  ticketPrice: '24.00',
  seatsAvailable: 14,
};

describe('EventCard', () => {
  it('renders event metadata and enables Book button for upcoming available events', async () => {
    const user = userEvent.setup();
    const onBook = vi.fn();

    render(<EventCard event={upcomingEvent} onBook={onBook} />);

    expect(screen.getByText('Golden Hour Festival')).toBeInTheDocument();
    expect(screen.getByText('EVT-2027-001')).toBeInTheDocument();
    expect(screen.getByText('Rooftop, New York')).toBeInTheDocument();
    expect(screen.getByText('$24.00')).toBeInTheDocument();
    expect(screen.getByText('14 seats left')).toBeInTheDocument();

    const bookBtn = screen.getByRole('button', { name: /^book$/i });
    expect(bookBtn).toBeEnabled();
    await user.click(bookBtn);
    expect(onBook).toHaveBeenCalledWith(upcomingEvent);
  });

  it('disables Book button and shows Sold Out badge when seatsAvailable is 0', () => {
    render(
      <EventCard
        event={{ ...upcomingEvent, seatsAvailable: 0 }}
        onBook={vi.fn()}
      />,
    );

    expect(screen.getByText('Sold Out')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /book/i })).toBeDisabled();
  });

  it('disables Book button and shows Event Started badge when dateTime is in the past', () => {
    render(
      <EventCard
        event={{ ...upcomingEvent, dateTime: '2020-01-01T10:00:00.000Z' }}
        onBook={vi.fn()}
      />,
    );

    expect(screen.getByText('Event Started')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /book/i })).toBeDisabled();
  });
});
```

Create `frontend/tests/components/book-ticket-modal.test.tsx`:
```tsx
import { fireEvent, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { BookTicketModal } from '../../src/components/BookTicketModal';
import type { PublicEvent } from '../../src/types/event.types';

const sampleEvent: PublicEvent = {
  id: 'evt-1',
  eventCode: 'EVT-2027-001',
  name: 'Golden Hour Festival',
  venue: 'Rooftop, New York',
  category: 'concert',
  dateTime: '2027-05-16T21:00:00.000Z',
  ticketPrice: '24.00',
  seatsAvailable: 3,
};

describe('BookTicketModal', () => {
  it('increments/decrements ticket stepper and computes total price', async () => {
    const user = userEvent.setup();
    const onConfirm = vi.fn();

    render(
      <BookTicketModal
        event={sampleEvent}
        isOpen
        isSubmitting={false}
        errorMessage={null}
        onClose={vi.fn()}
        onConfirm={onConfirm}
      />,
    );

    expect(screen.getByRole('dialog')).toBeInTheDocument();
    expect(
      screen.getByRole('button', { name: /book now - \$24\.00/i }),
    ).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: /increase tickets/i }));
    expect(
      screen.getByRole('button', { name: /book now - \$48\.00/i }),
    ).toBeInTheDocument();

    await user.click(
      screen.getByRole('button', { name: /book now - \$48\.00/i }),
    );
    expect(onConfirm).toHaveBeenCalledWith(2);
  });

  it('validates whole integers <= seatsAvailable via Zod before calling onConfirm', async () => {
    const user = userEvent.setup();
    const onConfirm = vi.fn();

    render(
      <BookTicketModal
        event={sampleEvent}
        isOpen
        isSubmitting={false}
        errorMessage={null}
        onClose={vi.fn()}
        onConfirm={onConfirm}
      />,
    );

    const input = screen.getByLabelText(/ticket count/i);
    fireEvent.change(input, { target: { value: '5' } });
    await user.click(screen.getByRole('button', { name: /book now/i }));

    expect(
      await screen.findByText('Cannot exceed 3 available seats'),
    ).toBeInTheDocument();
    expect(onConfirm).not.toHaveBeenCalled();
  });

  it('displays server error banner and disables button while submitting', () => {
    render(
      <BookTicketModal
        event={sampleEvent}
        isOpen
        isSubmitting
        errorMessage="Not enough seats available"
        onClose={vi.fn()}
        onConfirm={vi.fn()}
      />,
    );

    expect(screen.getByRole('alert')).toHaveTextContent(
      'Not enough seats available',
    );
    expect(
      screen.getByRole('button', { name: /booking\.\.\./i }),
    ).toBeDisabled();
  });
});
```

- [ ] **Step 2: Run targeted tests to verify they fail, then commit Red**

Run from `frontend/`:
```powershell
node .\node_modules\vitest\vitest.mjs run tests/components/event-card.test.tsx tests/components/book-ticket-modal.test.tsx
```
Expected: FAIL (missing `EventCard` and `BookTicketModal`).

Commit Red from repo root:
```powershell
git add frontend/tests/components/event-card.test.tsx frontend/tests/components/book-ticket-modal.test.tsx
[System.IO.File]::WriteAllText('.git/COMMIT_MSG_EV_T3_RED', "test(frontend): add failing EventCard and BookTicketModal tests`n`n`nCo-authored-by: Antigravity <AI@users.noreply.github.com>`n", [System.Text.UTF8Encoding]::new($false))
git commit --cleanup=verbatim -F .git/COMMIT_MSG_EV_T3_RED
Remove-Item .git/COMMIT_MSG_EV_T3_RED -ErrorAction SilentlyContinue
```

- [ ] **Step 3: Implement `CategoryBrowser.tsx`, `EventFiltersBar.tsx`, `EventCard.tsx`, and `BookTicketModal.tsx`**

Create `frontend/src/components/CategoryBrowser.tsx`:
```tsx
import { Music, Presentation, Theater, Trophy } from 'lucide-react';
import type { ComponentType } from 'react';

interface CategoryTile {
  key: string;
  label: string;
  subtitle: string;
  badgeClass: string;
  Icon: ComponentType<{ className?: string }>;
}

const CATEGORY_TILES: CategoryTile[] = [
  {
    key: 'concert',
    label: 'Concerts',
    subtitle: 'Live music & festivals',
    badgeClass: 'bg-pastel-teal/30 text-teal-900',
    Icon: Music,
  },
  {
    key: 'conference',
    label: 'Conferences',
    subtitle: 'Tech summits & expos',
    badgeClass: 'bg-pastel-lilac/35 text-indigo-950',
    Icon: Presentation,
  },
  {
    key: 'sports',
    label: 'Sports',
    subtitle: 'Matches & tournaments',
    badgeClass: 'bg-pastel-sage/35 text-lime-950',
    Icon: Trophy,
  },
  {
    key: 'theatre',
    label: 'Theatre',
    subtitle: 'Stage shows & arts',
    badgeClass: 'bg-pastel-rose/35 text-rose-950',
    Icon: Theater,
  },
];

interface CategoryBrowserProps {
  selectedCategory: string;
  onSelectCategory: (category: string) => void;
}

export function CategoryBrowser({
  selectedCategory,
  onSelectCategory,
}: CategoryBrowserProps) {
  return (
    <section aria-label="Browse Categories" className="space-y-3">
      <div className="flex items-center justify-between">
        <h2 className="text-base font-semibold text-ink">Browse Categories</h2>
        {selectedCategory && (
          <button
            type="button"
            onClick={() => onSelectCategory('')}
            className="rounded-full border border-border bg-surface px-3 py-1 text-xs font-medium text-ink hover:bg-canvas transition cursor-pointer"
          >
            Browse All
          </button>
        )}
      </div>
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
        {CATEGORY_TILES.map(({ key, label, subtitle, badgeClass, Icon }) => {
          const isSelected =
            selectedCategory.toLowerCase() === key.toLowerCase();
          return (
            <button
              key={key}
              type="button"
              aria-pressed={isSelected}
              onClick={() => onSelectCategory(isSelected ? '' : key)}
              className={`rounded-2xl border p-4 text-left transition cursor-pointer ${
                isSelected
                  ? 'border-ink bg-card shadow-xs'
                  : 'border-border bg-surface hover:bg-card'
              }`}
            >
              <span
                className={`inline-flex h-9 w-9 items-center justify-center rounded-xl ${badgeClass}`}
              >
                <Icon className="h-4 w-4" aria-hidden="true" />
              </span>
              <p className="mt-3 text-sm font-semibold text-ink">{label}</p>
              <p className="text-xs text-muted">{subtitle}</p>
            </button>
          );
        })}
      </div>
    </section>
  );
}
```

Create `frontend/src/components/EventFiltersBar.tsx`:
```tsx
import { RotateCcw, Search } from 'lucide-react';
import type { EventSearchFilters } from '../types/event.types';

interface EventFiltersBarProps {
  filters: EventSearchFilters;
  onChange: (next: EventSearchFilters) => void;
  onReset: () => void;
}

const inputClass =
  'w-full rounded-2xl border border-border bg-surface px-3.5 py-2 text-sm text-ink placeholder:text-muted focus:border-ink focus:outline-none';

export function EventFiltersBar({
  filters,
  onChange,
  onReset,
}: EventFiltersBarProps) {
  const updateField = <K extends keyof EventSearchFilters>(
    key: K,
    value: EventSearchFilters[K],
  ) => {
    onChange({ ...filters, [key]: value });
  };

  return (
    <div className="rounded-2xl border border-border bg-surface p-4 space-y-3">
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
        <div>
          <label
            htmlFor="filter-name"
            className="block text-xs font-medium text-muted mb-1"
          >
            Event Name
          </label>
          <div className="relative">
            <Search
              className="h-3.5 w-3.5 text-muted absolute left-3.5 top-1/2 -translate-y-1/2"
              aria-hidden="true"
            />
            <input
              id="filter-name"
              type="text"
              placeholder="Search events..."
              value={filters.name ?? ''}
              onChange={(e) => updateField('name', e.target.value)}
              className={`${inputClass} pl-9`}
            />
          </div>
        </div>

        <div>
          <label
            htmlFor="filter-venue"
            className="block text-xs font-medium text-muted mb-1"
          >
            Venue
          </label>
          <input
            id="filter-venue"
            type="text"
            placeholder="Any city or venue"
            value={filters.venue ?? ''}
            onChange={(e) => updateField('venue', e.target.value)}
            className={inputClass}
          />
        </div>

        <div>
          <label
            htmlFor="filter-category"
            className="block text-xs font-medium text-muted mb-1"
          >
            Category
          </label>
          <input
            id="filter-category"
            type="text"
            placeholder="e.g. concert"
            value={filters.category ?? ''}
            onChange={(e) => updateField('category', e.target.value)}
            className={inputClass}
          />
        </div>

        <div className="grid grid-cols-2 gap-2">
          <div>
            <label
              htmlFor="filter-min-price"
              className="block text-xs font-medium text-muted mb-1"
            >
              Min Price
            </label>
            <input
              id="filter-min-price"
              type="number"
              min="0"
              step="0.01"
              placeholder="0"
              value={filters.minPrice ?? ''}
              onChange={(e) =>
                updateField(
                  'minPrice',
                  e.target.value === '' ? undefined : Number(e.target.value),
                )
              }
              className={inputClass}
            />
          </div>
          <div>
            <label
              htmlFor="filter-max-price"
              className="block text-xs font-medium text-muted mb-1"
            >
              Max Price
            </label>
            <input
              id="filter-max-price"
              type="number"
              min="0"
              step="0.01"
              placeholder="Any"
              value={filters.maxPrice ?? ''}
              onChange={(e) =>
                updateField(
                  'maxPrice',
                  e.target.value === '' ? undefined : Number(e.target.value),
                )
              }
              className={inputClass}
            />
          </div>
        </div>
      </div>

      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3">
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 flex-1 max-w-lg">
          <div>
            <label
              htmlFor="filter-start-date"
              className="block text-xs font-medium text-muted mb-1"
            >
              From Date
            </label>
            <input
              id="filter-start-date"
              type="date"
              value={filters.startDate ?? ''}
              onChange={(e) => updateField('startDate', e.target.value)}
              className={inputClass}
            />
          </div>
          <div>
            <label
              htmlFor="filter-end-date"
              className="block text-xs font-medium text-muted mb-1"
            >
              To Date
            </label>
            <input
              id="filter-end-date"
              type="date"
              value={filters.endDate ?? ''}
              onChange={(e) => updateField('endDate', e.target.value)}
              className={inputClass}
            />
          </div>
        </div>

        <button
          type="button"
          onClick={onReset}
          className="inline-flex items-center gap-1.5 rounded-full border border-border bg-card px-4 py-2 text-xs font-medium text-ink hover:bg-canvas transition cursor-pointer self-start sm:self-auto"
        >
          <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
          Reset Filters
        </button>
      </div>
    </div>
  );
}
```

Create `frontend/src/components/EventCard.tsx`:
```tsx
import { Calendar, MapPin, Tag, Users } from 'lucide-react';
import type { PublicEvent } from '../types/event.types';
import {
  formatCurrency,
  formatEventDateTime,
  isEventBookable,
  isEventPast,
} from '../utils/event-helpers';

interface EventCardProps {
  event: PublicEvent;
  onBook: (event: PublicEvent) => void;
}

export function EventCard({ event, onBook }: EventCardProps) {
  const past = isEventPast(event.dateTime);
  const soldOut = event.seatsAvailable === 0;
  const bookable = isEventBookable(event);

  return (
    <article className="rounded-3xl border border-border bg-card p-5 flex flex-col justify-between gap-4 shadow-xs">
      <div className="space-y-3">
        <div className="flex items-center justify-between gap-2">
          <span className="inline-flex items-center gap-1 rounded-full border border-border bg-surface px-2.5 py-0.5 text-xs font-medium text-ink capitalize">
            <Tag className="h-3 w-3 text-accent" aria-hidden="true" />
            {event.category}
          </span>
          <span className="text-xs font-mono text-muted">
            {event.eventCode}
          </span>
        </div>

        <div>
          <h3 className="text-lg font-semibold text-ink leading-snug">
            {event.name}
          </h3>
          <div className="mt-2 space-y-1 text-xs text-muted">
            <p className="flex items-center gap-1.5">
              <Calendar className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
              <span>{formatEventDateTime(event.dateTime)}</span>
            </p>
            <p className="flex items-center gap-1.5">
              <MapPin className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
              <span>{event.venue}</span>
            </p>
          </div>
        </div>
      </div>

      <div className="border-t border-border pt-4 flex items-center justify-between gap-3">
        <div>
          <p className="text-lg font-semibold text-ink">
            {formatCurrency(event.ticketPrice)}
          </p>
          {past ? (
            <p className="text-xs font-medium text-rose-700">Event Started</p>
          ) : soldOut ? (
            <p className="text-xs font-medium text-rose-700">Sold Out</p>
          ) : (
            <p className="text-xs text-muted inline-flex items-center gap-1">
              <Users className="h-3 w-3" aria-hidden="true" />
              {event.seatsAvailable} seats left
            </p>
          )}
        </div>

        <button
          type="button"
          disabled={!bookable}
          onClick={() => onBook(event)}
          className="rounded-full bg-charcoal px-5 py-2 text-sm font-medium text-white hover:bg-charcoal-hover disabled:bg-border disabled:text-muted disabled:cursor-not-allowed transition cursor-pointer"
        >
          Book
        </button>
      </div>
    </article>
  );
}
```

Create `frontend/src/components/BookTicketModal.tsx`:
```tsx
import { zodResolver } from '@hookform/resolvers/zod';
import { Minus, Plus, X } from 'lucide-react';
import { useEffect } from 'react';
import { useForm, useWatch } from 'react-hook-form';
import {
  type BookTicketsFormValues,
  createBookTicketsSchema,
} from '../schemas/booking.schema';
import type { PublicEvent } from '../types/event.types';
import { formatCurrency, formatEventDateTime } from '../utils/event-helpers';
import { ErrorAlert } from './ErrorAlert';

interface BookTicketModalProps {
  event: PublicEvent | null;
  isOpen: boolean;
  isSubmitting: boolean;
  errorMessage?: string | null;
  onClose: () => void;
  onConfirm: (tickets: number) => void;
}

export function BookTicketModal({
  event,
  isOpen,
  isSubmitting,
  errorMessage,
  onClose,
  onConfirm,
}: BookTicketModalProps) {
  const maxSeats = event?.seatsAvailable ?? 1;
  const schema = createBookTicketsSchema(maxSeats);

  const {
    register,
    control,
    setValue,
    reset,
    handleSubmit,
    formState: { errors },
  } = useForm<BookTicketsFormValues>({
    resolver: zodResolver(schema),
    defaultValues: { tickets: 1 },
  });

  useEffect(() => {
    if (isOpen) {
      reset({ tickets: 1 });
    }
  }, [isOpen, event?.id, reset]);

  const currentTickets = useWatch({ control, name: 'tickets' });

  if (!isOpen || !event) {
    return null;
  }

  const safeTicketCount =
    typeof currentTickets === 'number' &&
    Number.isFinite(currentTickets) &&
    currentTickets >= 1
      ? currentTickets
      : 1;
  const totalAmount = safeTicketCount * Number(event.ticketPrice);

  const adjustTickets = (delta: number) => {
    const next = Math.min(maxSeats, Math.max(1, safeTicketCount + delta));
    setValue('tickets', next, { shouldValidate: true });
  };

  const onSubmit = (values: BookTicketsFormValues) => {
    if (isSubmitting) {
      return;
    }
    onConfirm(values.tickets);
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-ink/40 p-4">
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="book-modal-title"
        className="w-full max-w-md rounded-3xl border border-border bg-card p-6 shadow-lg space-y-5"
      >
        <div className="flex items-start justify-between gap-4">
          <div>
            <p className="text-xs font-medium uppercase tracking-wider text-muted">
              {event.eventCode}
            </p>
            <h2
              id="book-modal-title"
              className="text-xl font-semibold text-ink"
            >
              {event.name}
            </h2>
            <p className="text-xs text-muted mt-0.5">
              {formatEventDateTime(event.dateTime)} · {event.venue}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close modal"
            className="rounded-full border border-border p-1.5 text-muted hover:text-ink cursor-pointer"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>

        <form onSubmit={handleSubmit(onSubmit)} noValidate className="space-y-4">
          <ErrorAlert message={errorMessage} />

          <div className="rounded-2xl border border-border bg-surface p-4 space-y-3">
            <div className="flex items-center justify-between">
              <label
                htmlFor="booking-ticket-count"
                className="text-sm font-medium text-ink"
              >
                Ticket Count
              </label>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => adjustTickets(-1)}
                  disabled={safeTicketCount <= 1 || isSubmitting}
                  aria-label="Decrease tickets"
                  className="inline-flex h-8 w-8 items-center justify-center rounded-full border border-border bg-card text-ink disabled:opacity-40 cursor-pointer"
                >
                  <Minus className="h-3.5 w-3.5" aria-hidden="true" />
                </button>
                <input
                  id="booking-ticket-count"
                  type="number"
                  min={1}
                  max={event.seatsAvailable}
                  aria-describedby={
                    errors.tickets ? 'booking-ticket-error' : undefined
                  }
                  className="w-16 rounded-xl border border-border bg-card px-2 py-1 text-center text-sm font-semibold text-ink"
                  {...register('tickets', { valueAsNumber: true })}
                />
                <button
                  type="button"
                  onClick={() => adjustTickets(1)}
                  disabled={
                    safeTicketCount >= event.seatsAvailable || isSubmitting
                  }
                  aria-label="Increase tickets"
                  className="inline-flex h-8 w-8 items-center justify-center rounded-full border border-border bg-card text-ink disabled:opacity-40 cursor-pointer"
                >
                  <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                </button>
              </div>
            </div>

            {errors.tickets && (
              <p id="booking-ticket-error" className="text-xs text-rose-600">
                {errors.tickets.message}
              </p>
            )}

            <div className="border-t border-border pt-3 flex items-center justify-between text-sm">
              <span className="text-muted">
                {formatCurrency(event.ticketPrice)} × {safeTicketCount}
              </span>
              <span className="font-semibold text-ink">
                Total: {formatCurrency(totalAmount)}
              </span>
            </div>
          </div>

          <button
            type="submit"
            disabled={isSubmitting}
            className="w-full rounded-full bg-charcoal px-5 py-2.5 text-sm font-medium text-white hover:bg-charcoal-hover disabled:opacity-60 transition cursor-pointer"
          >
            {isSubmitting
              ? 'Booking...'
              : `Book Now - ${formatCurrency(totalAmount)}`}
          </button>
        </form>
      </div>
    </div>
  );
}
```

- [ ] **Step 4: Run verification checks and commit Green**

Run from `frontend/`:
```powershell
node .\node_modules\prettier\bin\prettier.cjs --write .; node .\node_modules\typescript\bin\tsc --noEmit; node .\node_modules\eslint\bin\eslint.js . --max-warnings=0; node .\node_modules\prettier\bin\prettier.cjs --check .; node .\node_modules\vitest\vitest.mjs run tests/components/event-card.test.tsx tests/components/book-ticket-modal.test.tsx
```
Expected: All checks and 6 new tests pass.

Commit Green from repo root:
```powershell
git add frontend/src/components/CategoryBrowser.tsx frontend/src/components/EventFiltersBar.tsx frontend/src/components/EventCard.tsx frontend/src/components/BookTicketModal.tsx
[System.IO.File]::WriteAllText('.git/COMMIT_MSG_EV_T3_GREEN', "feat(frontend): add CategoryBrowser, EventFiltersBar, EventCard, and BookTicketModal`n`n`nCo-authored-by: Antigravity <AI@users.noreply.github.com>`n", [System.Text.UTF8Encoding]::new($false))
git commit --cleanup=verbatim -F .git/COMMIT_MSG_EV_T3_GREEN
Remove-Item .git/COMMIT_MSG_EV_T3_GREEN -ErrorAction SilentlyContinue
```

---

### Task 4: `EventsDashboardPage` Integration [TDD]

**Files:**
- Modify: `frontend/src/pages/EventsDashboardPage.tsx:1-7`
- Test: `frontend/tests/pages/events-dashboard-page.test.tsx`

**Interfaces:**
- Consumes: `useEventsQuery`, `useBookTicketsMutation`, `CategoryBrowser`, `EventFiltersBar`, `EventCard`, `BookTicketModal`, `ErrorAlert`
- Produces: Complete `EventsDashboardPage` rendered inside `/events` with unconditional `<h1>Events Dashboard</h1>`, interactive search/category filters, event grid, empty/loading/error states, booking modal flow, and confirmation banner.

- [ ] **Step 1: Write failing integration tests for `EventsDashboardPage`**

Create `frontend/tests/pages/events-dashboard-page.test.tsx`:
```tsx
import { screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { http, HttpResponse } from 'msw';
import { beforeEach, describe, expect, it } from 'vitest';
import App from '../../src/App';
import { setStoredAuth } from '../../src/services/auth-storage';
import type { PublicEvent } from '../../src/types/event.types';
import { API_BASE_URL, mockBookings } from '../mocks/handlers';
import { server } from '../mocks/server';
import { renderWithProviders } from '../test-utils';

const sampleEvents: PublicEvent[] = [
  {
    id: '11111111-1111-4111-8111-111111111111',
    eventCode: 'EVT-UP-1',
    name: 'Golden Hour Festival',
    venue: 'Rooftop, New York',
    category: 'concert',
    dateTime: '2027-05-16T21:00:00.000Z',
    ticketPrice: '24.00',
    seatsAvailable: 14,
  },
  {
    id: '22222222-2222-4222-8222-222222222222',
    eventCode: 'EVT-SOLD-2',
    name: 'Sold Out Tech Expo',
    venue: 'Convention Center',
    category: 'conference',
    dateTime: '2027-06-01T10:00:00.000Z',
    ticketPrice: '50.00',
    seatsAvailable: 0,
  },
  {
    id: '33333333-3333-4333-8333-333333333333',
    eventCode: 'EVT-PAST-3',
    name: 'Yesterday Theatre',
    venue: 'Grand Hall',
    category: 'theatre',
    dateTime: '2020-01-01T19:00:00.000Z',
    ticketPrice: '35.00',
    seatsAvailable: 10,
  },
];

describe('EventsDashboardPage', () => {
  beforeEach(() => {
    setStoredAuth({
      token: 'user-jwt',
      user: {
        id: 'u1',
        name: 'Alex Harry',
        email: 'alex@example.com',
        role: 'user',
      },
    });
  });

  it('renders events and disables Book buttons on sold-out and past events', async () => {
    server.use(
      http.get(`${API_BASE_URL}/events`, () =>
        HttpResponse.json({ events: sampleEvents }),
      ),
    );

    renderWithProviders(<App />, { initialEntries: ['/events'] });

    expect(
      screen.getByRole('heading', { name: /events dashboard/i }),
    ).toBeInTheDocument();

    expect(
      await screen.findByText('Golden Hour Festival'),
    ).toBeInTheDocument();
    expect(screen.getByText('Sold Out Tech Expo')).toBeInTheDocument();
    expect(screen.getByText('Yesterday Theatre')).toBeInTheDocument();

    const bookButtons = screen.getAllByRole('button', { name: /^book$/i });
    expect(bookButtons[0]).toBeEnabled();
    expect(bookButtons[1]).toBeDisabled();
    expect(bookButtons[2]).toBeDisabled();
  });

  it('filters events via CategoryBrowser and search inputs using GET /events/search', async () => {
    const user = userEvent.setup();
    let capturedCategory = '';
    let capturedName = '';

    server.use(
      http.get(`${API_BASE_URL}/events`, () =>
        HttpResponse.json({ events: sampleEvents }),
      ),
      http.get(`${API_BASE_URL}/events/search`, ({ request }) => {
        const url = new URL(request.url);
        capturedCategory = url.searchParams.get('category') ?? '';
        capturedName = url.searchParams.get('name') ?? '';
        const filtered = sampleEvents.filter((e) =>
          capturedCategory ? e.category === capturedCategory : true,
        );
        return HttpResponse.json({ events: filtered });
      }),
    );

    renderWithProviders(<App />, { initialEntries: ['/events'] });

    await screen.findByText('Golden Hour Festival');
    await user.click(screen.getByRole('button', { name: /concerts/i }));

    await waitFor(() => expect(capturedCategory).toBe('concert'));
    expect(screen.queryByText('Sold Out Tech Expo')).not.toBeInTheDocument();

    await user.type(screen.getByLabelText(/event name/i), 'Golden');
    await waitFor(() => expect(capturedName).toBe('Golden'));

    await user.click(screen.getByRole('button', { name: /reset filters/i }));
    expect(await screen.findByText('Sold Out Tech Expo')).toBeInTheDocument();
  });

  it('opens booking modal, submits POST /events/:id/book, shows confirmation, and refreshes events', async () => {
    const user = userEvent.setup();
    let available = 14;
    let bookedTickets = 0;

    server.use(
      http.get(`${API_BASE_URL}/events`, () =>
        HttpResponse.json({
          events: [{ ...sampleEvents[0], seatsAvailable: available }],
        }),
      ),
      http.post(
        `${API_BASE_URL}/events/${sampleEvents[0].id}/book`,
        async ({ request }) => {
          const body = (await request.json()) as { tickets: number };
          bookedTickets = body.tickets;
          available -= body.tickets;
          return HttpResponse.json(
            {
              booking: {
                ...mockBookings[0],
                tickets: body.tickets,
                totalPrice: '48.00',
              },
            },
            { status: 201 },
          );
        },
      ),
    );

    renderWithProviders(<App />, { initialEntries: ['/events'] });

    await screen.findByText('Golden Hour Festival');
    await user.click(screen.getByRole('button', { name: /^book$/i }));

    expect(screen.getByRole('dialog')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: /increase tickets/i }));
    await user.click(screen.getByRole('button', { name: /book now/i }));

    expect(bookedTickets).toBe(2);
    await waitFor(() => {
      expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    });
    expect(
      await screen.findByText(/booked 2 ticket\(s\) for golden hour festival/i),
    ).toBeInTheDocument();
    expect(await screen.findByText('12 seats left')).toBeInTheDocument();
  });

  it('keeps booking modal open and renders server 409 error inline on failure', async () => {
    const user = userEvent.setup();

    server.use(
      http.get(`${API_BASE_URL}/events`, () =>
        HttpResponse.json({ events: [sampleEvents[0]] }),
      ),
      http.post(`${API_BASE_URL}/events/${sampleEvents[0].id}/book`, () =>
        HttpResponse.json(
          { error: 'Not enough seats available' },
          { status: 409 },
        ),
      ),
    );

    renderWithProviders(<App />, { initialEntries: ['/events'] });

    await screen.findByText('Golden Hour Festival');
    await user.click(screen.getByRole('button', { name: /^book$/i }));
    await user.click(screen.getByRole('button', { name: /book now/i }));

    expect(await screen.findByRole('alert')).toHaveTextContent(
      'Not enough seats available',
    );
    expect(screen.getByRole('dialog')).toBeInTheDocument();
  });
});
```

- [ ] **Step 2: Run test to verify it fails, then commit Red**

Run from `frontend/`:
```powershell
node .\node_modules\vitest\vitest.mjs run tests/pages/events-dashboard-page.test.tsx
```
Expected: FAIL (placeholder `EventsDashboardPage` renders only `<h1>Events Dashboard</h1>`).

Commit Red from repo root:
```powershell
git add frontend/tests/pages/events-dashboard-page.test.tsx
[System.IO.File]::WriteAllText('.git/COMMIT_MSG_EV_T4_RED', "test(frontend): add failing EventsDashboardPage integration tests`n`n`nCo-authored-by: Antigravity <AI@users.noreply.github.com>`n", [System.Text.UTF8Encoding]::new($false))
git commit --cleanup=verbatim -F .git/COMMIT_MSG_EV_T4_RED
Remove-Item .git/COMMIT_MSG_EV_T4_RED -ErrorAction SilentlyContinue
```

- [ ] **Step 3: Implement `frontend/src/pages/EventsDashboardPage.tsx`**

Replace `frontend/src/pages/EventsDashboardPage.tsx`:
```tsx
import { CheckCircle2 } from 'lucide-react';
import { useState } from 'react';
import { BookTicketModal } from '../components/BookTicketModal';
import { CategoryBrowser } from '../components/CategoryBrowser';
import { ErrorAlert } from '../components/ErrorAlert';
import { EventCard } from '../components/EventCard';
import { EventFiltersBar } from '../components/EventFiltersBar';
import { useBookTicketsMutation } from '../hooks/use-bookings';
import { useEventsQuery } from '../hooks/use-events';
import type { EventSearchFilters, PublicEvent } from '../types/event.types';

export function EventsDashboardPage() {
  const [filters, setFilters] = useState<EventSearchFilters>({});
  const [selectedEvent, setSelectedEvent] = useState<PublicEvent | null>(null);
  const [confirmationMessage, setConfirmationMessage] = useState<string | null>(
    null,
  );

  const eventsQuery = useEventsQuery(filters);
  const bookMutation = useBookTicketsMutation();

  const handleOpenBooking = (event: PublicEvent) => {
    bookMutation.reset();
    setConfirmationMessage(null);
    setSelectedEvent(event);
  };

  const handleCloseModal = () => {
    bookMutation.reset();
    setSelectedEvent(null);
  };

  const handleConfirmBooking = (tickets: number) => {
    if (!selectedEvent) {
      return;
    }
    const targetName = selectedEvent.name;
    bookMutation.mutate(
      { eventId: selectedEvent.id, input: { tickets } },
      {
        onSuccess: (booking) => {
          setSelectedEvent(null);
          setConfirmationMessage(
            `Booked ${booking.tickets} ticket(s) for ${targetName} (Total: $${booking.totalPrice}).`,
          );
        },
      },
    );
  };

  const events = eventsQuery.data ?? [];

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight text-ink">
          Events Dashboard
        </h1>
        <p className="mt-1 text-sm text-muted">
          Discover upcoming concerts, conferences, sports, and theatre shows.
        </p>
      </div>

      {confirmationMessage && (
        <div
          role="status"
          className="flex items-center gap-2.5 rounded-2xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-900"
        >
          <CheckCircle2
            className="h-4 w-4 shrink-0 text-emerald-600"
            aria-hidden="true"
          />
          <span>{confirmationMessage}</span>
        </div>
      )}

      <CategoryBrowser
        selectedCategory={filters.category ?? ''}
        onSelectCategory={(category) =>
          setFilters((prev) => ({ ...prev, category }))
        }
      />

      <EventFiltersBar
        filters={filters}
        onChange={setFilters}
        onReset={() => setFilters({})}
      />

      <ErrorAlert message={eventsQuery.error?.message} />

      {eventsQuery.isLoading ? (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {[1, 2, 3].map((slot) => (
            <div
              key={slot}
              className="h-48 rounded-3xl border border-border bg-surface animate-pulse"
            />
          ))}
        </div>
      ) : events.length === 0 ? (
        <div className="rounded-3xl border border-border bg-surface p-10 text-center text-sm text-muted">
          No events match your current filters.
        </div>
      ) : (
        <section
          aria-label="All Events"
          className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4"
        >
          {events.map((event) => (
            <EventCard
              key={event.id}
              event={event}
              onBook={handleOpenBooking}
            />
          ))}
        </section>
      )}

      <BookTicketModal
        event={selectedEvent}
        isOpen={selectedEvent !== null}
        isSubmitting={bookMutation.isPending}
        errorMessage={bookMutation.error?.message}
        onClose={handleCloseModal}
        onConfirm={handleConfirmBooking}
      />
    </div>
  );
}
```

- [ ] **Step 4: Run verification checks and commit Green**

Run from `frontend/`:
```powershell
node .\node_modules\prettier\bin\prettier.cjs --write .; node .\node_modules\typescript\bin\tsc --noEmit; node .\node_modules\eslint\bin\eslint.js . --max-warnings=0; node .\node_modules\prettier\bin\prettier.cjs --check .; node .\node_modules\vitest\vitest.mjs run tests/pages/events-dashboard-page.test.tsx
```
Expected: All 4 new tests pass; typecheck, lint, format pass.

Commit Green from repo root:
```powershell
git add frontend/src/pages/EventsDashboardPage.tsx
[System.IO.File]::WriteAllText('.git/COMMIT_MSG_EV_T4_GREEN', "feat(frontend): implement EventsDashboardPage with filters and booking modal`n`n`nCo-authored-by: Antigravity <AI@users.noreply.github.com>`n", [System.Text.UTF8Encoding]::new($false))
git commit --cleanup=verbatim -F .git/COMMIT_MSG_EV_T4_GREEN
Remove-Item .git/COMMIT_MSG_EV_T4_GREEN -ErrorAction SilentlyContinue
```

---

### Task 5: `BookingCard` & `MyBookingsPage` with Cancellation Flow [TDD]

**Files:**
- Create: `frontend/src/components/BookingCard.tsx`
- Modify: `frontend/src/pages/MyBookingsPage.tsx:1-7`
- Test: `frontend/tests/pages/my-bookings-page.test.tsx`

**Interfaces:**
- Consumes: `useMyBookingsQuery`, `useCancelBookingMutation`, `canCancelBooking`, `formatCurrency`, `formatEventDateTime`, `ErrorAlert`
- Produces: Complete `BookingCard` component and `MyBookingsPage` rendering confirmed/cancelled/past bookings with conditional `"Cancel"` button (`status === 'confirmed' && !isEventPast(event.dateTime)`).

- [ ] **Step 1: Write failing integration tests for `BookingCard` & `MyBookingsPage`**

Create `frontend/tests/pages/my-bookings-page.test.tsx`:
```tsx
import { screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { http, HttpResponse } from 'msw';
import { beforeEach, describe, expect, it } from 'vitest';
import App from '../../src/App';
import { setStoredAuth } from '../../src/services/auth-storage';
import type { PublicBookingWithEvent } from '../../src/types/booking.types';
import { API_BASE_URL } from '../mocks/handlers';
import { server } from '../mocks/server';
import { renderWithProviders } from '../test-utils';

const sampleBookings: PublicBookingWithEvent[] = [
  {
    id: 'b-upcoming',
    userId: 'u1',
    eventId: 'e1',
    tickets: 2,
    totalPrice: '48.00',
    bookedAt: '2026-12-12T10:00:00.000Z',
    status: 'confirmed',
    event: {
      id: 'e1',
      eventCode: 'EVT-UP-1',
      name: 'Golden Hour Festival',
      venue: 'Rooftop, New York',
      category: 'concert',
      dateTime: '2027-05-16T21:00:00.000Z',
      ticketPrice: '24.00',
    },
  },
  {
    id: 'b-cancelled',
    userId: 'u1',
    eventId: 'e2',
    tickets: 1,
    totalPrice: '30.00',
    bookedAt: '2026-12-11T10:00:00.000Z',
    status: 'cancelled',
    event: {
      id: 'e2',
      eventCode: 'EVT-CAN-2',
      name: 'Spring Design Summit',
      venue: 'Hall B',
      category: 'conference',
      dateTime: '2027-07-01T14:00:00.000Z',
      ticketPrice: '30.00',
    },
  },
  {
    id: 'b-past',
    userId: 'u1',
    eventId: 'e3',
    tickets: 3,
    totalPrice: '90.00',
    bookedAt: '2019-12-01T10:00:00.000Z',
    status: 'confirmed',
    event: {
      id: 'e3',
      eventCode: 'EVT-PAST-3',
      name: 'Past Symphony Night',
      venue: 'Civic Theatre',
      category: 'theatre',
      dateTime: '2020-01-01T19:00:00.000Z',
      ticketPrice: '30.00',
    },
  },
];

describe('MyBookingsPage', () => {
  beforeEach(() => {
    setStoredAuth({
      token: 'user-jwt',
      user: {
        id: 'u1',
        name: 'Alex Harry',
        email: 'alex@example.com',
        role: 'user',
      },
    });
  });

  it('shows empty state with link to Events when user has no bookings', async () => {
    server.use(
      http.get(`${API_BASE_URL}/bookings/me`, () =>
        HttpResponse.json({ bookings: [] }),
      ),
    );

    renderWithProviders(<App />, { initialEntries: ['/bookings'] });

    expect(
      screen.getByRole('heading', { name: /my bookings/i }),
    ).toBeInTheDocument();
    expect(
      await screen.findByText(/you have no bookings yet/i),
    ).toBeInTheDocument();
    expect(
      screen.getByRole('link', { name: /browse events/i }),
    ).toHaveAttribute('href', '/events');
  });

  it('shows Cancel button only for confirmed upcoming bookings', async () => {
    server.use(
      http.get(`${API_BASE_URL}/bookings/me`, () =>
        HttpResponse.json({ bookings: sampleBookings }),
      ),
    );

    renderWithProviders(<App />, { initialEntries: ['/bookings'] });

    expect(
      await screen.findByText('Golden Hour Festival'),
    ).toBeInTheDocument();
    expect(screen.getByText('Spring Design Summit')).toBeInTheDocument();
    expect(screen.getByText('Past Symphony Night')).toBeInTheDocument();

    const cancelButtons = screen.getAllByRole('button', { name: /^cancel$/i });
    expect(cancelButtons).toHaveLength(1);
  });

  it('cancels a confirmed upcoming booking via POST /bookings/:id/cancel and refreshes the list', async () => {
    const user = userEvent.setup();
    let currentBookings = [...sampleBookings];

    server.use(
      http.get(`${API_BASE_URL}/bookings/me`, () =>
        HttpResponse.json({ bookings: currentBookings }),
      ),
      http.post(`${API_BASE_URL}/bookings/b-upcoming/cancel`, () => {
        currentBookings = currentBookings.map((b) =>
          b.id === 'b-upcoming' ? { ...b, status: 'cancelled' } : b,
        );
        return HttpResponse.json({
          booking: currentBookings[0],
        });
      }),
    );

    renderWithProviders(<App />, { initialEntries: ['/bookings'] });

    await screen.findByText('Golden Hour Festival');
    await user.click(screen.getByRole('button', { name: /^cancel$/i }));

    await waitFor(() => {
      expect(
        screen.queryByRole('button', { name: /^cancel$/i }),
      ).not.toBeInTheDocument();
    });
  });

  it('displays server error banner inline if cancellation fails', async () => {
    const user = userEvent.setup();

    server.use(
      http.get(`${API_BASE_URL}/bookings/me`, () =>
        HttpResponse.json({ bookings: [sampleBookings[0]] }),
      ),
      http.post(`${API_BASE_URL}/bookings/b-upcoming/cancel`, () =>
        HttpResponse.json(
          { error: 'Cannot cancel past event' },
          { status: 400 },
        ),
      ),
    );

    renderWithProviders(<App />, { initialEntries: ['/bookings'] });

    await screen.findByText('Golden Hour Festival');
    await user.click(screen.getByRole('button', { name: /^cancel$/i }));

    expect(await screen.findByRole('alert')).toHaveTextContent(
      'Cannot cancel past event',
    );
  });
});
```

- [ ] **Step 2: Run test to verify it fails, then commit Red**

Run from `frontend/`:
```powershell
node .\node_modules\vitest\vitest.mjs run tests/pages/my-bookings-page.test.tsx
```
Expected: FAIL (placeholder `MyBookingsPage` renders only `<h1>My Bookings</h1>`).

Commit Red from repo root:
```powershell
git add frontend/tests/pages/my-bookings-page.test.tsx
[System.IO.File]::WriteAllText('.git/COMMIT_MSG_EV_T5_RED', "test(frontend): add failing MyBookingsPage integration tests`n`n`nCo-authored-by: Antigravity <AI@users.noreply.github.com>`n", [System.Text.UTF8Encoding]::new($false))
git commit --cleanup=verbatim -F .git/COMMIT_MSG_EV_T5_RED
Remove-Item .git/COMMIT_MSG_EV_T5_RED -ErrorAction SilentlyContinue
```

- [ ] **Step 3: Implement `BookingCard.tsx` and `MyBookingsPage.tsx`**

Create `frontend/src/components/BookingCard.tsx`:
```tsx
import { Calendar, MapPin, Ticket } from 'lucide-react';
import type { PublicBookingWithEvent } from '../types/booking.types';
import {
  canCancelBooking,
  formatCurrency,
  formatEventDateTime,
} from '../utils/event-helpers';

interface BookingCardProps {
  booking: PublicBookingWithEvent;
  isCancelling: boolean;
  onCancel: (bookingId: string) => void;
}

export function BookingCard({
  booking,
  isCancelling,
  onCancel,
}: BookingCardProps) {
  const showCancel = canCancelBooking(booking);
  const isConfirmed = booking.status === 'confirmed';

  return (
    <article className="rounded-3xl border border-border bg-card p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4 shadow-xs">
      <div className="space-y-2">
        <div className="flex flex-wrap items-center gap-2">
          <span
            className={`rounded-full px-2.5 py-0.5 text-xs font-medium capitalize ${
              isConfirmed
                ? 'bg-pastel-sage/35 text-lime-950'
                : 'bg-surface text-muted border border-border'
            }`}
          >
            {booking.status}
          </span>
          <span className="text-xs font-mono text-muted">
            {booking.event.eventCode}
          </span>
        </div>

        <h2 className="text-lg font-semibold text-ink">
          {booking.event.name}
        </h2>

        <div className="flex flex-wrap gap-x-4 gap-y-1 text-xs text-muted">
          <span className="inline-flex items-center gap-1">
            <Calendar className="h-3.5 w-3.5" aria-hidden="true" />
            {formatEventDateTime(booking.event.dateTime)}
          </span>
          <span className="inline-flex items-center gap-1">
            <MapPin className="h-3.5 w-3.5" aria-hidden="true" />
            {booking.event.venue}
          </span>
          <span className="inline-flex items-center gap-1">
            <Ticket className="h-3.5 w-3.5" aria-hidden="true" />
            {booking.tickets} ticket(s)
          </span>
        </div>
      </div>

      <div className="flex sm:flex-col items-center sm:items-end justify-between gap-3 shrink-0">
        <div className="sm:text-right">
          <p className="text-lg font-semibold text-ink">
            {formatCurrency(booking.totalPrice)}
          </p>
          <p className="text-xs text-muted">
            Booked {formatEventDateTime(booking.bookedAt)}
          </p>
        </div>

        {showCancel && (
          <button
            type="button"
            disabled={isCancelling}
            onClick={() => onCancel(booking.id)}
            className="rounded-full border border-border bg-surface px-4 py-1.5 text-xs font-medium text-ink hover:bg-canvas disabled:opacity-50 transition cursor-pointer"
          >
            {isCancelling ? 'Cancelling...' : 'Cancel'}
          </button>
        )}
      </div>
    </article>
  );
}
```

Replace `frontend/src/pages/MyBookingsPage.tsx`:
```tsx
import { useState } from 'react';
import { Link } from 'react-router-dom';
import { BookingCard } from '../components/BookingCard';
import { ErrorAlert } from '../components/ErrorAlert';
import {
  useCancelBookingMutation,
  useMyBookingsQuery,
} from '../hooks/use-bookings';

export function MyBookingsPage() {
  const [cancellingId, setCancellingId] = useState<string | null>(null);
  const bookingsQuery = useMyBookingsQuery();
  const cancelMutation = useCancelBookingMutation();

  const handleCancel = (bookingId: string) => {
    setCancellingId(bookingId);
    cancelMutation.mutate(bookingId, {
      onSettled: () => {
        setCancellingId(null);
      },
    });
  };

  const bookings = bookingsQuery.data ?? [];

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight text-ink">
          My Bookings
        </h1>
        <p className="mt-1 text-sm text-muted">
          Review your confirmed tickets and manage upcoming reservations.
        </p>
      </div>

      <ErrorAlert
        message={bookingsQuery.error?.message ?? cancelMutation.error?.message}
      />

      {bookingsQuery.isLoading ? (
        <div className="space-y-3">
          {[1, 2].map((slot) => (
            <div
              key={slot}
              className="h-32 rounded-3xl border border-border bg-surface animate-pulse"
            />
          ))}
        </div>
      ) : bookings.length === 0 ? (
        <div className="rounded-3xl border border-border bg-surface p-10 text-center space-y-3">
          <p className="text-sm text-muted">You have no bookings yet.</p>
          <Link
            to="/events"
            className="inline-flex items-center justify-center rounded-full bg-charcoal px-5 py-2 text-sm font-medium text-white hover:bg-charcoal-hover transition"
          >
            Browse Events
          </Link>
        </div>
      ) : (
        <div className="space-y-3">
          {bookings.map((booking) => (
            <BookingCard
              key={booking.id}
              booking={booking}
              isCancelling={
                cancelMutation.isPending && cancellingId === booking.id
              }
              onCancel={handleCancel}
            />
          ))}
        </div>
      )}
    </div>
  );
}
```

- [ ] **Step 4: Run full frontend & backend verification, then commit Green**

Run from `frontend/`:
```powershell
node .\node_modules\prettier\bin\prettier.cjs --write .; node .\node_modules\typescript\bin\tsc --noEmit; node .\node_modules\eslint\bin\eslint.js . --max-warnings=0; node .\node_modules\prettier\bin\prettier.cjs --check .; node .\node_modules\vitest\vitest.mjs run; node .\node_modules\vite\bin\vite.js build
```
Expected: All frontend tests, typecheck, ESLint, Prettier, and Vite build pass with 0 errors/warnings.

Run from `backend/`:
```powershell
node .\node_modules\typescript\bin\tsc --noEmit; node .\node_modules\vitest\vitest.mjs run
```
Expected: Backend typecheck + 10 test files (104 tests) pass.

Commit Green from repo root:
```powershell
git add frontend/src/components/BookingCard.tsx frontend/src/pages/MyBookingsPage.tsx
[System.IO.File]::WriteAllText('.git/COMMIT_MSG_EV_T5_GREEN', "feat(frontend): implement BookingCard and MyBookingsPage with cancellation flow`n`n`nCo-authored-by: Antigravity <AI@users.noreply.github.com>`n", [System.Text.UTF8Encoding]::new($false))
git commit --cleanup=verbatim -F .git/COMMIT_MSG_EV_T5_GREEN
Remove-Item .git/COMMIT_MSG_EV_T5_GREEN -ErrorAction SilentlyContinue
```
