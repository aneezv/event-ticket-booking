## 1. Project Overview
- **Project Name:** Event Ticket Booking System (TDD Kata)
- **Tech Stack:**
  - **Backend:** Node.js, TypeScript, Express, Prisma ORM, PostgreSQL (or SQLite — no in-memory DBs), JWT (`jsonwebtoken`), `bcrypt`, Jest / Vitest + Supertest
  - **Frontend:** React, TypeScript, Vite, Tailwind CSS, HTML5, CSS3
- **Architecture:** Monorepo containing a RESTful Backend API (`backend/`) and a Single-Page Application (`frontend/`).
- **Core Purpose:** A full-stack event ticket booking platform allowing users to browse, search, book, and cancel event tickets, while enabling admins to manage events and seat inventory—built strictly using Test-Driven Development (TDD).

## 2. Environment & Commands
Run these commands from the repository root (or respective workspace `backend/` / `frontend/`) to build, test, and verify changes:
- **Install dependencies:** `npm install` (or `cd backend && npm install` / `cd frontend && npm install`)
- **Start dev servers:** `npm run dev` (Backend: `cd backend && npm run dev` | Frontend: `cd frontend && npm run dev`)
- **Run full test suite:** `npm test`
- **Run single test file:** `npx vitest run path/to/file.test.ts` (or `npx jest path/to/file.test.ts`)
- **Lint & format:** `npm run lint && npm run format`
- **Typecheck & build:** `npm run typecheck && npm run build`
- **Database migrations:** `cd backend && npx prisma migrate dev`

## 3. Repository Structure
- `backend/`: RESTful API server.
  - `backend/src/routes/`: Express route definitions (Auth, Events, Bookings).
  - `backend/src/controllers/`: Thin request/response handlers and input validation.
  - `backend/src/services/`: Core business logic and domain rules.
  - `backend/src/repositories/`: Database access layer (Prisma queries).
  - `backend/src/middleware/`: JWT authentication, role-based access control (Admin vs. User), and global error handling.
  - `backend/tests/`: Unit and integration tests mirroring `src/`.
- `frontend/`: React + Tailwind CSS SPA.
  - `frontend/src/components/`: Reusable UI components (keep business logic out).
  - `frontend/src/pages/`: Views (Login, Register, Events Dashboard, My Bookings, Admin Panel).
  - `frontend/src/services/`: API client wrappers and auth token handling.
  - `frontend/tests/`: Component and UI tests.
- `prompts/`: Raw, unedited exports of all AI chat sessions used during development (mandatory deliverable).
- `README.md`: Project overview, local setup, screenshots, test report, and mandatory **"My AI Usage"** section.

## 4. Coding Standards & Conventions
- **Strict Typing:** Always use explicit TypeScript types/interfaces. Avoid `any`, `@ts-ignore`, or loose dynamic typing.
- **Separation of Concerns (SOLID):** Keep controllers thin; isolate database queries in repositories and enforce all domain rules in services.
- **Error Handling:** Validate inputs at API boundaries and return clear, structured JSON error responses with appropriate HTTP status codes (`400`, `401`, `403`, `404`, `409`). Never leak stack traces or secrets.
- **Naming Conventions:** `camelCase` for variables/functions, `PascalCase` for classes/components/types, and `kebab-case` for file names (except React components in `PascalCase`).
- **Minimal Diffs:** Only modify files directly relevant to the current task. Avoid unrelated refactoring or formatting noise.

### Domain & Business Rules (Strictly Enforce)
- **Authentication & RBAC:**
  - `POST /api/auth/register`, `POST /api/auth/login` (JWT-based).
  - Admin-only endpoints: `POST /api/events`, `PUT /api/events/:id`, `DELETE /api/events/:id`, `POST /api/events/:id/add-seats`.
  - Protected user endpoints: `GET /api/events`, `GET /api/events/search` (filter by name, venue, category, date range, price range), `POST /api/events/:id/book`, `GET /api/bookings/me`, `POST /api/bookings/:id/cancel`.
- **Event Integrity:** Every event must have a unique ID, unique `eventCode`, `name`, `venue`, `category` (e.g., concert, conference, sports, theatre), `dateTime`, `ticketPrice`, and `seatsAvailable`. Adding or updating an event with a duplicate `eventCode` must be rejected with a clear error.
- **Booking Rules:**
  - Ticket count must be a whole integer >= 1 and <= `seatsAvailable`. Invalid requests must be rejected without modifying `seatsAvailable`.
  - Past events (where `dateTime` has already passed) cannot be booked.
  - Successful bookings must deduct seats atomically and store: `userId`, `eventId`, `tickets`, `totalPrice` (`ticketPrice` at booking time * `tickets`), `bookedAt`, and `status` (`confirmed` | `cancelled`).
- **Cancellation Rules:**
  - Only the user who created the booking can cancel it, and only before the event's `dateTime`.
  - Cancelling marks status as `cancelled` and returns the booked tickets to `seatsAvailable`.
  - A booking cannot be cancelled twice.
- **Frontend Rules:** Disable the "Book" button if an event is sold out (`seatsAvailable === 0`) or has already started. Show "Cancel" only on confirmed, upcoming bookings.

## 5. Testing & Verification Workflow
This project strictly follows **Test-Driven Development (TDD)**. Before considering any task complete, you MUST:
1. **Follow Red-Green-Refactor:**
   - **Red:** Write failing unit/integration tests for the requirement or bug first. Commit or verify the failure.
   - **Green:** Write the minimal implementation required to make the tests pass.
   - **Refactor:** Clean up the code while keeping all tests green.
2. **Verify Quality:** Run the linter, typechecker, and full test suite to ensure zero errors or warnings.
3. **Inspect Changes:** Run `git status` and `git diff` to ensure no debug logs (`console.log`), temporary files, or unintended edits remain.
4. **Git Commit & AI Co-Authorship:** Commit frequently with descriptive messages reflecting the TDD journey. For every AI-assisted commit, append two blank lines followed by the tool's vendor noreply co-author trailer (e.g., `Co-authored-by: Antigravity <noreply@google.com>`, `Co-authored-by: Gemini <noreply@google.com>`, or `Co-authored-by: Claude Code <noreply@anthropic.com>`).

## 6. Guardrails & Prohibitions
- **Secrets & Environment:** NEVER read, print, commit, or modify `.env` files, API keys, JWT secrets, or credentials. Document required keys in `.env.example`.
- **Database Constraints:** NEVER use an in-memory database (e.g., SQLite `:memory:` or mock arrays) for the running application. Use a persistent database file or server.
- **Dependencies:** Do NOT install new third-party packages without asking for confirmation first.
- **Destructive Actions:** Never run destructive database commands (`migrate:fresh`, `db:reset`, `DROP TABLE`), force-push git branches (`git push --force`), or delete existing migration files.
- **Generated Files:** Do not manually edit lockfiles (`package-lock.json`, `pnpm-lock.yaml`) or build artifacts (`dist/`, `build/`).
- **Assessment Integrity:** Never summarize, edit, or alter raw AI chat history placed in `prompts/` (except redacting credentials/PII/local paths). Never reuse code or commits from previous katas.