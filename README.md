# EventPass — Event Ticket Booking System

**Live App:** <http://nvjtawgbzp1cy5vwlh0ienvg.178.83.59.207.sslip.io/login>

A full-stack event ticket booking platform built as a **Test-Driven Development (TDD) kata**. Users can browse, search, book and cancel tickets for concerts, conferences, sports matches and theatre shows. Admins manage the event catalogue and seat inventory.

The project has two parts in one repository:

| Part | Stack |
|------|-------|
| `backend/` | Node.js 22, TypeScript, Express 5, Prisma 7, PostgreSQL 17, JWT (`jsonwebtoken`), `bcrypt`, Zod, Vitest + Supertest |
| `frontend/` | React 19, TypeScript, Vite 7, Tailwind CSS 4, TanStack Query, React Router 7, React Hook Form + Zod, Axios, Vitest + Testing Library + MSW |

---

## Features

### Users
- Register and log in (JWT auth, bcrypt-hashed passwords).
- Browse upcoming events on a dashboard, browse by category (concert, conference, sports, theatre).
- Search and filter by name, venue, category, date range and price range.
- Open an event detail page and book tickets. The "Book" button is disabled when an event is sold out or has already started.
- A "Booking confirmed" modal (with confetti) links straight to the ticket.
- **My Bookings**: view tickets with a QR code, booking status and total price. Cancel confirmed bookings for upcoming events.

### Admins
- Create, edit and delete events, including an optional description and cover image (PNG/JPEG/WebP, up to 5 MB).
- Add seats to an existing event.
- Filter events by type in the admin panel. Destructive actions (cancel, delete, add seats) go through a confirmation dialog.

### Business rules enforced by the API
- Every event has a unique `eventCode`. Creating or updating an event with a duplicate code returns `409`.
- Ticket count must be a whole number between 1 and `seatsAvailable`. Invalid requests do not change seat counts.
- Past events cannot be booked.
- Seats are deducted atomically. Each booking stores `totalPrice` (ticket price at booking time × tickets), `bookedAt` and `status` (`confirmed` | `cancelled`).
- Only the booking's owner can cancel it, and only before the event starts. Cancelling returns the seats. A booking cannot be cancelled twice.
- Errors come back as structured JSON with the right status code (`400`, `401`, `403`, `404`, `409`). No stack traces leak.

---

## Architecture

```
backend/
  prisma/            schema, migrations, seed script
  src/
    routes/          Express routers (auth, events, bookings, uploads)
    controllers/     thin request/response handlers + input validation
    services/        business rules
    repositories/    Prisma queries
    middleware/      JWT auth + role-based access control
    utils/ types/ errors/ config/
  tests/             unit + integration tests (mirrors src/)
  uploads/events/    uploaded event images (served at /uploads)
frontend/
  src/
    pages/           Login, Register, Events Dashboard, Event Detail, My Bookings, Admin Panel
    components/      reusable UI (cards, modals, route guards, QR ticket…)
    hooks/           TanStack Query hooks
    services/        Axios API client + auth token storage
    schemas/         Zod form schemas
  tests/             component, hook, page and schema tests (MSW-mocked API)
prompts/             raw exports of the AI chat sessions used to build this
docs/superpowers/    design specs and implementation plans written before coding
```

### API endpoints

All endpoints are prefixed with `/api`. Everything except register/login needs an `Authorization: Bearer <token>` header.

| Method | Path | Access | Purpose |
|--------|------|--------|---------|
| POST | `/auth/register` | Public | Create an account |
| POST | `/auth/login` | Public | Get a JWT |
| GET | `/events` | User | List events |
| GET | `/events/search` | User | Filter by `name`, `venue`, `category`, date range, price range |
| GET | `/events/:id` | User | Event details |
| POST | `/events/:id/book` | User | Book tickets |
| GET | `/bookings/me` | User | My bookings |
| POST | `/bookings/:id/cancel` | User (owner) | Cancel a booking |
| POST | `/events` | Admin | Create event |
| PUT | `/events/:id` | Admin | Update event |
| DELETE | `/events/:id` | Admin | Delete event |
| POST | `/events/:id/add-seats` | Admin | Add seats |
| POST | `/uploads/events` | Admin | Upload an event image (raw PNG/JPEG/WebP body, max 5 MB) |

`GET /health` returns `{ "status": "ok" }`.

---

## Running locally

### Prerequisites
- **Node.js 22** and npm
- **PostgreSQL 17**. The easiest way is **Docker** with the bundled `docker-compose.yml`.
- Git

### 1. Clone

```bash
git clone <repository-url>
cd event-ticket-booking
```

### 2. Backend

```bash
cd backend

# Start PostgreSQL (user: dbuser / password: dbpassword / db: event_booking, port 5432)
docker compose up -d

# Install dependencies
npm install

# Create your env file and set a strong JWT_SECRET
cp .env.example .env
```

`backend/.env` variables:

| Variable | Example | Notes |
|----------|---------|-------|
| `DATABASE_URL` | `postgresql://dbuser:dbpassword@localhost:5432/event_booking?schema=public` | Matches the docker-compose database |
| `JWT_SECRET` | a long random string | Required |
| `JWT_EXPIRES_IN` | `1h` | Token lifetime |
| `CORS_ORIGIN` | `http://localhost:5173` | Comma-separated list allowed |
| `PORT` | `3000` | Optional. The frontend expects `3000` by default |
| `SEED_ADMIN_EMAIL` / `SEED_ADMIN_PASSWORD` / `SEED_USER_EMAIL` / `SEED_USER_PASSWORD` | | Optional overrides for the seed accounts |

Then set up the database and start the API:

```bash
npx prisma migrate dev     # apply migrations and generate the Prisma client
npm run seed               # optional: demo admin, demo user and sample events
npm run dev                # http://localhost:3000 (watch mode)
```

Check it is running: `curl http://localhost:3000/health`.

**Demo accounts** (created by `npm run seed`):

| Role | Email | Password |
|------|-------|----------|
| Admin | `admin@eventpass.dev` | `Admin1234!` |
| User | `alex@eventpass.dev` | `User1234!` |

### 3. Frontend

In a second terminal:

```bash
cd frontend
npm install
cp .env.example .env       # VITE_API_BASE_URL=http://localhost:3000/api
npm run dev                # http://localhost:5173
```

Open <http://localhost:5173>, log in with a demo account (or register a new one) and start booking.

### 4. Tests and quality checks

Backend (needs the PostgreSQL database from step 2 running, since the integration tests use a real DB):

```bash
cd backend
npm run typecheck
npm test
```

Frontend (the API is mocked with MSW, so no backend is needed):

```bash
cd frontend
npm run lint
npm run format:check
npm run typecheck
npm test
npm run build              # production build in frontend/dist
```

GitHub Actions (`.github/workflows/ci.yml`) runs the same checks on every push and pull request, with a PostgreSQL service container for the backend.

---

## Test Report

All automated unit, integration, component, page, schema, and route-guard suites pass after the final edits (**40 test files, 251 tests passing, 0 failed, 0 skipped**).

### Suite Summary

| Suite | Command | Test Files | Tests Passed | Failed / Skipped | Additional Checks |
|---|---|---:|---:|---:|---|
| **Backend** (`backend/`) | `vitest run` | 13 | 114 | 0 / 0 | `tsc --noEmit` (0 errors) |
| **Frontend** (`frontend/`) | `vitest run --maxWorkers=1` | 27 | 137 | 0 / 0 | `eslint . --max-warnings=0`, `prettier --check .`, `tsc --noEmit`, `vite build` |
| **Total** | | **40** | **251** | **0 / 0** | **All checks green** |

### Backend Test Results (`13` files, `114` tests)

| Test File | Scope | Passed |
|---|---|---:|
| `tests/db/schema.integration.test.ts` | PostgreSQL schema constraints & transactions | 5 |
| `tests/db/seed.integration.test.ts` | Idempotent `seedDatabase` script | 1 |
| `tests/middleware/auth.middleware.test.ts` | JWT verification & admin role guards | 8 |
| `tests/routes/auth.integration.test.ts` | `POST /api/auth/register` & `/login` | 11 |
| `tests/routes/bookings.integration.test.ts` | Booking creation, `/bookings/me`, cancellation | 16 |
| `tests/routes/cors.integration.test.ts` | CORS policy headers & origin checks | 3 |
| `tests/routes/events.integration.test.ts` | Event CRUD, `/search`, `/add-seats`, duplicates | 24 |
| `tests/routes/upload.integration.test.ts` | Binary image upload auth, type & size limits | 5 |
| `tests/services/auth.service.test.ts` | Password hashing & credential validation | 4 |
| `tests/services/booking.service.test.ts` | Ticket booking & cancellation business rules | 12 |
| `tests/services/event.service.test.ts` | Event integrity & filtering service logic | 15 |
| `tests/services/upload.service.test.ts` | Image validation & upload storage helper | 2 |
| `tests/utils/jwt.test.ts` | Token signing & verification utility | 8 |

### Frontend Test Results (`27` files, `137` tests)

| Test File | Scope | Passed |
|---|---|---:|
| `tests/pages/admin-panel-page.test.tsx` | Admin CRUD, seat updates, type filter, cards | 7 |
| `tests/pages/event-detail-page.test.tsx` | Detail view, stepper, booking flow, stamps | 10 |
| `tests/pages/events-dashboard-page.test.tsx` | Category browser, search sync, 2-col grid | 5 |
| `tests/pages/login-page.test.tsx` | Login validation, auth redirect, branding | 7 |
| `tests/pages/my-bookings-page.test.tsx` | Booking cards, `View` QR modal, in-modal cancel | 7 |
| `tests/pages/register-page.test.tsx` | Registration validation, 409 handling | 5 |
| `tests/components/admin-modals.test.tsx` | Event form modal, image upload abort, add seats | 10 |
| `tests/components/app-layout.test.tsx` | Shell layout, search sync, bottom nav, dropdown | 8 |
| `tests/components/error-alert.test.tsx` | Accessible error banner rendering | 2 |
| `tests/components/event-card.test.tsx` | Card metadata, hover gradient, Sold Out/Past overlays | 5 |
| `tests/components/form-input.test.tsx` | Input accessibility & password visibility toggle | 3 |
| `tests/components/route-guards.test.tsx` | Auth, user-only, and admin-only route guards | 5 |
| `tests/context/auth-context.test.tsx` | Session hydration, logout cache clear, 401 handler | 4 |
| `tests/hooks/use-admin-events.test.tsx` | Admin mutations & query cache invalidation | 1 |
| `tests/hooks/use-auth-mutations.test.tsx` | Login & register mutation hooks | 3 |
| `tests/hooks/use-events-bookings.test.tsx` | Event & booking TanStack Query hooks | 3 |
| `tests/schemas/admin-event.schema.test.ts` | Admin event & add-seats Zod schemas | 6 |
| `tests/schemas/auth.schema.test.ts` | Login & register Zod schemas | 4 |
| `tests/schemas/booking.schema.test.ts` | Ticket count Zod validation | 2 |
| `tests/services/api-client.test.ts` | Axios interceptors, auth headers, errors | 7 |
| `tests/services/auth-storage.test.ts` | Local storage persistence & corruption cleanup | 4 |
| `tests/services/auth.api.test.ts` | Auth API wrapper | 4 |
| `tests/services/bookings.api.test.ts` | Bookings API wrapper | 4 |
| `tests/services/events.api.test.ts` | Events API wrapper | 5 |
| `tests/services/uploads.api.test.ts` | Image upload API wrapper | 3 |
| `tests/utils/event-helpers.test.ts` | INR formatting, dates, URL resolution, search | 11 |
| `tests/utils/qr-code.test.ts` | Deterministic ISO-compliant QR matrix encoder | 2 |

---

## Screenshots

### Sign in
![Login page](docs/screenshots/login.png)

### Events dashboard
Browse by category or see all events. Events that have already started are marked "Event Started" and cannot be booked.

![Events dashboard](docs/screenshots/events-dashboard.png)

### Event detail and booking
Pick a ticket count and see the live total before booking.

![Event detail page](docs/screenshots/event-detail.png)

### My bookings
Each booking card shows its status stamp, event details, ticket count and total price.

![My bookings page](docs/screenshots/my-bookings.png)

### Admin panel
Filter events by type, create new events, and edit, delete or add seats to existing ones.

![Admin panel](docs/screenshots/admin-panel.png)

---

## My AI Usage

### Tools I used
- **Antigravity CLI (Gemini 4)**: the main coding agent for most of the build: backend modules, tests, and most of the frontend.
- **Claude Code (Claude Opus)**: later frontend work and fixes: admin panel filters, confirmation dialogs, the confetti "Booking confirmed" modal, event image upload cancellation and progress, CI workflow, and this README.
- **Claude (claude.ai chat)**: a planning and Q&A session.
- **Gemini (web chat)**: drafting the `AGENTS.md` agent instructions from the kata brief, and quick questions while setting up tooling (Vitest, `package.json` config).

Raw, unedited exports of these sessions are in [`prompts/`](prompts/).

### How I used them
1. **Agent rules first.** Before writing code I used Gemini to turn the kata brief into [`AGENTS.md`](AGENTS.md). It sets the stack, folder layout, business rules, a strict Red-Green-Refactor workflow, and guardrails: no reading `.env`, no destructive DB commands, no new dependencies without asking, and a co-author trailer on every AI-assisted commit.
2. **Spec, then plan, then code.** For each module (database schema, auth, events, bookings, frontend foundation, auth UI, events/bookings UI, admin panel, UI and media) the agent first wrote a design spec and/or step-by-step plan, which I reviewed. They are in [`docs/superpowers/`](docs/superpowers/).
3. **TDD with the agent.** I had the AI write failing tests first (the "red" commits are in the history, e.g. `test(frontend): add failing test asserting an in-flight event image upload is cancelled…`), then the minimal code to pass, then a refactor. I ran the test suites myself to check each step.
4. **Review and steer.** I reviewed diffs, asked about folder structure and design choices, and pushed back when output drifted: wrong scroll behaviour after booking, missing admin filters, UX details.
5. **Learning.** I used chat sessions to understand tools I was less familiar with (Vitest, Prisma 7 config, ESM setup).
6. **Documentation.** I used claude and antigravity to write the documentation part and did the formatting.

### Transparency
Every AI-assisted commit carries a `Co-authored-by:` trailer. Out of 161 commits, 152 credit Antigravity, 7 credit Claude Code and 1 credits Claude.

### Reflection
AI sped up the repetitive parts a lot: scaffolding layers, writing many similar test cases, wiring forms and query hooks. The biggest win was writing down rules up front (`AGENTS.md`) and making the agent plan before coding. That kept its output consistent with the architecture and the business rules. The TDD loop also acted as a safety net: when the AI got something subtly wrong (seat-count edge cases, cancellation rules, race conditions in uploads), a failing test caught it instead of me finding it in the UI. The downside is that AI output still needs careful review. It sometimes over-built, touched unrelated files, or needed several rounds on UI behaviour. I stayed responsible for deciding what to build and checking that it was right. The AI was a fast pair programmer, not the decision-maker.
