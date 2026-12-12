# Admin Panel UI Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Build the Prestiva-styled Admin Panel (`/admin`) enabling admin users to create, edit, delete events, and add seats—with strict Zod validation, inline `409 Conflict` duplicate `eventCode` / booking-constraint feedback, accessible modals, and TDD coverage.

**Architecture:** `src/utils/event-helpers.ts` handles `datetime-local` <-> ISO conversion cleanly. `src/schemas/admin-event.schema.ts` validates full event payloads (`eventCode`, `name`, `venue`, `category`, `dateTime`, `ticketPrice`, `seatsAvailable`) and `addSeats` payloads matching `backend/src/controllers/event.controller.ts`. `src/services/events.api.ts` adds `createEvent`, `updateEvent`, `deleteEvent`, and `addEventSeats`, wrapped by TanStack Query mutations in `src/hooks/use-admin-events.ts` invalidating both `events` and `bookings.me()`. `AdminPanelPage` composes `AdminEventFormModal` and `AddSeatsModal` with an unconditional `<h1>Admin Panel</h1>` heading.

**Tech Stack:** React 19, TypeScript (strict), Tailwind CSS v4, React Router v7, Axios, TanStack React Query v5, React Hook Form + `@hookform/resolvers/zod`, Zod v4, Lucide React, Vitest, React Testing Library, user-event, MSW v2.

**Spec:** [docs/superpowers/specs/2026-12-12-frontend-stack-design.md](../specs/2026-12-12-frontend-stack-design.md) (Phase 4 — Admin Panel UI)

## Global Constraints

- Strict TypeScript (`"strict": true`, no `any`, no `@ts-ignore`).
- File naming: `kebab-case` for non-component files (`admin-event.schema.ts`, `use-admin-events.ts`, `event-helpers.ts`, `events.api.ts`) and `PascalCase` for React components, pages, and TypeScript types.
- Keep business logic and raw HTTP calls out of React components (`AGENTS.md`).
- Always render `<h1>Admin Panel</h1>` unconditionally above loading/error/content states so route-guard assertions remain synchronous.
- Strict Red-Green-Refactor TDD: failing tests first, verify failure, commit Red (`test(...): ...`), minimal implementation, verify typecheck + lint (`--max-warnings=0`) + format check + tests + build, commit Green (`feat(...): ...`).
- Every AI-assisted commit must include two blank lines followed by `Co-authored-by: Antigravity <AI@users.noreply.github.com>`.
- NEVER read, print, commit, or modify `.env` files.
- On Windows PowerShell 5.1, use `;` (not `&&`), run local `frontend/node_modules` binaries directly if `npm.cmd` hits sandbox EPERM, and write commit messages in UTF-8 without BOM.

---

### Task 1: Admin Event Helpers, Zod Schemas (`admin-event.schema.ts`), & Admin API Methods (`events.api.ts`) [TDD]

**Files:**
- Modify: `frontend/src/utils/event-helpers.ts:95-108`
- Create: `frontend/src/schemas/admin-event.schema.ts`
- Modify: `frontend/src/services/events.api.ts:1-36`
- Modify: `frontend/tests/utils/event-helpers.test.ts:100-122`
- Create: `frontend/tests/schemas/admin-event.schema.test.ts`
- Modify: `frontend/tests/services/events.api.test.ts:45-68`

**Interfaces:**
- Consumes: `CreateEventInput`, `UpdateEventInput`, `AddSeatsInput`, `PublicEvent` (`src/types/event.types.ts`), `apiClient` (`src/services/api-client.ts`)
- Produces:
  - `toDateTimeLocalInputValue(isoString: string): string` & `dateTimeLocalToIso(localValue: string): string` (`event-helpers.ts`)
  - `adminEventFormSchema`, `AdminEventFormValues`, `addSeatsSchema`, `AddSeatsFormValues` (`admin-event.schema.ts`)
  - `createEvent(input: CreateEventInput): Promise<PublicEvent>`
  - `updateEvent(eventId: string, input: UpdateEventInput): Promise<PublicEvent>`
  - `deleteEvent(eventId: string): Promise<{ message: string }>`
  - `addEventSeats(eventId: string, input: AddSeatsInput): Promise<PublicEvent>`

- [ ] **Step 1: Write failing tests for datetime-local helpers, admin event schemas, and admin API wrappers**

Append to `frontend/tests/utils/event-helpers.test.ts` (before final `});`):
```typescript
  it('converts between ISO timestamps and datetime-local input strings', () => {
    const iso = '2027-05-16T21:00:00.000Z';
    const localInput = toDateTimeLocalInputValue(iso);
    expect(localInput).toMatch(/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/);
    expect(Date.parse(dateTimeLocalToIso(localInput))).toBe(Date.parse(iso));
    expect(toDateTimeLocalInputValue('invalid')).toBe('');
  });
```

Create `frontend/tests/schemas/admin-event.schema.test.ts`:
```typescript
import { describe, expect, it } from 'vitest';
import {
  addSeatsSchema,
  adminEventFormSchema,
} from '../../src/schemas/admin-event.schema';

describe('admin-event schemas', () => {
  describe('adminEventFormSchema', () => {
    it('trims valid event fields and accepts up to 2 decimal places on ticketPrice', () => {
      const result = adminEventFormSchema.safeParse({
        eventCode: '  EVT-2027-99  ',
        name: '  Autumn Jazz  ',
        venue: '  Blue Note  ',
        category: '  concert ',
        dateTime: '2027-10-12T20:00',
        ticketPrice: 49.95,
        seatsAvailable: 120,
      });

      expect(result.success).toBe(true);
      if (result.success) {
        expect(result.data.eventCode).toBe('EVT-2027-99');
        expect(result.data.name).toBe('Autumn Jazz');
        expect(result.data.ticketPrice).toBe(49.95);
        expect(result.data.seatsAvailable).toBe(120);
      }
    });

    it('rejects blank fields, invalid dateTime, negative/3-decimal prices, and fractional/negative seats', () => {
      const invalid = adminEventFormSchema.safeParse({
        eventCode: ' ',
        name: '',
        venue: '',
        category: '',
        dateTime: 'not-a-date',
        ticketPrice: 12.345,
        seatsAvailable: 1.5,
      });

      expect(invalid.success).toBe(false);
      if (!invalid.success) {
        const fields = invalid.error.flatten().fieldErrors;
        expect(fields.eventCode).toBeDefined();
        expect(fields.name).toBeDefined();
        expect(fields.venue).toBeDefined();
        expect(fields.category).toBeDefined();
        expect(fields.dateTime).toBeDefined();
        expect(fields.ticketPrice).toBeDefined();
        expect(fields.seatsAvailable).toBeDefined();
      }
    });
  });

  describe('addSeatsSchema', () => {
    it('requires whole integer >= 1', () => {
      expect(addSeatsSchema.safeParse({ seats: 10 }).success).toBe(true);
      expect(addSeatsSchema.safeParse({ seats: 0 }).success).toBe(false);
      expect(addSeatsSchema.safeParse({ seats: 2.5 }).success).toBe(false);
      expect(addSeatsSchema.safeParse({ seats: Number.NaN }).success).toBe(
        false,
      );
    });
  });
});
```

Append admin API tests to `frontend/tests/services/events.api.test.ts`:
```typescript
  it('createEvent, updateEvent, addEventSeats, and deleteEvent hit the admin endpoints', async () => {
    let createdBody: unknown;
    let updatedBody: unknown;
    let addedBody: unknown;

    server.use(
      http.post(`${API_BASE_URL}/events`, async ({ request }) => {
        createdBody = await request.json();
        return HttpResponse.json({ event: mockEvents[0] }, { status: 201 });
      }),
      http.put(
        `${API_BASE_URL}/events/${mockEvents[0].id}`,
        async ({ request }) => {
          updatedBody = await request.json();
          return HttpResponse.json(
            { event: { ...mockEvents[0], name: 'Updated Name' } },
            { status: 200 },
          );
        },
      ),
      http.post(
        `${API_BASE_URL}/events/${mockEvents[0].id}/add-seats`,
        async ({ request }) => {
          addedBody = await request.json();
          return HttpResponse.json(
            { event: { ...mockEvents[0], seatsAvailable: 24 } },
            { status: 200 },
          );
        },
      ),
      http.delete(`${API_BASE_URL}/events/${mockEvents[0].id}`, () => {
        return HttpResponse.json({ message: 'Event deleted' }, { status: 200 });
      }),
    );

    const created = await createEvent({
      eventCode: 'EVT-NEW',
      name: 'New Event',
      venue: 'Venue',
      category: 'concert',
      dateTime: '2027-06-01T19:00:00.000Z',
      ticketPrice: 25,
      seatsAvailable: 50,
    });
    expect(created).toEqual(mockEvents[0]);
    expect(createdBody).toMatchObject({ eventCode: 'EVT-NEW' });

    const updated = await updateEvent(mockEvents[0].id, {
      name: 'Updated Name',
    });
    expect(updated.name).toBe('Updated Name');
    expect(updatedBody).toEqual({ name: 'Updated Name' });

    const withSeats = await addEventSeats(mockEvents[0].id, { seats: 10 });
    expect(withSeats.seatsAvailable).toBe(24);
    expect(addedBody).toEqual({ seats: 10 });

    const deleted = await deleteEvent(mockEvents[0].id);
    expect(deleted).toEqual({ message: 'Event deleted' });
  });
```

- [ ] **Step 2: Run targeted tests to verify they fail, then commit Red**

Run from `frontend/`:
```powershell
node .\node_modules\vitest\vitest.mjs run tests/utils/event-helpers.test.ts tests/schemas/admin-event.schema.test.ts tests/services/events.api.test.ts
```
Expected: FAIL (missing `toDateTimeLocalInputValue`, `admin-event.schema`, and admin API exports).

Commit Red from repo root:
```powershell
git add frontend/tests/utils/event-helpers.test.ts frontend/tests/schemas/admin-event.schema.test.ts frontend/tests/services/events.api.test.ts
[System.IO.File]::WriteAllText('.git/COMMIT_MSG_AD_T1_RED', "test(frontend): add failing admin event schema, helper, and API tests`n`n`nCo-authored-by: Antigravity <AI@users.noreply.github.com>`n", [System.Text.UTF8Encoding]::new($false))
git commit --cleanup=verbatim -F .git/COMMIT_MSG_AD_T1_RED
Remove-Item .git/COMMIT_MSG_AD_T1_RED -ErrorAction SilentlyContinue
```

- [ ] **Step 3: Implement helpers, schemas, and admin API methods**

Append to `frontend/src/utils/event-helpers.ts`:
```typescript
function padTwoDigits(value: number): string {
  return String(value).padStart(2, '0');
}

export function toDateTimeLocalInputValue(isoString: string): string {
  const date = new Date(isoString);
  if (Number.isNaN(date.getTime())) {
    return '';
  }

  return `${date.getFullYear()}-${padTwoDigits(date.getMonth() + 1)}-${padTwoDigits(date.getDate())}T${padTwoDigits(date.getHours())}:${padTwoDigits(date.getMinutes())}`;
}

export function dateTimeLocalToIso(localValue: string): string {
  const parsed = new Date(localValue);
  if (Number.isNaN(parsed.getTime())) {
    return localValue;
  }
  return parsed.toISOString();
}
```

Create `frontend/src/schemas/admin-event.schema.ts`:
```typescript
import { z } from 'zod';

const MAX_TICKET_PRICE = 99_999_999.99;

export const adminEventFormSchema = z.object({
  eventCode: z.string().trim().min(1, 'Event code is required'),
  name: z.string().trim().min(1, 'Event name is required'),
  venue: z.string().trim().min(1, 'Venue is required'),
  category: z.string().trim().min(1, 'Category is required'),
  dateTime: z
    .string()
    .trim()
    .min(1, 'Valid date and time is required')
    .refine(
      (v) => !Number.isNaN(Date.parse(v)),
      'Valid date and time is required',
    ),
  ticketPrice: z
    .number({ error: 'Ticket price must be a non-negative number' })
    .finite('Ticket price must be a valid number')
    .min(0, 'Ticket price cannot be negative')
    .max(MAX_TICKET_PRICE, 'Ticket price exceeds maximum supported value')
    .refine(
      (val) => /^\d+(\.\d{1,2})?$/.test(String(val)),
      'Ticket price can have at most 2 decimal places',
    ),
  seatsAvailable: z
    .number({ error: 'Seats available must be a whole integer' })
    .int('Seats available must be a whole integer')
    .min(0, 'Seats available cannot be negative'),
});

export const addSeatsSchema = z.object({
  seats: z
    .number({ error: 'Seats must be a whole integer' })
    .int('Seats must be a whole integer')
    .min(1, 'Add at least 1 seat'),
});

export type AdminEventFormValues = z.infer<typeof adminEventFormSchema>;
export type AddSeatsFormValues = z.infer<typeof addSeatsSchema>;
```

Update `frontend/src/services/events.api.ts` to add `createEvent`, `updateEvent`, `deleteEvent`, `addEventSeats`:
```typescript
import type {
  AddSeatsInput,
  CreateEventInput,
  EventSearchFilters,
  PublicEvent,
  UpdateEventInput,
} from '../types/event.types';
import { normalizeEventSearchFilters } from '../utils/event-helpers';
import { apiClient } from './api-client';

interface EventsListResponse {
  events: PublicEvent[];
}

interface EventSingleResponse {
  event: PublicEvent;
}

interface DeleteEventResponse {
  message: string;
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
    `/events/${encodeURIComponent(eventId)}`,
  );
  return response.data.event;
}

export async function createEvent(
  input: CreateEventInput,
): Promise<PublicEvent> {
  const response = await apiClient.post<EventSingleResponse>('/events', input);
  return response.data.event;
}

export async function updateEvent(
  eventId: string,
  input: UpdateEventInput,
): Promise<PublicEvent> {
  const response = await apiClient.put<EventSingleResponse>(
    `/events/${encodeURIComponent(eventId)}`,
    input,
  );
  return response.data.event;
}

export async function deleteEvent(
  eventId: string,
): Promise<DeleteEventResponse> {
  const response = await apiClient.delete<DeleteEventResponse>(
    `/events/${encodeURIComponent(eventId)}`,
  );
  return response.data;
}

export async function addEventSeats(
  eventId: string,
  input: AddSeatsInput,
): Promise<PublicEvent> {
  const response = await apiClient.post<EventSingleResponse>(
    `/events/${encodeURIComponent(eventId)}/add-seats`,
    input,
  );
  return response.data.event;
}
```

- [ ] **Step 4: Run checks and commit Green**

Run from `frontend/`:
```powershell
node .\node_modules\prettier\bin\prettier.cjs --write .; node .\node_modules\typescript\bin\tsc --noEmit; node .\node_modules\eslint\bin\eslint.js . --max-warnings=0; node .\node_modules\prettier\bin\prettier.cjs --check .; node .\node_modules\vitest\vitest.mjs run tests/utils/event-helpers.test.ts tests/schemas/admin-event.schema.test.ts tests/services/events.api.test.ts
```
Expected: All checks and tests pass.

Commit Green from repo root:
```powershell
git add frontend/src/utils/event-helpers.ts frontend/src/schemas/admin-event.schema.ts frontend/src/services/events.api.ts
[System.IO.File]::WriteAllText('.git/COMMIT_MSG_AD_T1_GREEN', "feat(frontend): add admin event schemas, datetime helpers, and admin API methods`n`n`nCo-authored-by: Antigravity <AI@users.noreply.github.com>`n", [System.Text.UTF8Encoding]::new($false))
git commit --cleanup=verbatim -F .git/COMMIT_MSG_AD_T1_GREEN
Remove-Item .git/COMMIT_MSG_AD_T1_GREEN -ErrorAction SilentlyContinue
```

---

### Task 2: Admin React Query Mutation Hooks (`use-admin-events.ts`) [TDD]

**Files:**
- Create: `frontend/src/hooks/use-admin-events.ts`
- Test: `frontend/tests/hooks/use-admin-events.test.tsx`

**Interfaces:**
- Consumes: `createEvent`, `updateEvent`, `deleteEvent`, `addEventSeats` (`events.api.ts`), `queryKeys` (`query-keys.ts`)
- Produces:
  - `useCreateEventMutation()`
  - `useUpdateEventMutation()`
  - `useDeleteEventMutation()`
  - `useAddSeatsMutation()`

- [ ] **Step 1: Write failing tests for `use-admin-events.ts`**

Create `frontend/tests/hooks/use-admin-events.test.tsx`:
```tsx
import { QueryClientProvider } from '@tanstack/react-query';
import { act, renderHook, waitFor } from '@testing-library/react';
import { http, HttpResponse } from 'msw';
import type { ReactNode } from 'react';
import { MemoryRouter } from 'react-router-dom';
import { describe, expect, it } from 'vitest';
import { AuthProvider } from '../../src/context/AuthContext';
import {
  useAddSeatsMutation,
  useCreateEventMutation,
  useDeleteEventMutation,
  useUpdateEventMutation,
} from '../../src/hooks/use-admin-events';
import { useMyBookingsQuery } from '../../src/hooks/use-bookings';
import { useEventsQuery } from '../../src/hooks/use-events';
import { API_BASE_URL, mockBookings, mockEvents } from '../mocks/handlers';
import { server } from '../mocks/server';
import { createTestQueryClient } from '../test-utils';

function createHarness() {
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
  return { Wrapper };
}

describe('useAdminEvents hooks', () => {
  it('invalidates events and bookings queries after create, update, addSeats, and delete mutations', async () => {
    let eventsReads = 0;
    let bookingsReads = 0;

    server.use(
      http.get(`${API_BASE_URL}/events`, () => {
        eventsReads += 1;
        return HttpResponse.json({ events: mockEvents });
      }),
      http.get(`${API_BASE_URL}/bookings/me`, () => {
        bookingsReads += 1;
        return HttpResponse.json({ bookings: mockBookings });
      }),
      http.post(`${API_BASE_URL}/events`, () =>
        HttpResponse.json({ event: mockEvents[0] }, { status: 201 }),
      ),
      http.put(`${API_BASE_URL}/events/${mockEvents[0].id}`, () =>
        HttpResponse.json({ event: mockEvents[0] }, { status: 200 }),
      ),
      http.post(`${API_BASE_URL}/events/${mockEvents[0].id}/add-seats`, () =>
        HttpResponse.json({ event: mockEvents[0] }, { status: 200 }),
      ),
      http.delete(`${API_BASE_URL}/events/${mockEvents[0].id}`, () =>
        HttpResponse.json({ message: 'Event deleted' }, { status: 200 }),
      ),
    );

    const { Wrapper } = createHarness();
    const { result } = renderHook(
      () => ({
        events: useEventsQuery({}),
        bookings: useMyBookingsQuery(),
        create: useCreateEventMutation(),
        update: useUpdateEventMutation(),
        addSeats: useAddSeatsMutation(),
        remove: useDeleteEventMutation(),
      }),
      { wrapper: Wrapper },
    );

    await waitFor(() => {
      expect(result.current.events.isSuccess).toBe(true);
      expect(result.current.bookings.isSuccess).toBe(true);
    });

    const baseEvents = eventsReads;
    const baseBookings = bookingsReads;

    await act(async () => {
      await result.current.create.mutateAsync({
        eventCode: 'EVT-NEW',
        name: 'New',
        venue: 'Hall',
        category: 'concert',
        dateTime: '2027-05-16T21:00:00.000Z',
        ticketPrice: 20,
        seatsAvailable: 10,
      });
    });

    await waitFor(() => {
      expect(eventsReads).toBe(baseEvents + 1);
      expect(bookingsReads).toBe(baseBookings + 1);
    });

    await act(async () => {
      await result.current.update.mutateAsync({
        eventId: mockEvents[0].id,
        input: { name: 'Edited' },
      });
    });

    await waitFor(() => expect(eventsReads).toBe(baseEvents + 2));

    await act(async () => {
      await result.current.addSeats.mutateAsync({
        eventId: mockEvents[0].id,
        input: { seats: 5 },
      });
    });

    await waitFor(() => expect(eventsReads).toBe(baseEvents + 3));

    await act(async () => {
      await result.current.remove.mutateAsync(mockEvents[0].id);
    });

    await waitFor(() => expect(eventsReads).toBe(baseEvents + 4));
  });
});
```

- [ ] **Step 2: Run test to verify it fails, then commit Red**

Run from `frontend/`:
```powershell
node .\node_modules\vitest\vitest.mjs run tests/hooks/use-admin-events.test.tsx
```
Expected: FAIL (missing `use-admin-events`).

Commit Red from repo root:
```powershell
git add frontend/tests/hooks/use-admin-events.test.tsx
[System.IO.File]::WriteAllText('.git/COMMIT_MSG_AD_T2_RED', "test(frontend): add failing admin event mutation hook tests`n`n`nCo-authored-by: Antigravity <AI@users.noreply.github.com>`n", [System.Text.UTF8Encoding]::new($false))
git commit --cleanup=verbatim -F .git/COMMIT_MSG_AD_T2_RED
Remove-Item .git/COMMIT_MSG_AD_T2_RED -ErrorAction SilentlyContinue
```

- [ ] **Step 3: Implement `frontend/src/hooks/use-admin-events.ts`**

Create `frontend/src/hooks/use-admin-events.ts`:
```typescript
import { useMutation, useQueryClient } from '@tanstack/react-query';
import {
  addEventSeats,
  createEvent,
  deleteEvent,
  updateEvent,
} from '../services/events.api';
import { ApiClientError } from '../types/api.types';
import type {
  AddSeatsInput,
  CreateEventInput,
  PublicEvent,
  UpdateEventInput,
} from '../types/event.types';
import { queryKeys } from './query-keys';

interface UpdateEventVariables {
  eventId: string;
  input: UpdateEventInput;
}

interface AddSeatsVariables {
  eventId: string;
  input: AddSeatsInput;
}

function useInvalidateEventCaches() {
  const queryClient = useQueryClient();
  return () =>
    Promise.all([
      queryClient.invalidateQueries({ queryKey: queryKeys.events.all }),
      queryClient.invalidateQueries({ queryKey: queryKeys.bookings.me() }),
    ]);
}

export function useCreateEventMutation() {
  const invalidate = useInvalidateEventCaches();
  return useMutation<PublicEvent, ApiClientError, CreateEventInput>({
    mutationFn: createEvent,
    onSuccess: invalidate,
  });
}

export function useUpdateEventMutation() {
  const invalidate = useInvalidateEventCaches();
  return useMutation<PublicEvent, ApiClientError, UpdateEventVariables>({
    mutationFn: ({ eventId, input }) => updateEvent(eventId, input),
    onSuccess: invalidate,
  });
}

export function useDeleteEventMutation() {
  const invalidate = useInvalidateEventCaches();
  return useMutation<{ message: string }, ApiClientError, string>({
    mutationFn: deleteEvent,
    onSuccess: invalidate,
  });
}

export function useAddSeatsMutation() {
  const invalidate = useInvalidateEventCaches();
  return useMutation<PublicEvent, ApiClientError, AddSeatsVariables>({
    mutationFn: ({ eventId, input }) => addEventSeats(eventId, input),
    onSuccess: invalidate,
  });
}
```

- [ ] **Step 4: Run checks and commit Green**

Run from `frontend/`:
```powershell
node .\node_modules\prettier\bin\prettier.cjs --write .; node .\node_modules\typescript\bin\tsc --noEmit; node .\node_modules\eslint\bin\eslint.js . --max-warnings=0; node .\node_modules\prettier\bin\prettier.cjs --check .; node .\node_modules\vitest\vitest.mjs run tests/hooks/use-admin-events.test.tsx
```
Expected: Test passes cleanly.

Commit Green from repo root:
```powershell
git add frontend/src/hooks/use-admin-events.ts
[System.IO.File]::WriteAllText('.git/COMMIT_MSG_AD_T2_GREEN', "feat(frontend): add admin event React Query mutation hooks`n`n`nCo-authored-by: Antigravity <AI@users.noreply.github.com>`n", [System.Text.UTF8Encoding]::new($false))
git commit --cleanup=verbatim -F .git/COMMIT_MSG_AD_T2_GREEN
Remove-Item .git/COMMIT_MSG_AD_T2_GREEN -ErrorAction SilentlyContinue
```

---

### Task 3: Admin Modals (`AdminEventFormModal.tsx`, `AddSeatsModal.tsx`) [TDD]

**Files:**
- Create: `frontend/src/components/AdminEventFormModal.tsx`
- Create: `frontend/src/components/AddSeatsModal.tsx`
- Test: `frontend/tests/components/admin-modals.test.tsx`

**Interfaces:**
- Consumes: `FormInput`, `ErrorAlert`, `adminEventFormSchema`, `addSeatsSchema`, `toDateTimeLocalInputValue`, `dateTimeLocalToIso`, `CreateEventInput`, `PublicEvent`
- Produces:
  - `AdminEventFormModal({ event, isOpen, isSubmitting, errorMessage, onClose, onSubmit })`
  - `AddSeatsModal({ event, isOpen, isSubmitting, errorMessage, onClose, onConfirm })`

- [ ] **Step 1: Write failing tests for `AdminEventFormModal` and `AddSeatsModal`**

Create `frontend/tests/components/admin-modals.test.tsx`:
```tsx
import { fireEvent, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { AddSeatsModal } from '../../src/components/AddSeatsModal';
import { AdminEventFormModal } from '../../src/components/AdminEventFormModal';
import type { PublicEvent } from '../../src/types/event.types';

const existingEvent: PublicEvent = {
  id: 'evt-1',
  eventCode: 'EVT-100',
  name: 'Golden Hour Festival',
  venue: 'Rooftop, New York',
  category: 'concert',
  dateTime: '2027-05-16T21:00:00.000Z',
  ticketPrice: '24.50',
  seatsAvailable: 14,
};

describe('Admin Modals', () => {
  describe('AdminEventFormModal', () => {
    it('validates fields and submits CreateEventInput in Create mode', async () => {
      const user = userEvent.setup();
      const onSubmit = vi.fn();

      render(
        <AdminEventFormModal
          event={null}
          isOpen
          isSubmitting={false}
          errorMessage={null}
          onClose={vi.fn()}
          onSubmit={onSubmit}
        />,
      );

      expect(
        screen.getByRole('heading', { name: /create event/i }),
      ).toBeInTheDocument();

      await user.click(screen.getByRole('button', { name: /^create event$/i }));
      expect(
        await screen.findByText('Event code is required'),
      ).toBeInTheDocument();
      expect(onSubmit).not.toHaveBeenCalled();

      await user.type(screen.getByLabelText(/event code/i), 'EVT-200');
      await user.type(screen.getByLabelText(/event name/i), 'Tech Summit');
      await user.type(screen.getByLabelText(/venue/i), 'Main Hall');
      await user.type(screen.getByLabelText(/category/i), 'conference');
      fireEvent.change(screen.getByLabelText(/date & time/i), {
        target: { value: '2027-08-10T18:30' },
      });
      await user.clear(screen.getByLabelText(/ticket price/i));
      await user.type(screen.getByLabelText(/ticket price/i), '75.50');
      await user.clear(screen.getByLabelText(/seats available/i));
      await user.type(screen.getByLabelText(/seats available/i), '200');

      await user.click(screen.getByRole('button', { name: /^create event$/i }));

      expect(onSubmit).toHaveBeenCalledTimes(1);
      expect(onSubmit).toHaveBeenCalledWith({
        eventCode: 'EVT-200',
        name: 'Tech Summit',
        venue: 'Main Hall',
        category: 'conference',
        dateTime: expect.stringMatching(/^\d{4}-\d{2}-\d{2}T.*Z$/),
        ticketPrice: 75.5,
        seatsAvailable: 200,
      });
    });

    it('pre-fills existing event data in Edit mode and locks controls while submitting', () => {
      const onClose = vi.fn();
      render(
        <AdminEventFormModal
          event={existingEvent}
          isOpen
          isSubmitting
          errorMessage="Event code already exists"
          onClose={onClose}
          onSubmit={vi.fn()}
        />,
      );

      expect(
        screen.getByRole('heading', { name: /edit event/i }),
      ).toBeInTheDocument();
      expect(screen.getByLabelText(/event code/i)).toHaveValue('EVT-100');
      expect(screen.getByLabelText(/event name/i)).toHaveValue(
        'Golden Hour Festival',
      );
      expect(screen.getByRole('alert')).toHaveTextContent(
        'Event code already exists',
      );
      expect(screen.getByRole('button', { name: /saving\.\.\./i })).toBeDisabled();
      expect(screen.getByRole('button', { name: /close modal/i })).toBeDisabled();

      fireEvent.keyDown(document, { key: 'Escape' });
      expect(onClose).not.toHaveBeenCalled();
    });
  });

  describe('AddSeatsModal', () => {
    it('validates positive integer seats and submits count', async () => {
      const user = userEvent.setup();
      const onConfirm = vi.fn();
      const onClose = vi.fn();

      render(
        <AddSeatsModal
          event={existingEvent}
          isOpen
          isSubmitting={false}
          errorMessage={null}
          onClose={onClose}
          onConfirm={onConfirm}
        />,
      );

      expect(screen.getByText(/current seats: 14/i)).toBeInTheDocument();

      const seatsInput = screen.getByLabelText(/seats to add/i);
      fireEvent.change(seatsInput, { target: { value: '0' } });
      await user.click(screen.getByRole('button', { name: /^add seats$/i }));
      expect(await screen.findByText('Add at least 1 seat')).toBeInTheDocument();
      expect(onConfirm).not.toHaveBeenCalled();

      fireEvent.change(seatsInput, { target: { value: '15' } });
      await user.click(screen.getByRole('button', { name: /^add seats$/i }));
      expect(onConfirm).toHaveBeenCalledWith(15);

      fireEvent.keyDown(document, { key: 'Escape' });
      expect(onClose).toHaveBeenCalledTimes(1);
    });
  });
});
```

- [ ] **Step 2: Run test to verify it fails, then commit Red**

Run from `frontend/`:
```powershell
node .\node_modules\vitest\vitest.mjs run tests/components/admin-modals.test.tsx
```
Expected: FAIL (missing `AdminEventFormModal` and `AddSeatsModal`).

Commit Red from repo root:
```powershell
git add frontend/tests/components/admin-modals.test.tsx
[System.IO.File]::WriteAllText('.git/COMMIT_MSG_AD_T3_RED', "test(frontend): add failing AdminEventFormModal and AddSeatsModal tests`n`n`nCo-authored-by: Antigravity <AI@users.noreply.github.com>`n", [System.Text.UTF8Encoding]::new($false))
git commit --cleanup=verbatim -F .git/COMMIT_MSG_AD_T3_RED
Remove-Item .git/COMMIT_MSG_AD_T3_RED -ErrorAction SilentlyContinue
```

- [ ] **Step 3: Implement `AdminEventFormModal.tsx` and `AddSeatsModal.tsx`**

Create `frontend/src/components/AdminEventFormModal.tsx`:
```tsx
import { zodResolver } from '@hookform/resolvers/zod';
import { X } from 'lucide-react';
import { useEffect } from 'react';
import { useForm } from 'react-hook-form';
import {
  adminEventFormSchema,
  type AdminEventFormValues,
} from '../schemas/admin-event.schema';
import type { CreateEventInput, PublicEvent } from '../types/event.types';
import {
  dateTimeLocalToIso,
  toDateTimeLocalInputValue,
} from '../utils/event-helpers';
import { ErrorAlert } from './ErrorAlert';
import { FormInput } from './FormInput';

interface AdminEventFormModalProps {
  event: PublicEvent | null;
  isOpen: boolean;
  isSubmitting: boolean;
  errorMessage?: string | null;
  onClose: () => void;
  onSubmit: (payload: CreateEventInput) => void;
}

const EMPTY_DEFAULTS: AdminEventFormValues = {
  eventCode: '',
  name: '',
  venue: '',
  category: '',
  dateTime: '',
  ticketPrice: 0,
  seatsAvailable: 0,
};

export function AdminEventFormModal({
  event,
  isOpen,
  isSubmitting,
  errorMessage,
  onClose,
  onSubmit,
}: AdminEventFormModalProps) {
  const isEditMode = event !== null;

  const {
    register,
    reset,
    handleSubmit,
    formState: { errors },
  } = useForm<AdminEventFormValues>({
    resolver: zodResolver(adminEventFormSchema),
    defaultValues: EMPTY_DEFAULTS,
  });

  useEffect(() => {
    if (!isOpen) {
      return;
    }

    if (event) {
      reset({
        eventCode: event.eventCode,
        name: event.name,
        venue: event.venue,
        category: event.category,
        dateTime: toDateTimeLocalInputValue(event.dateTime),
        ticketPrice: Number(event.ticketPrice),
        seatsAvailable: event.seatsAvailable,
      });
    } else {
      reset(EMPTY_DEFAULTS);
    }
  }, [isOpen, event, reset]);

  useEffect(() => {
    if (!isOpen) {
      return;
    }

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !isSubmitting) {
        onClose();
      }
    };

    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [isOpen, isSubmitting, onClose]);

  if (!isOpen) {
    return null;
  }

  const submitForm = (values: AdminEventFormValues) => {
    if (isSubmitting) {
      return;
    }

    onSubmit({
      ...values,
      dateTime: dateTimeLocalToIso(values.dateTime),
    });
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-ink/40 p-4">
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="admin-event-modal-title"
        className="w-full max-w-lg max-h-[90vh] overflow-y-auto rounded-3xl border border-border bg-card p-6 shadow-lg space-y-5"
      >
        <div className="flex items-start justify-between gap-4">
          <div>
            <h2
              id="admin-event-modal-title"
              className="text-xl font-semibold text-ink"
            >
              {isEditMode ? 'Edit Event' : 'Create Event'}
            </h2>
            <p className="text-xs text-muted mt-0.5">
              {isEditMode
                ? 'Update event metadata, pricing, or available seats.'
                : 'Publish a new event to the catalog.'}
            </p>
          </div>
          <button
            type="button"
            disabled={isSubmitting}
            onClick={() => {
              if (!isSubmitting) {
                onClose();
              }
            }}
            aria-label="Close modal"
            className="rounded-full border border-border p-1.5 text-muted hover:text-ink disabled:opacity-40 cursor-pointer"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>

        <form
          onSubmit={handleSubmit(submitForm)}
          noValidate
          className="space-y-4"
        >
          <ErrorAlert message={errorMessage} />

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <FormInput
              id="admin-event-code"
              label="Event Code"
              type="text"
              placeholder="EVT-2027-001"
              disabled={isSubmitting}
              error={errors.eventCode?.message}
              {...register('eventCode')}
            />
            <FormInput
              id="admin-event-category"
              label="Category"
              type="text"
              placeholder="concert"
              disabled={isSubmitting}
              error={errors.category?.message}
              {...register('category')}
            />
          </div>

          <FormInput
            id="admin-event-name"
            label="Event Name"
            type="text"
            placeholder="Golden Hour Festival"
            disabled={isSubmitting}
            error={errors.name?.message}
            {...register('name')}
          />

          <FormInput
            id="admin-event-venue"
            label="Venue"
            type="text"
            placeholder="Rooftop, New York"
            disabled={isSubmitting}
            error={errors.venue?.message}
            {...register('venue')}
          />

          <FormInput
            id="admin-event-datetime"
            label="Date & Time"
            type="datetime-local"
            disabled={isSubmitting}
            error={errors.dateTime?.message}
            {...register('dateTime')}
          />

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <FormInput
              id="admin-event-price"
              label="Ticket Price ($)"
              type="number"
              min="0"
              step="0.01"
              disabled={isSubmitting}
              error={errors.ticketPrice?.message}
              {...register('ticketPrice', { valueAsNumber: true })}
            />
            <FormInput
              id="admin-event-seats"
              label="Seats Available"
              type="number"
              min="0"
              step="1"
              disabled={isSubmitting}
              error={errors.seatsAvailable?.message}
              {...register('seatsAvailable', { valueAsNumber: true })}
            />
          </div>

          <div className="flex items-center justify-end gap-3 pt-2">
            <button
              type="button"
              disabled={isSubmitting}
              onClick={() => {
                if (!isSubmitting) {
                  onClose();
                }
              }}
              className="rounded-full border border-border bg-surface px-4 py-2 text-sm font-medium text-ink hover:bg-canvas disabled:opacity-40 cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={isSubmitting}
              className="rounded-full bg-charcoal px-5 py-2 text-sm font-medium text-white hover:bg-charcoal-hover disabled:opacity-60 transition cursor-pointer"
            >
              {isSubmitting
                ? 'Saving...'
                : isEditMode
                  ? 'Save Changes'
                  : 'Create Event'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
```

Create `frontend/src/components/AddSeatsModal.tsx`:
```tsx
import { zodResolver } from '@hookform/resolvers/zod';
import { X } from 'lucide-react';
import { useEffect } from 'react';
import { useForm } from 'react-hook-form';
import {
  addSeatsSchema,
  type AddSeatsFormValues,
} from '../schemas/admin-event.schema';
import type { PublicEvent } from '../types/event.types';
import { ErrorAlert } from './ErrorAlert';
import { FormInput } from './FormInput';

interface AddSeatsModalProps {
  event: PublicEvent | null;
  isOpen: boolean;
  isSubmitting: boolean;
  errorMessage?: string | null;
  onClose: () => void;
  onConfirm: (seats: number) => void;
}

export function AddSeatsModal({
  event,
  isOpen,
  isSubmitting,
  errorMessage,
  onClose,
  onConfirm,
}: AddSeatsModalProps) {
  const {
    register,
    reset,
    handleSubmit,
    formState: { errors },
  } = useForm<AddSeatsFormValues>({
    resolver: zodResolver(addSeatsSchema),
    defaultValues: { seats: 10 },
  });

  useEffect(() => {
    if (isOpen) {
      reset({ seats: 10 });
    }
  }, [isOpen, event?.id, reset]);

  useEffect(() => {
    if (!isOpen) {
      return;
    }

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !isSubmitting) {
        onClose();
      }
    };

    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [isOpen, isSubmitting, onClose]);

  if (!isOpen || !event) {
    return null;
  }

  const submitForm = (values: AddSeatsFormValues) => {
    if (isSubmitting) {
      return;
    }
    onConfirm(values.seats);
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-ink/40 p-4">
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="add-seats-modal-title"
        className="w-full max-w-md rounded-3xl border border-border bg-card p-6 shadow-lg space-y-5"
      >
        <div className="flex items-start justify-between gap-4">
          <div>
            <p className="text-xs font-mono text-muted">{event.eventCode}</p>
            <h2
              id="add-seats-modal-title"
              className="text-xl font-semibold text-ink"
            >
              Add Seats — {event.name}
            </h2>
            <p className="text-xs text-muted mt-0.5">
              Current seats: {event.seatsAvailable}
            </p>
          </div>
          <button
            type="button"
            disabled={isSubmitting}
            onClick={() => {
              if (!isSubmitting) {
                onClose();
              }
            }}
            aria-label="Close modal"
            className="rounded-full border border-border p-1.5 text-muted hover:text-ink disabled:opacity-40 cursor-pointer"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>

        <form
          onSubmit={handleSubmit(submitForm)}
          noValidate
          className="space-y-4"
        >
          <ErrorAlert message={errorMessage} />

          <FormInput
            id="add-seats-count"
            label="Seats to Add"
            type="number"
            min="1"
            step="1"
            disabled={isSubmitting}
            error={errors.seats?.message}
            {...register('seats', { valueAsNumber: true })}
          />

          <div className="flex items-center justify-end gap-3 pt-1">
            <button
              type="button"
              disabled={isSubmitting}
              onClick={() => {
                if (!isSubmitting) {
                  onClose();
                }
              }}
              className="rounded-full border border-border bg-surface px-4 py-2 text-sm font-medium text-ink hover:bg-canvas disabled:opacity-40 cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={isSubmitting}
              className="rounded-full bg-charcoal px-5 py-2 text-sm font-medium text-white hover:bg-charcoal-hover disabled:opacity-60 transition cursor-pointer"
            >
              {isSubmitting ? 'Adding...' : 'Add Seats'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
```

- [ ] **Step 4: Run checks and commit Green**

Run from `frontend/`:
```powershell
node .\node_modules\prettier\bin\prettier.cjs --write .; node .\node_modules\typescript\bin\tsc --noEmit; node .\node_modules\eslint\bin\eslint.js . --max-warnings=0; node .\node_modules\prettier\bin\prettier.cjs --check .; node .\node_modules\vitest\vitest.mjs run tests/components/admin-modals.test.tsx
```
Expected: All 3 new modal tests pass; typecheck, lint, format pass.

Commit Green from repo root:
```powershell
git add frontend/src/components/AdminEventFormModal.tsx frontend/src/components/AddSeatsModal.tsx
[System.IO.File]::WriteAllText('.git/COMMIT_MSG_AD_T3_GREEN', "feat(frontend): add AdminEventFormModal and AddSeatsModal components`n`n`nCo-authored-by: Antigravity <AI@users.noreply.github.com>`n", [System.Text.UTF8Encoding]::new($false))
git commit --cleanup=verbatim -F .git/COMMIT_MSG_AD_T3_GREEN
Remove-Item .git/COMMIT_MSG_AD_T3_GREEN -ErrorAction SilentlyContinue
```

---

### Task 4: `AdminPanelPage` End-to-End Integration [TDD]

**Files:**
- Modify: `frontend/src/pages/AdminPanelPage.tsx:1-7`
- Test: `frontend/tests/pages/admin-panel-page.test.tsx`

**Interfaces:**
- Consumes: `useEventsQuery`, `useCreateEventMutation`, `useUpdateEventMutation`, `useDeleteEventMutation`, `useAddSeatsMutation`, `AdminEventFormModal`, `AddSeatsModal`, `ErrorAlert`, `formatCurrency`, `formatEventDateTime`
- Produces: Complete `AdminPanelPage` rendered inside `/admin` with unconditional `<h1>Admin Panel</h1>`, event inventory list/rows with `Edit`, `Add Seats`, and `Delete` actions, Create modal flow, duplicate `eventCode` (`409`) & booking-protected delete (`409`) error feedback, and confirmation banners.

- [ ] **Step 1: Write failing integration tests for `AdminPanelPage`**

Create `frontend/tests/pages/admin-panel-page.test.tsx`:
```tsx
import { fireEvent, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { http, HttpResponse } from 'msw';
import { beforeEach, describe, expect, it } from 'vitest';
import App from '../../src/App';
import { setStoredAuth } from '../../src/services/auth-storage';
import type { PublicEvent } from '../../src/types/event.types';
import { API_BASE_URL } from '../mocks/handlers';
import { server } from '../mocks/server';
import { renderWithProviders } from '../test-utils';

const initialEvents: PublicEvent[] = [
  {
    id: '11111111-1111-4111-8111-111111111111',
    eventCode: 'EVT-2027-001',
    name: 'Golden Hour Festival',
    venue: 'Rooftop, New York',
    category: 'concert',
    dateTime: '2027-05-16T21:00:00.000Z',
    ticketPrice: '24.00',
    seatsAvailable: 14,
  },
];

describe('AdminPanelPage', () => {
  beforeEach(() => {
    setStoredAuth({
      token: 'admin-jwt',
      user: {
        id: 'admin-1',
        name: 'Ada Admin',
        email: 'ada@example.com',
        role: 'admin',
      },
    });
  });

  it('lists events and creates a new event with duplicate eventCode 409 handling', async () => {
    const user = userEvent.setup();
    let eventsState = [...initialEvents];

    server.use(
      http.get(`${API_BASE_URL}/events`, () =>
        HttpResponse.json({ events: eventsState }),
      ),
      http.post(`${API_BASE_URL}/events`, async ({ request }) => {
        const body = (await request.json()) as {
          eventCode: string;
          name: string;
          venue: string;
          category: string;
          dateTime: string;
          ticketPrice: number;
          seatsAvailable: number;
        };
        if (eventsState.some((e) => e.eventCode === body.eventCode)) {
          return HttpResponse.json(
            { error: 'Event code already exists' },
            { status: 409 },
          );
        }
        const created: PublicEvent = {
          id: '22222222-2222-4222-8222-222222222222',
          eventCode: body.eventCode,
          name: body.name,
          venue: body.venue,
          category: body.category,
          dateTime: body.dateTime,
          ticketPrice: body.ticketPrice.toFixed(2),
          seatsAvailable: body.seatsAvailable,
        };
        eventsState = [...eventsState, created];
        return HttpResponse.json({ event: created }, { status: 201 });
      }),
    );

    renderWithProviders(<App />, { initialEntries: ['/admin'] });

    expect(
      screen.getByRole('heading', { name: /admin panel/i }),
    ).toBeInTheDocument();
    expect(
      await screen.findByText('Golden Hour Festival'),
    ).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: /new event/i }));

    await user.type(screen.getByLabelText(/event code/i), 'EVT-2027-001');
    await user.type(screen.getByLabelText(/event name/i), 'Design Summit');
    await user.type(screen.getByLabelText(/venue/i), 'Hall A');
    await user.type(screen.getByLabelText(/category/i), 'conference');
    fireEvent.change(screen.getByLabelText(/date & time/i), {
      target: { value: '2027-09-01T15:00' },
    });
    await user.clear(screen.getByLabelText(/ticket price/i));
    await user.type(screen.getByLabelText(/ticket price/i), '60');
    await user.clear(screen.getByLabelText(/seats available/i));
    await user.type(screen.getByLabelText(/seats available/i), '100');

    await user.click(screen.getByRole('button', { name: /^create event$/i }));
    expect(await screen.findByRole('alert')).toHaveTextContent(
      'Event code already exists',
    );
    expect(screen.getByRole('dialog')).toBeInTheDocument();

    await user.clear(screen.getByLabelText(/event code/i));
    await user.type(screen.getByLabelText(/event code/i), 'EVT-2027-002');
    await user.click(screen.getByRole('button', { name: /^create event$/i }));

    await waitFor(() => {
      expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    });
    expect(await screen.findByText('Design Summit')).toBeInTheDocument();
    expect(screen.getByRole('status')).toHaveTextContent(/design summit/i);
  });

  it('edits an event and adds seats via dedicated modals', async () => {
    const user = userEvent.setup();
    let eventsState = [...initialEvents];

    server.use(
      http.get(`${API_BASE_URL}/events`, () =>
        HttpResponse.json({ events: eventsState }),
      ),
      http.put(
        `${API_BASE_URL}/events/${initialEvents[0].id}`,
        async ({ request }) => {
          const body = (await request.json()) as { name: string };
          eventsState = eventsState.map((e) =>
            e.id === initialEvents[0].id ? { ...e, name: body.name } : e,
          );
          return HttpResponse.json({ event: eventsState[0] });
        },
      ),
      http.post(
        `${API_BASE_URL}/events/${initialEvents[0].id}/add-seats`,
        async ({ request }) => {
          const body = (await request.json()) as { seats: number };
          eventsState = eventsState.map((e) =>
            e.id === initialEvents[0].id
              ? { ...e, seatsAvailable: e.seatsAvailable + body.seats }
              : e,
          );
          return HttpResponse.json({ event: eventsState[0] });
        },
      ),
    );

    renderWithProviders(<App />, { initialEntries: ['/admin'] });
    await screen.findByText('Golden Hour Festival');

    await user.click(
      screen.getByRole('button', { name: /edit golden hour festival/i }),
    );
    const nameInput = screen.getByLabelText(/event name/i);
    await user.clear(nameInput);
    await user.type(nameInput, 'Golden Hour Encore');
    await user.click(screen.getByRole('button', { name: /save changes/i }));

    await waitFor(() => {
      expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    });
    expect(await screen.findByText('Golden Hour Encore')).toBeInTheDocument();

    await user.click(
      screen.getByRole('button', { name: /add seats to golden hour encore/i }),
    );
    const seatsInput = screen.getByLabelText(/seats to add/i);
    fireEvent.change(seatsInput, { target: { value: '6' } });
    await user.click(screen.getByRole('button', { name: /^add seats$/i }));

    await waitFor(() => {
      expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    });
    expect(await screen.findByText('20 seats')).toBeInTheDocument();
  });

  it('deletes an unbooked event and shows 409 error banner if event has bookings', async () => {
    const user = userEvent.setup();
    let eventsState = [...initialEvents];
    let rejectDelete = true;

    server.use(
      http.get(`${API_BASE_URL}/events`, () =>
        HttpResponse.json({ events: eventsState }),
      ),
      http.delete(`${API_BASE_URL}/events/${initialEvents[0].id}`, () => {
        if (rejectDelete) {
          return HttpResponse.json(
            { error: 'Cannot delete event with existing bookings' },
            { status: 409 },
          );
        }
        eventsState = [];
        return HttpResponse.json({ message: 'Event deleted' });
      }),
    );

    renderWithProviders(<App />, { initialEntries: ['/admin'] });
    await screen.findByText('Golden Hour Festival');

    await user.click(
      screen.getByRole('button', { name: /delete golden hour festival/i }),
    );
    expect(await screen.findByRole('alert')).toHaveTextContent(
      'Cannot delete event with existing bookings',
    );

    rejectDelete = false;
    await user.click(
      screen.getByRole('button', { name: /delete golden hour festival/i }),
    );

    await waitFor(() => {
      expect(
        screen.queryByText('Golden Hour Festival'),
      ).not.toBeInTheDocument();
    });
    expect(screen.getByText(/no events configured yet/i)).toBeInTheDocument();
  });

  it('hides empty state when events query fails', async () => {
    server.use(
      http.get(`${API_BASE_URL}/events`, () =>
        HttpResponse.json({ error: 'Database unavailable' }, { status: 500 }),
      ),
    );

    renderWithProviders(<App />, { initialEntries: ['/admin'] });

    expect(await screen.findByRole('alert')).toHaveTextContent(
      'Database unavailable',
    );
    expect(
      screen.queryByText(/no events configured yet/i),
    ).not.toBeInTheDocument();
  });
});
```

- [ ] **Step 2: Run test to verify it fails, then commit Red**

Run from `frontend/`:
```powershell
node .\node_modules\vitest\vitest.mjs run tests/pages/admin-panel-page.test.tsx
```
Expected: FAIL (placeholder `AdminPanelPage` renders only `<h1>Admin Panel</h1>`).

Commit Red from repo root:
```powershell
git add frontend/tests/pages/admin-panel-page.test.tsx
[System.IO.File]::WriteAllText('.git/COMMIT_MSG_AD_T4_RED', "test(frontend): add failing AdminPanelPage integration tests`n`n`nCo-authored-by: Antigravity <AI@users.noreply.github.com>`n", [System.Text.UTF8Encoding]::new($false))
git commit --cleanup=verbatim -F .git/COMMIT_MSG_AD_T4_RED
Remove-Item .git/COMMIT_MSG_AD_T4_RED -ErrorAction SilentlyContinue
```

- [ ] **Step 3: Implement `frontend/src/pages/AdminPanelPage.tsx`**

Replace `frontend/src/pages/AdminPanelPage.tsx`:
```tsx
import { CheckCircle2, Pencil, Plus, TicketPlus, Trash2 } from 'lucide-react';
import { useState } from 'react';
import { AddSeatsModal } from '../components/AddSeatsModal';
import { AdminEventFormModal } from '../components/AdminEventFormModal';
import { ErrorAlert } from '../components/ErrorAlert';
import {
  useAddSeatsMutation,
  useCreateEventMutation,
  useDeleteEventMutation,
  useUpdateEventMutation,
} from '../hooks/use-admin-events';
import { useEventsQuery } from '../hooks/use-events';
import type { CreateEventInput, PublicEvent } from '../types/event.types';
import { formatCurrency, formatEventDateTime } from '../utils/event-helpers';

export function AdminPanelPage() {
  const eventsQuery = useEventsQuery({});
  const createMutation = useCreateEventMutation();
  const updateMutation = useUpdateEventMutation();
  const deleteMutation = useDeleteEventMutation();
  const addSeatsMutation = useAddSeatsMutation();

  const [formTarget, setFormTarget] = useState<PublicEvent | null | undefined>(
    undefined,
  );
  const [seatsTarget, setSeatsTarget] = useState<PublicEvent | null>(null);
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);

  const resetActionFeedback = () => {
    setStatusMessage(null);
    createMutation.reset();
    updateMutation.reset();
    deleteMutation.reset();
    addSeatsMutation.reset();
  };

  const handleOpenCreate = () => {
    resetActionFeedback();
    setFormTarget(null);
  };

  const handleOpenEdit = (event: PublicEvent) => {
    resetActionFeedback();
    setFormTarget(event);
  };

  const handleOpenAddSeats = (event: PublicEvent) => {
    resetActionFeedback();
    setSeatsTarget(event);
  };

  const handleCloseForm = () => {
    createMutation.reset();
    updateMutation.reset();
    setFormTarget(undefined);
  };

  const handleCloseSeats = () => {
    addSeatsMutation.reset();
    setSeatsTarget(null);
  };

  const handleFormSubmit = (payload: CreateEventInput) => {
    if (formTarget) {
      updateMutation.mutate(
        { eventId: formTarget.id, input: payload },
        {
          onSuccess: (updated) => {
            setFormTarget(undefined);
            setStatusMessage(`Updated "${updated.name}".`);
          },
        },
      );
      return;
    }

    createMutation.mutate(payload, {
      onSuccess: (created) => {
        setFormTarget(undefined);
        setStatusMessage(`Created "${created.name}".`);
      },
    });
  };

  const handleAddSeatsConfirm = (seats: number) => {
    if (!seatsTarget) {
      return;
    }

    addSeatsMutation.mutate(
      { eventId: seatsTarget.id, input: { seats } },
      {
        onSuccess: (updated) => {
          setSeatsTarget(null);
          setStatusMessage(
            `Added ${seats} seat(s) to "${updated.name}" (${updated.seatsAvailable} available).`,
          );
        },
      },
    );
  };

  const handleDelete = (event: PublicEvent) => {
    if (deleteMutation.isPending) {
      return;
    }

    resetActionFeedback();
    setDeletingId(event.id);
    deleteMutation.mutate(event.id, {
      onSuccess: () => {
        setStatusMessage(`Deleted "${event.name}".`);
      },
      onSettled: () => {
        setDeletingId((current) => (current === event.id ? null : current));
      },
    });
  };

  const events = eventsQuery.data ?? [];
  const formErrorMessage = formTarget
    ? updateMutation.error?.message
    : createMutation.error?.message;
  const isFormSubmitting = formTarget
    ? updateMutation.isPending
    : createMutation.isPending;

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-ink">
            Admin Panel
          </h1>
          <p className="mt-1 text-sm text-muted">
            Create, update, remove events, and adjust ticket seat inventory.
          </p>
        </div>

        <button
          type="button"
          onClick={handleOpenCreate}
          className="inline-flex items-center justify-center gap-2 rounded-full bg-charcoal px-5 py-2.5 text-sm font-medium text-white hover:bg-charcoal-hover transition cursor-pointer self-start sm:self-auto"
        >
          <Plus className="h-4 w-4" aria-hidden="true" />
          New Event
        </button>
      </div>

      {statusMessage && (
        <div
          role="status"
          className="flex items-center gap-2.5 rounded-2xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-900"
        >
          <CheckCircle2
            className="h-4 w-4 shrink-0 text-emerald-600"
            aria-hidden="true"
          />
          <span>{statusMessage}</span>
        </div>
      )}

      <ErrorAlert
        message={eventsQuery.error?.message ?? deleteMutation.error?.message}
      />

      {eventsQuery.isLoading ? (
        <div className="space-y-3">
          {[1, 2, 3].map((slot) => (
            <div
              key={slot}
              className="h-24 rounded-3xl border border-border bg-surface animate-pulse"
            />
          ))}
        </div>
      ) : eventsQuery.isError ? null : events.length === 0 ? (
        <div className="rounded-3xl border border-border bg-surface p-10 text-center text-sm text-muted">
          No events configured yet. Create your first event to get started.
        </div>
      ) : (
        <div className="space-y-3">
          {events.map((event) => {
            const isDeletingThis =
              deleteMutation.isPending && deletingId === event.id;
            return (
              <article
                key={event.id}
                className="rounded-3xl border border-border bg-card p-5 flex flex-col lg:flex-row lg:items-center justify-between gap-4 shadow-xs"
              >
                <div className="space-y-1.5">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="rounded-full border border-border bg-surface px-2.5 py-0.5 text-xs font-medium capitalize text-ink">
                      {event.category}
                    </span>
                    <span className="text-xs font-mono text-muted">
                      {event.eventCode}
                    </span>
                  </div>
                  <h2 className="text-lg font-semibold text-ink">
                    {event.name}
                  </h2>
                  <p className="text-xs text-muted">
                    {formatEventDateTime(event.dateTime)} · {event.venue} ·{' '}
                    <span className="font-medium text-ink">
                      {formatCurrency(event.ticketPrice)}
                    </span>{' '}
                    ·{' '}
                    <span className="font-medium text-ink">
                      {event.seatsAvailable} seats
                    </span>
                  </p>
                </div>

                <div className="flex flex-wrap items-center gap-2 shrink-0">
                  <button
                    type="button"
                    aria-label={`Add seats to ${event.name}`}
                    onClick={() => handleOpenAddSeats(event)}
                    className="inline-flex items-center gap-1.5 rounded-full border border-border bg-surface px-3.5 py-1.5 text-xs font-medium text-ink hover:bg-canvas transition cursor-pointer"
                  >
                    <TicketPlus className="h-3.5 w-3.5" aria-hidden="true" />
                    Add Seats
                  </button>
                  <button
                    type="button"
                    aria-label={`Edit ${event.name}`}
                    onClick={() => handleOpenEdit(event)}
                    className="inline-flex items-center gap-1.5 rounded-full border border-border bg-surface px-3.5 py-1.5 text-xs font-medium text-ink hover:bg-canvas transition cursor-pointer"
                  >
                    <Pencil className="h-3.5 w-3.5" aria-hidden="true" />
                    Edit
                  </button>
                  <button
                    type="button"
                    aria-label={`Delete ${event.name}`}
                    disabled={deleteMutation.isPending}
                    onClick={() => handleDelete(event)}
                    className="inline-flex items-center gap-1.5 rounded-full border border-rose-200 bg-rose-50 px-3.5 py-1.5 text-xs font-medium text-rose-800 hover:bg-rose-100 disabled:opacity-50 transition cursor-pointer"
                  >
                    <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                    {isDeletingThis ? 'Deleting...' : 'Delete'}
                  </button>
                </div>
              </article>
            );
          })}
        </div>
      )}

      <AdminEventFormModal
        event={formTarget ?? null}
        isOpen={formTarget !== undefined}
        isSubmitting={isFormSubmitting}
        errorMessage={formErrorMessage}
        onClose={handleCloseForm}
        onSubmit={handleFormSubmit}
      />

      <AddSeatsModal
        event={seatsTarget}
        isOpen={seatsTarget !== null}
        isSubmitting={addSeatsMutation.isPending}
        errorMessage={addSeatsMutation.error?.message}
        onClose={handleCloseSeats}
        onConfirm={handleAddSeatsConfirm}
      />
    </div>
  );
}
```

- [ ] **Step 4: Run full frontend & backend verification, then commit Green**

Run from `frontend/`:
```powershell
node .\node_modules\prettier\bin\prettier.cjs --write .; node .\node_modules\typescript\bin\tsc --noEmit; node .\node_modules\eslint\bin\eslint.js . --max-warnings=0; node .\node_modules\prettier\bin\prettier.cjs --check .; node .\node_modules\vitest\vitest.mjs run; node .\node_modules\vite\bin\vite.js build
```
Expected: All frontend checks, Vitest suites, and Vite build exit `0`.

Run from `backend/`:
```powershell
npm run typecheck; npm test
```
Expected: Backend typecheck + full Vitest suite pass (ensure PostgreSQL container is running for integration suites).

Commit Green from repo root:
```powershell
git add frontend/src/pages/AdminPanelPage.tsx
[System.IO.File]::WriteAllText('.git/COMMIT_MSG_AD_T4_GREEN', "feat(frontend): implement AdminPanelPage event management and seat inventory UI`n`n`nCo-authored-by: Antigravity <AI@users.noreply.github.com>`n", [System.Text.UTF8Encoding]::new($false))
git commit --cleanup=verbatim -F .git/COMMIT_MSG_AD_T4_GREEN
Remove-Item .git/COMMIT_MSG_AD_T4_GREEN -ErrorAction SilentlyContinue
```
