# Prestiva UI Redesign, Event Media & Detail Booking Flow Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Add end-to-end optional event `description` and `imageUrl` fields, an admin-only binary image upload endpoint, the Prestiva shell & photo-first Events Discovery screen, and a dedicated `/events/:id` detail and booking page under strict Red-Green-Refactor TDD.

**Architecture:** Stage 1 extends the Express + Prisma backend cleanly without new dependencies (`add_event_description_and_image` migration + `express.raw` magic-byte upload route at `POST /api/uploads/events` + static `/uploads`). Stage 2 updates the React 19 + Tailwind CSS v4 + TanStack Query frontend: shared media helpers & bundled SVG category fallbacks, refactored `AppLayout` top search bar & user dropdown, photo-first `EventCard` grid linking to a new `EventDetailPage` (`/events/:id`) with an overlapping `- 01 +` stepper booking card, and image file/URL + description support in `AdminEventFormModal`.

**Tech Stack:** Node.js, Express 5, TypeScript (strict), Prisma 7, PostgreSQL, Zod v4, Vitest, Supertest, React 19, Vite 7, Tailwind CSS v4, React Router v7, TanStack React Query v5, React Hook Form, MSW v2, React Testing Library.

**Spec:** [2026-12-12-prestiva-ui-and-media-design.md](file:///C:/Projects/event-ticket-booking/docs/superpowers/specs/2026-12-12-prestiva-ui-and-media-design.md)

## Global Constraints

- Follow `AGENTS.md`: strict TypeScript (`strict: true`, no `any`, no `@ts-ignore`), zero new npm dependencies without explicit user confirmation, never read/print/modify `.env`, never run destructive DB commands, never commit debug `console.log` calls.
- Follow strict Red-Green-Refactor TDD on every task: write failing tests first, verify failure, implement minimal passing code, verify full checks, and make clean Red (`test(...): ...`) and Green (`feat(...): ...`) commits with two blank lines followed by `Co-authored-by: Antigravity <AI@users.noreply.github.com>`.
- On Windows, invoke workspace CLIs via `node ./node_modules/...` when `npm.cmd` hits sandbox `EPERM` errors, and run git write commands outside sandbox only if `.git/index.lock` denies permission.
- Compute booking totals strictly in integer cents as `ticketPrice * tickets` (no synthetic service fees, match scores, or dead navigation stubs).

---

### Task 1: Backend Event `description` & `imageUrl` Schema, Seed, Repository, Service & Validation

**Files:**
- Modify: `backend/prisma/schema.prisma:32-48`
- Create: `backend/prisma/migrations/<timestamp>_add_event_description_and_image/migration.sql` (generated via `npx prisma migrate dev --name add_event_description_and_image`)
- Modify: `backend/prisma/seed.ts:18-135`
- Modify: `backend/src/types/event.types.ts:1-44`
- Modify: `backend/src/repositories/event.repository.ts:6-24,98-115`
- Modify: `backend/src/services/event.service.ts:18-58,105-145`
- Modify: `backend/src/controllers/event.controller.ts:73-125`
- Test: `backend/tests/services/event.service.test.ts`
- Test: `backend/tests/routes/events.integration.test.ts`
- Test: `backend/tests/db/seed.integration.test.ts`

**Interfaces:**
- Produces (backend):
  - `PublicEvent` with `description: string | null`, `imageUrl: string | null`
  - `CreateEventInput` / `UpdateEventInput` with `description?: string | null`, `imageUrl?: string | null`
  - `POST /api/events` & `PUT /api/events/:id` validating `description` (`<= 1000` chars, blank -> `null`) and `imageUrl` (`http(s)://...` or `/uploads/events/<filename>`, blank -> `null`, disallowing `javascript:` / `data:` / `..`)

- [ ] **Step 1: Read remaining lines of `backend/src/services/event.service.ts`, `backend/tests/services/event.service.test.ts`, and `backend/tests/routes/events.integration.test.ts` to locate exact insertion points**

Run targeted `read_file` on:
- `backend/src/services/event.service.ts` lines 80-160
- `backend/tests/services/event.service.test.ts` lines 1-140
- `backend/tests/routes/events.integration.test.ts` tail section

- [ ] **Step 2: Write the failing unit & integration tests first (Red)**

Add tests to `backend/tests/services/event.service.test.ts`:
```ts
it('passes trimmed description and imageUrl on create and supports clearing them to null on update', async () => {
  const created = await eventService.createEvent({
    eventCode: 'EVT-MEDIA-1',
    name: 'Sunset Gala',
    venue: 'Skyline Roof',
    category: 'concert',
    dateTime: new Date('2027-05-16T21:00:00.000Z'),
    ticketPrice: 24,
    seatsAvailable: 10,
    description: '  Acoustic rooftop evening  ',
    imageUrl: '  https://example.com/poster.jpg  ',
  });

  expect(created.description).toBe('Acoustic rooftop evening');
  expect(created.imageUrl).toBe('https://example.com/poster.jpg');

  const cleared = await eventService.updateEvent(created.id, {
    description: null,
    imageUrl: null,
  });

  expect(cleared.description).toBeNull();
  expect(cleared.imageUrl).toBeNull();
});
```

Add tests to `backend/tests/routes/events.integration.test.ts`:
```ts
it('creates, updates, and clears optional description and imageUrl and rejects unsafe imageUrl schemes', async () => {
  const createRes = await request(app)
    .post('/api/events')
    .set('Authorization', `Bearer ${adminToken}`)
    .send({
      eventCode: 'EVT-MEDIA-INT-1',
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
  expect(createRes.body.event.description).toBe('Live orchestra performance');
  expect(createRes.body.event.imageUrl).toBe('/uploads/events/poster-1.png');

  const invalidRes = await request(app)
    .put(`/api/events/${createRes.body.event.id}`)
    .set('Authorization', `Bearer ${adminToken}`)
    .send({ imageUrl: 'javascript:alert(1)' });

  expect(invalidRes.status).toBe(400);

  const traversalRes = await request(app)
    .put(`/api/events/${createRes.body.event.id}`)
    .set('Authorization', `Bearer ${adminToken}`)
    .send({ imageUrl: '/uploads/events/../secret.png' });

  expect(traversalRes.status).toBe(400);

  const clearRes = await request(app)
    .put(`/api/events/${createRes.body.event.id}`)
    .set('Authorization', `Bearer ${adminToken}`)
    .send({ description: '', imageUrl: '' });

  expect(clearRes.status).toBe(200);
  expect(clearRes.body.event.description).toBeNull();
  expect(clearRes.body.event.imageUrl).toBeNull();
});
```

Add assertion in `backend/tests/db/seed.integration.test.ts`:
```ts
expect(events.every((e) => typeof e.description === 'string' && e.description.length > 0)).toBe(true);
expect(events.every((e) => e.imageUrl === null)).toBe(true);
```

- [ ] **Step 3: Run tests to verify failure and commit Red tests**

Run in `backend/`:
`node ./node_modules/vitest/vitest.mjs run tests/services/event.service.test.ts tests/routes/events.integration.test.ts tests/db/seed.integration.test.ts`
Expected: FAIL (`description` / `imageUrl` unknown properties in Prisma/types).

Commit Red:
```bash
git add backend/tests/services/event.service.test.ts backend/tests/routes/events.integration.test.ts backend/tests/db/seed.integration.test.ts
git commit -m "test(backend): add failing tests for event description and imageUrl"
```

- [ ] **Step 4: Add Prisma columns, run migration, and update seed**

In `backend/prisma/schema.prisma` inside `model Event`:
```prisma
  ticketPrice    Decimal   @map("ticket_price") @db.Decimal(10, 2)
  seatsAvailable Int       @map("seats_available")
  description    String?
  imageUrl       String?   @map("image_url")
```

Run in `backend/`:
`node ./node_modules/prisma/build/index.js migrate dev --name add_event_description_and_image`
`node ./node_modules/prisma/build/index.js generate`

Update `backend/prisma/seed.ts` adding `description: string` to `SeedEventTemplate` and populating realistic editorial descriptions on each of the 5 `SAMPLE_EVENTS` (`imageUrl: null` on create/update in `seedDatabase`).

- [ ] **Step 5: Implement types, repository, service, and controller validation**

1. Update `backend/src/types/event.types.ts`:
   - Add `description: string | null;` and `imageUrl: string | null;` to `PublicEvent`.
   - Add `description?: string | null;` and `imageUrl?: string | null;` to `CreateEventInput` and `UpdateEventInput`.
2. Update `backend/src/repositories/event.repository.ts`:
   - Add `description?: string | null;` and `imageUrl?: string | null;` to `CreateEventRepoData` and `UpdateEventRepoData`.
3. Update `backend/src/services/event.service.ts`:
   - Map `description: event.description ?? null` and `imageUrl: event.imageUrl ?? null` in `toPublicEvent`.
   - Helper `normalizeNullableText(value: string | null | undefined): string | null | undefined`: returns `undefined` if `undefined`, `null` if `null` or empty after trim, else trimmed string.
   - Pass normalized `description` & `imageUrl` in `createEvent` (defaulting `undefined` to `null`) and `updateEvent` (preserving `null` when cleared!).
4. Update `backend/src/controllers/event.controller.ts`:
   - Add:
```ts
const UPLOAD_PATH_REGEX = /^\/uploads\/events\/[a-zA-Z0-9._-]+$/;

const isAllowedImageUrl = (value: string): boolean => {
  if (value.includes('..')) {
    return false;
  }
  if (UPLOAD_PATH_REGEX.test(value)) {
    return true;
  }
  try {
    const parsed = new URL(value);
    return parsed.protocol === 'http:' || parsed.protocol === 'https:';
  } catch {
    return false;
  }
};

const optionalDescriptionSchema = z
  .string()
  .trim()
  .max(1000, 'description must be 1000 characters or fewer')
  .transform((v) => (v.length > 0 ? v : null))
  .nullable()
  .optional();

const optionalImageUrlSchema = z
  .string()
  .trim()
  .refine(
    (v) => v.length === 0 || isAllowedImageUrl(v),
    'imageUrl must be a valid http(s) URL or /uploads/events/ path',
  )
  .transform((v) => (v.length > 0 ? v : null))
  .nullable()
  .optional();
```
   - Wire `description: optionalDescriptionSchema` and `imageUrl: optionalImageUrlSchema` into `createEventSchema` (`updateEventSchema` inherits via `.partial()`). Note: update `event.service.test.ts` mock `Event` fixture factory to include `description: null, imageUrl: null` so all strict TS fixtures compile.

- [ ] **Step 6: Verify tests pass and commit Green**

Run in `backend/`:
`node ./node_modules/typescript/bin/tsc --noEmit`
`node ./node_modules/vitest/vitest.mjs run`
Expected: `tsc` exit `0`, all backend test suites pass!

Commit Green (including two blank lines + `Co-authored-by: Antigravity <AI@users.noreply.github.com>`).

---

### Task 2: Backend Admin Image Upload Endpoint (`POST /api/uploads/events`) & Static Serving

**Files:**
- Create: `backend/src/services/upload.service.ts`
- Create: `backend/src/controllers/upload.controller.ts`
- Create: `backend/src/routes/upload.routes.ts`
- Create: `backend/uploads/events/.gitignore`
- Modify: `backend/src/app.ts`
- Test: `backend/tests/services/upload.service.test.ts`
- Test: `backend/tests/routes/upload.integration.test.ts`

**Interfaces:**
- Produces:
  - `saveEventImage(buffer: Buffer, targetDir?: string): Promise<{ imageUrl: string }>`
  - `POST /api/uploads/events` (Admin only, raw `image/png | image/jpeg | image/webp` body up to `5mb` -> `201 Created` `{ imageUrl: '/uploads/events/<uuid>.<ext>' }`)
  - Static route `GET /uploads/...` serving `backend/uploads`

- [ ] **Step 1: Write failing unit & integration tests (Red)**

Create `backend/tests/services/upload.service.test.ts`:
```ts
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { BadRequestError } from '../../src/errors/app-error.js';
import { saveEventImage } from '../../src/services/upload.service.js';

const PNG_HEADER = Buffer.from([
  0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0x00, 0x00,
]);
const JPEG_HEADER = Buffer.from([0xff, 0xd8, 0xff, 0xe0, 0x00, 0x10]);
const WEBP_HEADER = Buffer.from([
  0x52, 0x49, 0x46, 0x46, 0x24, 0x00, 0x00, 0x00, 0x57, 0x45, 0x42, 0x50,
]);

describe('saveEventImage', () => {
  let tempDir: string;

  beforeEach(async () => {
    tempDir = await fs.mkdtemp(path.join(os.tmpdir(), 'prestiva-upload-'));
  });

  afterEach(async () => {
    await fs.rm(tempDir, { recursive: true, force: true });
  });

  it('writes valid PNG, JPEG, and WEBP buffers and returns /uploads/events/<file>', async () => {
    const pngResult = await saveEventImage(PNG_HEADER, tempDir);
    expect(pngResult.imageUrl).toMatch(/^\/uploads\/events\/[0-9a-f-]+\.png$/);

    const jpgResult = await saveEventImage(JPEG_HEADER, tempDir);
    expect(jpgResult.imageUrl).toMatch(/^\/uploads\/events\/[0-9a-f-]+\.jpg$/);

    const webpResult = await saveEventImage(WEBP_HEADER, tempDir);
    expect(webpResult.imageUrl).toMatch(/^\/uploads\/events\/[0-9a-f-]+\.webp$/);

    const written = await fs.readdir(tempDir);
    expect(written).toHaveLength(3);
  });

  it('rejects empty buffers and non-image bytes with BadRequestError', async () => {
    await expect(saveEventImage(Buffer.alloc(0), tempDir)).rejects.toThrow(
      BadRequestError,
    );
    await expect(
      saveEventImage(Buffer.from('<html>not an image</html>'), tempDir),
    ).rejects.toThrow(BadRequestError);
  });
});
```

Create `backend/tests/routes/upload.integration.test.ts` testing:
1. `POST /api/uploads/events` returns `401` without token, `403` for non-admin user.
2. `POST /api/uploads/events` returns `400` when sending plain text bytes spoofed with `Content-Type: image/png` or empty body.
3. `POST /api/uploads/events` returns `413` when body exceeds `5mb`.
4. `POST /api/uploads/events` as admin with valid PNG bytes returns `201` `{ imageUrl: '/uploads/events/<uuid>.png' }`, and `GET <imageUrl>` returns `200` with identical bytes (cleaning up the generated test file in `afterEach`).

- [ ] **Step 2: Run tests to verify failure and commit Red tests**

Run: `node ./node_modules/vitest/vitest.mjs run tests/services/upload.service.test.ts tests/routes/upload.integration.test.ts`
Expected: FAIL (`Cannot find module '...upload.service.js'`).

Commit Red: `test(upload): add failing tests for admin event image upload`.

- [ ] **Step 3: Implement upload service, controller, route, and app wiring**

Create `backend/uploads/events/.gitignore`:
```gitignore
*
!.gitignore
```

Create `backend/src/services/upload.service.ts`:
```ts
import crypto from 'node:crypto';
import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { BadRequestError } from '../errors/app-error.js';

export const MAX_EVENT_IMAGE_BYTES = 5 * 1024 * 1024;

const DEFAULT_EVENTS_UPLOAD_DIR = path.resolve(
  path.dirname(fileURLToPath(import.meta.url)),
  '../../uploads/events',
);

const detectImageExtension = (buffer: Buffer): '.png' | '.jpg' | '.webp' | null => {
  if (
    buffer.length >= 8 &&
    buffer[0] === 0x89 &&
    buffer[1] === 0x50 &&
    buffer[2] === 0x4e &&
    buffer[3] === 0x47 &&
    buffer[4] === 0x0d &&
    buffer[5] === 0x0a &&
    buffer[6] === 0x1a &&
    buffer[7] === 0x0a
  ) {
    return '.png';
  }
  if (
    buffer.length >= 3 &&
    buffer[0] === 0xff &&
    buffer[1] === 0xd8 &&
    buffer[2] === 0xff
  ) {
    return '.jpg';
  }
  if (
    buffer.length >= 12 &&
    buffer.subarray(0, 4).toString('ascii') === 'RIFF' &&
    buffer.subarray(8, 12).toString('ascii') === 'WEBP'
  ) {
    return '.webp';
  }
  return null;
};

export async function saveEventImage(
  buffer: Buffer,
  targetDir: string = DEFAULT_EVENTS_UPLOAD_DIR,
): Promise<{ imageUrl: string }> {
  if (!Buffer.isBuffer(buffer) || buffer.length === 0) {
    throw new BadRequestError('Image file payload is required');
  }
  if (buffer.length > MAX_EVENT_IMAGE_BYTES) {
    throw new BadRequestError('Image file exceeds 5 MB limit');
  }

  const ext = detectImageExtension(buffer);
  if (!ext) {
    throw new BadRequestError(
      'Unsupported image format. Upload a PNG, JPEG, or WEBP image',
    );
  }

  await fs.mkdir(targetDir, { recursive: true });
  const filename = `${crypto.randomUUID()}${ext}`;
  await fs.writeFile(path.join(targetDir, filename), buffer);

  return { imageUrl: `/uploads/events/${filename}` };
}
```

Create `backend/src/controllers/upload.controller.ts` & `backend/src/routes/upload.routes.ts`:
- `uploadEventImageHandler`: passes `Buffer.isBuffer(req.body) ? req.body : Buffer.alloc(0)` to `saveEventImage` and responds `201` `{ imageUrl }`.
- `uploadRouter`: applies `authenticate`, `requireRole('admin')`, `express.raw({ type: ['image/png', 'image/jpeg', 'image/webp'], limit: '5mb' })`, `uploadEventImageHandler`.

Update `backend/src/app.ts`:
- Mount `express.static(path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../uploads'))` at `'/uploads'`.
- Mount `app.use('/api/uploads', uploadRouter);`.
- In global error handler, handle Express `entity.too.large` (`type === 'entity.too.large'` or `status === 413`) as `413` `{ error: 'Image file exceeds 5 MB limit' }` (avoiding false 500s).

- [ ] **Step 4: Verify all backend checks and commit Green**

Run in `backend/`:
`node ./node_modules/typescript/bin/tsc --noEmit`
`node ./node_modules/vitest/vitest.mjs run`
Expected: `tsc` exit `0`, all suites pass cleanly.

Commit Green: `feat(upload): add admin event image upload endpoint and static serving`.

---

### Task 3: Frontend Assets, Updated Types, Helpers, Upload Client & Mock Handlers

**Files:**
- Create: `frontend/public/images/categories/concert.svg`
- Create: `frontend/public/images/categories/conference.svg`
- Create: `frontend/public/images/categories/sports.svg`
- Create: `frontend/public/images/categories/theatre.svg`
- Create: `frontend/public/images/categories/event-default.svg`
- Create: `frontend/src/services/uploads.api.ts`
- Modify: `frontend/src/types/event.types.ts`
- Modify: `frontend/src/utils/event-helpers.ts`
- Modify: `frontend/src/hooks/use-events.ts`
- Modify: `frontend/tests/mocks/handlers.ts`
- Test: `frontend/tests/utils/event-helpers.test.ts`
- Test: `frontend/tests/services/uploads.api.test.ts`
- Test: `frontend/tests/hooks/use-events-bookings.test.tsx`

**Interfaces:**
- Produces:
  - `PublicEvent` with `description: string | null`, `imageUrl: string | null`
  - `CreateEventInput` / `UpdateEventInput` with `description?: string | null`, `imageUrl?: string | null`
  - `resolveEventImageUrl(imageUrl: string | null | undefined, category: string): string`
  - `calculateTotalCents(ticketPrice: string | number, tickets: number): number`
  - `splitEventDateTime(isoString: string): { dateLabel: string; timeLabel: string }`
  - `uploadEventImage(file: File): Promise<string>`
  - `useEventQuery(eventId: string)`

- [ ] **Step 1: Write failing unit tests for helpers, upload client, and `useEventQuery` (Red)**

Add to `frontend/tests/utils/event-helpers.test.ts`:
- `resolveEventImageUrl`: resolves `/uploads/events/a.png` against `VITE_API_BASE_URL` origin (`http://localhost:3000/uploads/events/a.png`), keeps `https://cdn.example.com/a.jpg`, falls back to `/images/categories/concert.svg` or `/images/categories/event-default.svg`.
- `calculateTotalCents`: computes exact integer cents (`'24.00', 2` -> `4800`, `'19.99', 3` -> `5997`) without float drift.
- `splitEventDateTime`: returns readable `{ dateLabel, timeLabel }` (e.g., `'Sat, May 16'` / time string) and handles invalid input gracefully.

Create `frontend/tests/services/uploads.api.test.ts`:
- Verifies `uploadEventImage(file)` sends `POST /api/uploads/events` with `Content-Type: file.type` binary payload and returns `imageUrl`, rejecting non-PNG/JPEG/WEBP or >5MB files before network call with clear `Error`.

Add `useEventQuery` test to `frontend/tests/hooks/use-events-bookings.test.tsx`:
- Calls `GET /api/events/:id` and returns event data.

- [ ] **Step 2: Run tests to verify failure and commit Red**

Run in `frontend/`: `node ./node_modules/vitest/vitest.mjs run tests/utils/event-helpers.test.ts tests/services/uploads.api.test.ts tests/hooks/use-events-bookings.test.tsx`
Expected: FAIL (`resolveEventImageUrl`, `uploads.api`, `useEventQuery` missing).

Commit Red: `test(frontend): add failing tests for media helpers, image upload client, and useEventQuery`.

- [ ] **Step 3: Create category SVG artwork and implement types, helpers, API & hook**

1. Create clean, warm-editorial geometric + atmospheric vector illustrations (`800x450` viewBox) in `frontend/public/images/categories/`: `concert.svg`, `conference.svg`, `sports.svg`, `theatre.svg`, `event-default.svg`.
2. Update `frontend/src/types/event.types.ts` adding `description: string | null`, `imageUrl: string | null` on `PublicEvent` and `description?: string | null`, `imageUrl?: string | null` on `CreateEventInput`.
3. Update `frontend/src/utils/event-helpers.ts`:
```ts
const CATEGORY_IMAGE_MAP: Record<string, string> = {
  concert: '/images/categories/concert.svg',
  conference: '/images/categories/conference.svg',
  sports: '/images/categories/sports.svg',
  theatre: '/images/categories/theatre.svg',
};

export function resolveEventImageUrl(
  imageUrl: string | null | undefined,
  category: string,
): string {
  const trimmed = imageUrl?.trim();
  if (trimmed) {
    if (trimmed.startsWith('/uploads/')) {
      const apiBase =
        import.meta.env.VITE_API_BASE_URL || 'http://localhost:3000/api';
      const origin = apiBase.replace(/\/api\/?$/, '');
      return `${origin}${trimmed}`;
    }
    if (trimmed.startsWith('http://') || trimmed.startsWith('https://')) {
      return trimmed;
    }
  }
  const normalizedCategory = category.trim().toLowerCase();
  return (
    CATEGORY_IMAGE_MAP[normalizedCategory] ??
    '/images/categories/event-default.svg'
  );
}

export function calculateTotalCents(
  ticketPrice: string | number,
  tickets: number,
): number {
  const unitCents = Math.round(Number(ticketPrice) * 100);
  if (!Number.isFinite(unitCents) || !Number.isInteger(tickets) || tickets < 0) {
    return 0;
  }
  return unitCents * tickets;
}

export function splitEventDateTime(isoString: string): {
  dateLabel: string;
  timeLabel: string;
} {
  const parsed = new Date(isoString);
  if (Number.isNaN(parsed.getTime())) {
    return { dateLabel: isoString, timeLabel: '' };
  }
  return {
    dateLabel: new Intl.DateTimeFormat('en-US', {
      weekday: 'short',
      month: 'short',
      day: 'numeric',
    }).format(parsed),
    timeLabel: new Intl.DateTimeFormat('en-US', {
      hour: '2-digit',
      minute: '2-digit',
    }).format(parsed),
  };
}
```
4. Create `frontend/src/services/uploads.api.ts`:
```ts
import { apiClient } from './api-client';

const ALLOWED_IMAGE_TYPES = new Set(['image/png', 'image/jpeg', 'image/webp']);
const MAX_UPLOAD_BYTES = 5 * 1024 * 1024;

interface UploadEventImageResponse {
  imageUrl: string;
}

/** Validates image MIME/size client-side and uploads raw image bytes to POST /api/uploads/events. */
export async function uploadEventImage(file: File): Promise<string> {
  if (!ALLOWED_IMAGE_TYPES.has(file.type)) {
    throw new Error('Please choose a PNG, JPEG, or WEBP image');
  }
  if (file.size === 0 || file.size > MAX_UPLOAD_BYTES) {
    throw new Error('Image file must be between 1 byte and 5 MB');
  }

  const response = await apiClient.post<UploadEventImageResponse>(
    '/uploads/events',
    file,
    {
      headers: {
        'Content-Type': file.type,
      },
    },
  );
  return response.data.imageUrl;
}
```
5. Update `frontend/src/hooks/use-events.ts` adding `useEventQuery(eventId: string)`.
6. Update `frontend/tests/mocks/handlers.ts` adding `description`, `imageUrl: null` to `mockEvents` and handlers for `GET ${API_BASE_URL}/events/:id` and `POST ${API_BASE_URL}/uploads/events`, plus update existing frontend test `PublicEvent` fixtures across test files (`event-card.test.tsx`, `events-dashboard-page.test.tsx`, `admin-modals.test.tsx`, `admin-panel-page.test.tsx`, `book-ticket-modal.test.tsx`, `events.api.test.ts`, `use-admin-events.test.tsx`, `use-events-bookings.test.tsx`) to include `description: null, imageUrl: null`.

- [ ] **Step 4: Verify all frontend tests, typecheck, lint & commit Green**

Run in `frontend/`:
`node ./node_modules/typescript/bin/tsc --noEmit`
`node ./node_modules/eslint/bin/eslint.js . --max-warnings=0`
`node ./node_modules/vitest/vitest.mjs run`
Expected: `0` warnings/errors, all suites green.

Commit Green: `feat(frontend): add event media helpers, fallback assets, upload client, and useEventQuery`.

---

### Task 4: Frontend Prestiva App Shell (`AppLayout`) with Top Search & User Dropdown Pill

**Files:**
- Modify: `frontend/src/components/AppLayout.tsx`
- Test: `frontend/tests/components/app-layout.test.tsx`

**Interfaces:**
- Consumes: `useAuth()` (`user`, `isAdmin`, `logout`), React Router `useLocation`, `useNavigate`, `useSearchParams`
- Produces: Top header bar with accessible `Search events` input synced with `?name=...` on `/events` (navigating to `/events?name=...` from any protected route) + top-right User Profile pill menu with Sign Out.

- [ ] **Step 1: Write failing tests for `AppLayout` (Red)**

Create `frontend/tests/components/app-layout.test.tsx`:
1. Renders `Prestiva` brand link to `/events`, `Events`, `My Bookings`, and shows `Admin Panel` only when `isAdmin === true`.
2. Syncs top header search input (`getByRole('searchbox', { name: /search events/i })`) with `?name=` on `/events`, and submits from `/bookings` navigating to `/events?name=Jazz`.
3. Renders user pill (`Alex Harry` + `Member account` / `Admin account`), opens menu on click, closes on Escape, and calls `logout` on clicking `Sign Out`.

- [ ] **Step 2: Run test to verify failure and commit Red**

Run in `frontend/`: `node ./node_modules/vitest/vitest.mjs run tests/components/app-layout.test.tsx`
Expected: FAIL (`Unable to find role "searchbox"`).

Commit Red: `test(frontend): add failing tests for Prestiva top bar search and user menu in AppLayout`.

- [ ] **Step 3: Refactor `AppLayout.tsx`**

Implement clean two-zone Prestiva shell:
- Left sidebar (`aside`): coral `Sparkles` badge + `Prestiva` link (`/events`), `DISCOVER` (`Events`, `My Bookings`), `MANAGEMENT` (`Admin Panel` if `isAdmin`).
- Right main wrapper (`flex-1 flex flex-col min-w-0`):
  - Top bar header (`header` with search pill form syncing `?name=` when `location.pathname === '/events'`, or navigating to `/events?name=...` on submit/input from other routes) and right-aligned user dropdown pill (`getUserInitials(user.name)`, `user.name`, role subtitle, chevron, dropdown panel with **Sign Out** button, Escape & outside-click listeners).
  - Main rounded canvas (`<main><div className="mx-auto max-w-6xl ..."><Outlet /></div></main>`).

- [ ] **Step 4: Run tests, typecheck, lint & commit Green**

Run `tsc --noEmit`, `eslint . --max-warnings=0`, and `vitest run`.
Commit Green: `feat(layout): update AppLayout with Prestiva top search bar and user profile menu`.

---

### Task 5: Frontend Events Discovery Screen (`CategoryBrowser`, `EventFiltersBar`, Photo-First `EventCard`, `EventsDashboardPage`)

**Files:**
- Modify: `frontend/src/components/CategoryBrowser.tsx`
- Modify: `frontend/src/components/EventFiltersBar.tsx`
- Modify: `frontend/src/components/EventCard.tsx`
- Modify: `frontend/src/pages/EventsDashboardPage.tsx`
- Delete: `frontend/src/components/BookTicketModal.tsx`
- Delete: `frontend/tests/components/book-ticket-modal.test.tsx`
- Modify: `frontend/tests/components/event-card.test.tsx`
- Modify: `frontend/tests/pages/events-dashboard-page.test.tsx`

**Interfaces:**
- Consumes: `resolveEventImageUrl`, `formatCurrency`, `formatEventDateTime`, `isEventPast`, `isEventBookable`, `useEventsQuery`
- Produces: Photo-first `EventCard` (`Link` via bottom-right `→` arrow button + accessible title link to `/events/:id`) and URL-synced `EventsDashboardPage`.

- [ ] **Step 1: Update `event-card.test.tsx` and `events-dashboard-page.test.tsx` first (Red)**

Update `frontend/tests/components/event-card.test.tsx`:
- Assert photo header (`img` with resolved URL/fallback), category pill, price & availability status (`Sold Out`, `Event Started`, `14 seats left`, `1 seat left`), event title, `date • venue`, and accessible detail link (`getByRole('link', { name: /view details for golden hour festival/i })` pointing to `/events/${event.id}`).

Update `frontend/tests/pages/events-dashboard-page.test.tsx`:
- Renders `All Events` photo-first grid with status indicators (`Sold Out`, `Event Started`, seats left) and detail links to `/events/:id`.
- Syncs category selection, `EventFiltersBar`, and `?name=` search query param into `GET /api/events/search`.
- Clicking an event card's detail arrow link navigates cleanly into the `/events/:id` route.

Remove `frontend/tests/components/book-ticket-modal.test.tsx` in the Red commit alongside test updates only once `BookTicketModal` removal is planned — wait: keep Red commit pure test changes first (`git rm tests/components/book-ticket-modal.test.tsx` or delete alongside Green cleanup so no dangling import fails tests unexpectedly; deleting obsolete modal test when removing the modal in Green is cleaner!).

- [ ] **Step 2: Run updated tests to verify failure and commit Red**

Run in `frontend/`: `node ./node_modules/vitest/vitest.mjs run tests/components/event-card.test.tsx tests/pages/events-dashboard-page.test.tsx`
Expected: FAIL against old `EventCard` ("Book" button instead of detail link) & modal flow.

Commit Red: `test(events-ui): update EventCard and EventsDashboardPage tests for Prestiva photo cards and detail routing`.

- [ ] **Step 3: Implement `CategoryBrowser`, `EventFiltersBar`, `EventCard`, and `EventsDashboardPage`**

1. **`CategoryBrowser.tsx`:** Keep `"Browse All"` pill visible on the right (calling `onSelectCategory('')`, subtle active highlight when empty), render crisp pastel geometric SVG emblems inside each tile matching Prestiva's shapes (`teal` 8-point burst, `lilac` bowtie/hourglass, `sage` clover, `rose` quatrefoil).
2. **`EventFiltersBar.tsx`:** Refine styling to match Prestiva's pill inputs and warm border tokens while keeping all inputs accessible (`Venue`, `Category`, `Start Date`, `End Date`, `Min Price`, `Max Price`, `Reset Filters`). Note: top bar handles `name` filter cleanly via URL `?name=`, while keeping an optional `Event Name` input inside `EventFiltersBar` (synced with the shared `?name=` param so direct filter tests & top search work seamlessly together!).
3. **`EventCard.tsx`:** Photo-first `article` (`rounded-3xl border border-border bg-card overflow-hidden flex flex-col justify-between shadow-xs`):
   - Top `div.relative.h-48`: `img` using `resolveEventImageUrl(event.imageUrl, event.category)`, top-left category pill, top-right badge (`Sold Out` / `Event Started` / formatted price).
   - Bottom `div.p-5`: event `name` (`<Link>` to `/events/${event.id}`), compact `date • venue` subline, footer row with seat count / status caption and bottom-right circular `→` `<Link aria-label={`View details for ${event.name}`} to={`/events/${event.id}`}>`.
4. **`EventsDashboardPage.tsx`:** Sync `name` filter bidirectionally with `useSearchParams()` (`?name=`), render `CategoryBrowser`, `EventFiltersBar`, and `EventCard` grid. Remove `BookTicketModal.tsx` and `book-ticket-modal.test.tsx`.

- [ ] **Step 4: Run full frontend checks and commit Green**

Run `tsc --noEmit`, `eslint . --max-warnings=0`, `prettier --check .`, and `vitest run`.
Commit Green: `feat(events-ui): redesign EventCard, CategoryBrowser, and EventsDashboardPage to Prestiva layout`.

---

### Task 6: Frontend Dedicated Event Detail & Booking View (`EventDetailPage` at `/events/:id`)

**Files:**
- Create: `frontend/src/pages/EventDetailPage.tsx`
- Modify: `frontend/src/App.tsx:17-39`
- Test: `frontend/tests/pages/event-detail-page.test.tsx`

**Interfaces:**
- Consumes: `useEventQuery(eventId)`, `useBookTicketsMutation()`, `resolveEventImageUrl`, `calculateTotalCents`, `splitEventDateTime`, `formatCurrency`, `isEventPast`, `isEventBookable`
- Produces: `/events/:id` detail route + Prestiva hero banner + 4 geometric bento tiles + overlapping booking card (`- 01 +` stepper, live `calculateTotalCents` total, `Book Now - $XX.XX` disabled on sold-out/past events).

- [ ] **Step 1: Write failing tests for `EventDetailPage` (Red)**

Create `frontend/tests/pages/event-detail-page.test.tsx` covering:
1. Fetches and renders hero image, back link to `/events`, category/venue/`eventCode` pills, title, `description` (and fallback copy when `description` is `null`), plus the 4 metadata bento tiles (`Date`, `Time`, `Venue`, `Seats Left`).
2. Stepper `+`/`-` increments/decrements formatted count (`01` -> `02`), enforces `1 <= tickets <= seatsAvailable`, and updates `Ticket x 2` & **`Total`** via `calculateTotalCents` + CTA text (`Book Now - $48.00`).
3. Submits `POST /api/events/:id/book` on click, disables CTA while submitting, shows confirmation banner with link to `/bookings`, and refreshes displayed seat count.
4. Disables CTA (`Sold Out` / `Event Started`) and stepper buttons when `seatsAvailable === 0` or past `dateTime`.
5. Shows `ErrorAlert` on `404` fetch failure or `409` booking error without crashing.

- [ ] **Step 2: Run test to verify failure and commit Red**

Run in `frontend/`: `node ./node_modules/vitest/vitest.mjs run tests/pages/event-detail-page.test.tsx`
Expected: FAIL (`Cannot find module '.../pages/EventDetailPage'`).

Commit Red: `test(event-detail): add failing tests for EventDetailPage hero, bento tiles, and stepper booking card`.

- [ ] **Step 3: Implement `EventDetailPage` and register `/events/:id` in `App.tsx`**

Implement `frontend/src/pages/EventDetailPage.tsx` matching Prestiva Screen 2 (`7145e520...webp`):
- Hero banner (`h-64 sm:h-80 rounded-3xl overflow-hidden relative`) with floating circular top-left `←` link/button returning to `/events`.
- 2-column grid (`grid-cols-1 lg:grid-cols-[1fr_360px] gap-8 items-start`):
  - Left column: pill tags (`category`, `venue`, `eventCode`), `h1` title, `description` paragraph (fallback: `Join us at ${event.venue} for ${event.name}, a curated ${event.category} experience.`), and 4 pastel geometric bento tiles (`Date`, `Time`, `Venue`, `Seats Left`).
  - Right column (`lg:-mt-28 relative z-10`): elevated booking card (`rounded-3xl border border-border bg-surface/95 backdrop-blur p-6 shadow-lg space-y-5`) with unit price, instant-confirmation subtitle, `-` / padded `01` / `+` stepper, itemized `Ticket x N` + bold `Total` rows (`formatCurrency(totalCents / 100)`), charcoal pill `Book Now - $XX.XX` button (`disabled={!bookable || bookMutation.isPending}`), `ErrorAlert`, and confirmation banner with `<Link to="/bookings">View My Bookings</Link>`.
- Add `<Route path="/events/:id" element={<EventDetailPage />} />` in `frontend/src/App.tsx`.

- [ ] **Step 4: Run tests, typecheck, lint & commit Green**

Run `tsc --noEmit`, `eslint . --max-warnings=0`, `prettier --check .`, and `vitest run`.
Commit Green: `feat(event-detail): implement Prestiva EventDetailPage and instant booking card at /events/:id`.

---

### Task 7: Frontend Admin Event Image Upload, URL & Description Support

**Files:**
- Modify: `frontend/src/schemas/admin-event.schema.ts`
- Modify: `frontend/src/components/AdminEventFormModal.tsx`
- Modify: `frontend/src/pages/AdminPanelPage.tsx`
- Modify: `frontend/tests/schemas/admin-event.schema.test.ts`
- Modify: `frontend/tests/components/admin-modals.test.tsx`
- Modify: `frontend/tests/pages/admin-panel-page.test.tsx`

**Interfaces:**
- Consumes: `uploadEventImage(file)`, `resolveEventImageUrl(imageUrl, category)`
- Produces: Admin Create/Edit form emitting `{ ..., description: string | null, imageUrl: string | null }` plus local file upload wired to `POST /api/uploads/events`.

- [ ] **Step 1: Write failing tests for schema, `AdminEventFormModal`, and `AdminPanelPage` (Red)**

1. Update `frontend/tests/schemas/admin-event.schema.test.ts`:
   - Accepts optional `description` (`<= 1000` chars) and valid `http(s)://...` or `/uploads/events/...` `imageUrl` or empty string.
   - Rejects unsafe `imageUrl` (`javascript:...`, `..`) and `description` > 1000 chars.
2. Update `frontend/tests/components/admin-modals.test.tsx`:
   - Prefills `description` and `imageUrl` on Edit mode; submits `null` when cleared via `Remove image` or empty text.
   - Uploading a valid PNG via file input invokes `POST /api/uploads/events`, populates `imageUrl` with `/uploads/events/...`, renders thumbnail preview, and disables submit while uploading.
   - Shows inline upload error if `uploadEventImage` rejects.
3. Update `frontend/tests/pages/admin-panel-page.test.tsx`:
   - End-to-end AdminPanelPage create/edit submits `description` & `imageUrl` to backend mock handler cleanly.

- [ ] **Step 2: Run tests to verify failure and commit Red**

Run in `frontend/`: `node ./node_modules/vitest/vitest.mjs run tests/schemas/admin-event.schema.test.ts tests/components/admin-modals.test.tsx tests/pages/admin-panel-page.test.tsx`
Expected: FAIL (`Unable to find label "Description"` / `"Event Image"`).

Commit Red: `test(admin): add failing tests for event description, imageUrl validation, and file upload`.

- [ ] **Step 3: Implement schema, `AdminEventFormModal`, and `AdminPanelPage` updates**

1. `frontend/src/schemas/admin-event.schema.ts`:
   - Add `description: z.string().trim().max(1000, 'Description must be 1000 characters or fewer').optional().or(z.literal(''))` and `imageUrl` validated cleanly (`''`, `/^\/uploads\/events\/[a-zA-Z0-9._-]+$/`, or valid `http(s):` URL without `..`).
2. `frontend/src/components/AdminEventFormModal.tsx`:
   - Add `Description` textarea + **Event Image** field: `<input type="file" accept="image/png,image/jpeg,image/webp">` handler calling `uploadEventImage(file)` (`isUploading` lock + `uploadError` inline alert + `setValue('imageUrl', uploadedUrl)`), `Image URL` text field, compact preview (`resolveEventImageUrl(watchedImageUrl, watchedCategory || 'concert')`), and `"Remove image"` button clearing `imageUrl`.
   - Convert blank `description` / `imageUrl` strings to `null` when calling `onSubmit`.
3. `frontend/src/pages/AdminPanelPage.tsx`:
   - Show subtle thumbnail in event row (`resolveEventImageUrl`) and keep all Create / Edit / Add Seats / Delete behaviors passing cleanly.

- [ ] **Step 4: Run full frontend + backend verification suite and commit Green**

Run in `frontend/`:
- `node ./node_modules/typescript/bin/tsc --noEmit`
- `node ./node_modules/eslint/bin/eslint.js . --max-warnings=0`
- `node ./node_modules/prettier/bin/prettier.cjs --check .`
- `node ./node_modules/vitest/vitest.mjs run`
- `node ./node_modules/vite/bin/vite.js build`

Run in `backend/`:
- `node ./node_modules/typescript/bin/tsc --noEmit`
- `node ./node_modules/vitest/vitest.mjs run`

Commit Green: `feat(admin): add event description, image URL, and image file upload to AdminEventFormModal`.

---

## Plan Self-Review Checklist
- **Spec coverage:** Schema & migration (Task 1) ✔, seed (Task 1) ✔, upload endpoint + magic bytes + static `/uploads` (Task 2) ✔, SVG category fallbacks + helpers (Task 3) ✔, Prestiva `AppLayout` top search + user menu (Task 4) ✔, photo-first `EventCard` + `CategoryBrowser` + `EventsDashboardPage` (Task 5) ✔, `/events/:id` `EventDetailPage` + stepper booking card (Task 6) ✔, Admin file upload + URL + description (Task 7) ✔.
- **No placeholders:** Every file path, command, validation rule, and interface matches the repository and spec directly.
- **Type consistency:** `PublicEvent.description: string | null`, `PublicEvent.imageUrl: string | null`, `resolveEventImageUrl`, `calculateTotalCents`, `uploadEventImage`, and `useEventQuery` match identically across Tasks 1–7.
