# Prestiva UI Redesign, Event Media & Detail Booking Flow — Design Spec

**Date:** 2026-12-12  
**Status:** Draft for Review  
**Scope:** Backend media/schema extensions (`description`, `imageUrl`, local image upload) + Frontend Prestiva UI alignment (`AppLayout`, `EventsDashboardPage`, new `EventDetailPage` at `/events/:id`, and `AdminEventFormModal` file upload).

---

## 1. Goals & Design Decisions

1. **Full-Stack Event Media & Editorial Copy:**
   - Extend `Event` with optional `description` and `imageUrl` stored in PostgreSQL and exposed consistently across all backend/frontend contracts.
   - Provide an Admin-only, zero-dependency binary image upload endpoint (`POST /api/uploads/events`) alongside manual `imageUrl` input and curated local category fallback assets.
2. **Prestiva UI Fidelity Without Domain Shortcuts:**
   - Adopt the warm minimalist editorial shell (`AppLayout` top search + user dropdown pill + grouped sidebar nav) and photo-first `All Events` discovery grid (`EventsDashboardPage`).
   - Route ticket purchasing through a dedicated `/events/:id` page (`EventDetailPage`) featuring a wide hero banner, four pastel geometric metadata bento tiles, and an overlapping booking card with a `- 01 +` stepper and live total.
   - Enforce `AGENTS.md` domain truth: omit fake `Services` fees, fake match percentages, fake attendees/host/map widgets, and dead navigation links (`Saved`, `Profile`, `Settings`, `Upgrade Plan`). Compute booking totals strictly as integer-cents `ticketPrice * tickets`.
3. **Strict Red-Green-Refactor TDD:**
   - Every schema change, endpoint, helper, hook, and UI component is driven by failing tests first before implementation.

---

## 2. Backend Design

### 2.1 Database & Seed (`backend/prisma/`)
- **Schema (`schema.prisma`):** Add two nullable fields to `Event`:
  - `description String?`
  - `imageUrl String? @map("image_url")`
- **Migration:** Additive Prisma migration `add_event_description_and_image`.
- **Seed (`prisma/seed.ts`):** Update `SEED_EVENTS` with concise editorial `description` text and `imageUrl: null` (exercising curated category fallback artwork out of the box).

### 2.2 Types, Repository & Service (`backend/src/`)
- **`types/event.types.ts`:**
  - `CreateEventInput` & `UpdateEventInput`: add `description?: string | null` and `imageUrl?: string | null`.
  - `PublicEvent`: add `description: string | null` and `imageUrl: string | null`.
- **`repositories/event.repository.ts` & `services/event.service.ts`:**
  - Map `description` and `imageUrl` inside `toPublicEvent`, `create`, and `update` (explicitly preserving `null` when passed so an admin edit can clear an existing image or description).

### 2.3 Validation (`backend/src/controllers/event.controller.ts`)
- Extend `createEventSchema` and `updateEventSchema`:
  - `description`: optional/nullable trimmed string; empty string transforms to `null`; max length `1000`.
  - `imageUrl`: optional/nullable trimmed string; empty string transforms to `null`; non-empty values must match either:
    - An `http://` or `https://` URL (`z.string().url()` + protocol check), or
    - A relative uploaded image path matching `^\/uploads\/events\/[a-zA-Z0-9._-]+$`.
  - Reject disallowed schemes (`javascript:`, `data:`, path traversal `..`) with `400 Bad Request`.

### 2.4 Image Upload Endpoint (`POST /api/uploads/events`) & Static Serving
- **Route (`backend/src/routes/upload.routes.ts`):**
  - Mounted at `/api/uploads` in `backend/src/app.ts`.
  - Protected by `authenticate` and `requireAdmin` (`401` if unauthenticated, `403` if non-admin).
  - Body parser: `express.raw({ type: ['image/png', 'image/jpeg', 'image/webp'], limit: '5mb' })` scoped to the upload route so standard JSON routes remain untouched.
  - Note: Express 5 `entity.too.large` / unsupported payload errors map cleanly through the global error handler (`413` / `400` structured JSON, no stack trace).
- **Service (`backend/src/services/upload.service.ts`):**
  - Accepts `Buffer` + upload directory path (injectable for isolated test temp directories).
  - Verifies non-empty buffer (`<= 5 * 1024 * 1024` bytes).
  - Detects and verifies true format via magic bytes (never trusting `Content-Type` alone):
    - PNG: `89 50 4E 47 0D 0A 1A 0A` -> `.png`
    - JPEG: `FF D8 FF` -> `.jpg`
    - WEBP: `RIFF` at `0..3` and `WEBP` at `8..11` -> `.webp`
  - Rejects invalid signatures or empty buffers with `BadRequestError` (`400`).
  - Ensures target folder exists (`fs.mkdir(..., { recursive: true })`), writes `<crypto.randomUUID()><ext>`, returns `{ imageUrl: '/uploads/events/<filename>' }`.
- **Static Serving & Git Hygiene (`backend/src/app.ts`, `backend/uploads/events/.gitignore`):**
  - Serve `backend/uploads` at `/uploads` via `express.static`.
  - Commit `backend/uploads/events/.gitignore` (`*\n!.gitignore`) so test/local uploads stay untracked.
  - Note on `CORS`: Existing `cors` setup in `app.ts` allows browser fetches from `CORS_ORIGIN` (`http://localhost:5173`). `<img>` tags load `/uploads/...` cleanly cross-origin; uploaded image fetches with `Authorization` header are covered by existing `allowedHeaders: ['Content-Type', 'Authorization']`.

---

## 3. Frontend Design

### 3.1 Media Helpers & Bundled Fallbacks (`frontend/`)
- **Static Category Fallbacks (`frontend/public/images/categories/`):**
  - Bundle crisp custom vector artwork files (`concert.svg`, `conference.svg`, `sports.svg`, `theatre.svg`, and `event-default.svg`) rendered cleanly offline and in tests with zero external CDN reliance.
- **`utils/event-helpers.ts`:**
  - `resolveEventImageUrl(imageUrl, category)`:
    - Resolves relative `/uploads/...` against the API origin derived from `VITE_API_BASE_URL` (e.g., stripping trailing `/api` -> `http://localhost:3000/uploads/...`).
    - Returns absolute `http(s)://...` URLs unchanged.
    - Falls back to `/images/categories/<normalized-category>.svg` when `imageUrl` is `null`/empty or unknown.
  - Shared `calculateTotalCents(ticketPrice, quantity)` & `splitEventDateTime(dateTime)` helpers formatting date (`Sat, May 16`) and time (`09:00 PM`) cleanly for the Event Detail bento tiles.

### 3.2 App Shell Refactor (`frontend/src/components/AppLayout.tsx`)
- **Left Sidebar (`aside`):**
  - Brand mark: coral circle with star/sparkle icon + `Prestiva` wordmark linking to `/events`.
  - `DISCOVER` group (`Events`, `My Bookings`) and `MANAGEMENT` group (`Admin Panel` for admins only), styled with pill active containers matching the reference.
- **Top Header Bar:**
  - Left-aligned pill `Search` input (`Search events...`) synced with `/events` URL search parameter `?name=...`:
    - When on `/events`, updating search debounces/updates `?name=...` filters cleanly.
    - Submitting the search form from `/bookings`, `/events/:id`, or `/admin` navigates directly to `/events?name=<query>`.
  - Right-aligned User Pill showing user initials badge, `user.name`, and role label (`Member` / `Admin`) toggling a lightweight menu with **Sign Out** (keyboard-accessible with Escape/outside-click close).

### 3.3 Discovery Dashboard (`EventsDashboardPage`, `CategoryBrowser`, `EventFiltersBar`, `EventCard`)
- **`CategoryBrowser.tsx`:**
  - Header `"Browse Categories"` + right-aligned `"Browse All"` pill button (always available to reset/show all).
  - Pastel geometric category cards (`Concerts`, `Conferences`, `Sports`, `Theatre`) using crisp 4-shape geometric SVGs in `pastel-teal`, `pastel-lilac`, `pastel-rose`, `pastel-sage`.
- **`EventFiltersBar.tsx`:**
  - Slim pill-styled filter row for `venue`, `category`, `startDate`, `endDate`, `minPrice`, `maxPrice`, and `Reset Filters`, synced cleanly with URL search parameters (`?name=...` from the top bar + local advanced filters).
- **`EventCard.tsx`:**
  - Rounded photo-first card (`rounded-3xl border border-border bg-card overflow-hidden`):
    - Top `h-48` image (`resolveEventImageUrl(event.imageUrl, event.category)`) with top-left subtle category pill and top-right status/price badge (`Sold Out`, `Event Started`, or formatted price).
    - Card body: bold `event.name`, single-line `date • venue`, seat availability line, and a bottom-right circular `→` link (`Link` to `/events/${event.id}` with accessible label `"View details for <name>"`).
- **Removed:** Inline `"Book"` modal trigger on `EventCard` and `BookTicketModal.tsx` (replaced by `/events/:id`).

### 3.4 Dedicated Event Detail & Instant Booking (`frontend/src/pages/EventDetailPage.tsx` at `/events/:id`)
- **Routing (`App.tsx`):** Add protected route `<Route path="/events/:id" element={<EventDetailPage />} />`.
- **Data Fetching (`hooks/use-events.ts`, `services/events.api.ts`):**
  - `fetchEventById(id)` + `useEventQuery(id)` fetching `GET /api/events/:id` and cached under `queryKeys.events.detail(id)`.
  - Loading skeleton while pending; clean `ErrorAlert` + `"Back to Events"` button when event is missing (`404`) or request fails.
- **Layout:**
  - **Hero Banner (`h-64 sm:h-80`):** Full-width rounded banner image with floating circular top-left `←` Back button navigating to `/events` (or `navigate(-1)` fallback).
  - **Split 2-Column Body (`lg:grid-cols-[1fr_360px]`):**
    - **Left Info Column:** Pills (`category`, `venue`, `eventCode`), bold heading (`event.name`), `event.description` paragraph (falling back to a concise category/venue summary when `null`), and **4-Tile Metadata Bento Grid** (`Date`, `Time`, `Venue`, `Seats Left` using the same 4 pastel geometric emblems).
    - **Right Overlapping Booking Card (`lg:-mt-28 z-10`):**
      - Price header (`$XX.XX / ticket`) and confirmation note (`Instant confirmation • Cancel before start`).
      - Quantity stepper (`-`, padded `01`, `+`) clamped to `1 <= tickets <= event.seatsAvailable`, disabled if `!isEventBookable(event)` or mutation pending.
      - Breakdown rows: `Ticket x <N>` and bold **`Total`** computed in integer cents (`ticketPrice * tickets`).
      - Primary charcoal pill button: `"Book Now - $XX.XX"` (or `"Sold Out"` / `"Event Started"`, `disabled` when `!isEventBookable(event)` or `isPending`).
      - Inline `ErrorAlert` on API errors (`409` / `400`) and inline confirmation banner with `"View My Bookings"` link (`<Link to="/bookings">`) on success, automatically invalidating event list/detail and booking caches.

### 3.5 Admin Upload & Description UI (`frontend/src/components/AdminEventFormModal.tsx`, `frontend/src/schemas/admin-event.schema.ts`, `frontend/src/services/uploads.api.ts`)
- Add optional `description` `<textarea>` (max 1000 chars) and **Event Image** section:
  - File picker (`<input type="file" accept="image/png,image/jpeg,image/webp">`) validating `<= 5 MB` and allowed MIME types before uploading to `POST /api/uploads/events`, showing upload state & inline errors cleanly.
  - Text field for `imageUrl` (supports `/uploads/events/...` or `http(s)://...`) paired with a compact thumbnail preview (`resolveEventImageUrl`) and `"Remove image"` button resetting `imageUrl` to `""` (sent as `null` on submit).
  - Disables form submission while an upload request is active.

---

## 4. Verification & TDD Strategy

1. **Stage 1 — Backend TDD:**
   - Red -> Green -> Refactor for `upload.service.test.ts` (buffer validation, magic bytes, file output), `upload.integration.test.ts` (auth/RBAC, upload + static retrieval, oversize/bad bytes), `event.validation`/`events.integration.test.ts` (`description` & `imageUrl` create/update/clear), and `seed.integration.test.ts`.
   - Verify with `node ./node_modules/typescript/bin/tsc --noEmit` and `node ./node_modules/vitest/vitest.mjs run`.
2. **Stage 2 — Frontend TDD:**
   - Update `tests/mocks/handlers.ts` (seed data + `GET /api/events/:id` + `POST /api/uploads/events`).
   - Red -> Green -> Refactor across `AppLayout` tests, `CategoryBrowser` & `EventCard` tests, `EventsDashboardPage` tests, `EventDetailPage` tests (stepper math, disabled states, booking confirmation, error recovery), and `AdminEventFormModal` tests (upload + URL + clear + description).
   - Verify with `tsc --noEmit`, `eslint . --max-warnings=0`, `prettier --check .`, `vitest run`, and `vite build`.
