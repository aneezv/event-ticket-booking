# Frontend Stack & Core Foundation Design

**Date:** 2026-12-12
**Status:** Approved for planning
**Scope:** Frontend technology stack, tooling, backend CORS configuration, layered client architecture, MSW/Vitest test infrastructure, and core application shell for `frontend/`. Feature pages (Auth UI, Events & Bookings UI, Admin Panel UI) will be implemented in follow-up vertical plans built on this foundation.

---

## 1. Goals & Constraints

- **Framework & Build:** React + TypeScript + Vite + Tailwind CSS v4 (`@tailwindcss/vite`), matching [AGENTS.md](../../../AGENTS.md).
- **Production-Grade Stack:**
  - **Routing:** `react-router-dom`
  - **HTTP Client:** `axios` targeting `VITE_API_BASE_URL` directly (with Express `cors` configured on `backend/`)
  - **Server State & Caching:** `@tanstack/react-query`
  - **Forms & Validation:** `react-hook-form`, `@hookform/resolvers`, `zod`
  - **Icons:** `lucide-react`
  - **Code Quality:** TypeScript (`strict: true`, zero `any`/`@ts-ignore`), ESLint (flat config with `typescript-eslint`, `react-hooks`, `react-refresh`), Prettier
  - **Testing (TDD):** `vitest`, `@testing-library/react`, `@testing-library/user-event`, `@testing-library/jest-dom`, `jsdom`, and `msw` (Mock Service Worker)
- **Strict TDD Discipline:** All behaviors (backend CORS, `auth-storage`, `api-client`, `AuthContext`, route guards, and shell routing) are driven by failing tests first (Red → Green → Refactor).
- **Naming & Coding Conventions:** `kebab-case` for non-component files (`api-client.ts`, `auth-storage.ts`, `use-auth.ts`, `auth.types.ts`) and `PascalCase` for React components, pages, and TypeScript interfaces/types.

---

## 2. Package Stack & Configuration

### 2.1 Frontend Dependencies (`frontend/package.json`)

**Runtime dependencies:**
- `react`, `react-dom`
- `react-router-dom`
- `axios`
- `@tanstack/react-query`
- `react-hook-form`
- `@hookform/resolvers`
- `zod`
- `lucide-react`

**Development dependencies:**
- `vite`, `@vitejs/plugin-react`
- `typescript`, `@types/react`, `@types/react-dom`
- `tailwindcss`, `@tailwindcss/vite`
- `eslint`, `@eslint/js`, `typescript-eslint`, `eslint-plugin-react-hooks`, `eslint-plugin-react-refresh`
- `prettier`
- `vitest`, `jsdom`, `@testing-library/react`, `@testing-library/user-event`, `@testing-library/jest-dom`, `msw`

### 2.2 NPM Scripts (`frontend/package.json`)

- `dev`: `vite`
- `build`: `tsc -b && vite build`
- `preview`: `vite preview`
- `typecheck`: `tsc --noEmit`
- `lint`: `eslint .`
- `format`: `prettier --write .`
- `format:check`: `prettier --check .`
- `test`: `vitest run`

### 2.3 Environment & Backend CORS

- **`frontend/.env.example`:**
  - `VITE_API_BASE_URL=http://localhost:3000/api`
- **`backend/` CORS Integration:**
  - Install `cors` and `@types/cors` in `backend/`.
  - Document `CORS_ORIGIN=http://localhost:5173` in [backend/.env.example](../../../backend/.env.example).
  - Mount `cors({ origin: process.env.CORS_ORIGIN || 'http://localhost:5173' })` in [backend/src/app.ts](../../../backend/src/app.ts) before route handlers.
  - Add an integration test in `backend/tests/` verifying `Access-Control-Allow-Origin` and preflight `OPTIONS` behavior.

---

## 3. Layered Architecture (`frontend/src/`)

Business logic, caching, and raw HTTP concerns stay outside React components:

```text
frontend/
├── index.html
├── vite.config.ts            # React, @tailwindcss/vite, and Vitest jsdom/setup config
├── tsconfig.json             # Strict TS config (no any, no unused locals/params)
├── eslint.config.js          # ESLint 9 flat config
├── .prettierrc               # Prettier formatting rules
├── .env.example              # VITE_API_BASE_URL=http://localhost:3000/api
├── src/
│   ├── main.tsx              # QueryClientProvider + BrowserRouter + AuthProvider + App
│   ├── index.css             # @import "tailwindcss";
│   ├── App.tsx               # Route table (/login, /register, /events, /bookings, /admin)
│   ├── types/                # Explicit TS DTOs matching Express JSON contracts
│   │   ├── api.types.ts      # ApiErrorPayload, ApiClientError
│   │   ├── auth.types.ts     # UserRole, PublicUser, AuthResponse, LoginInput, RegisterInput
│   │   ├── event.types.ts    # PublicEvent, EventSearchFilters, CreateEventInput, UpdateEventInput, AddSeatsInput
│   │   └── booking.types.ts  # BookingStatus, PublicBooking, PublicBookingWithEvent, BookTicketsInput
│   ├── schemas/              # Zod schemas shared with React Hook Form (populated per module)
│   ├── services/             # Storage + Axios client + API modules
│   │   ├── auth-storage.ts   # Safe localStorage persistence for token & PublicUser
│   │   └── api-client.ts     # Configured Axios instance + auth/401/error interceptors
│   ├── context/
│   │   └── AuthContext.tsx   # Session state (user, token, isAuthenticated, isAdmin, setSession, logout)
│   ├── hooks/
│   │   ├── query-keys.ts     # Centralized TanStack Query key factory
│   │   └── use-auth.ts       # Consumer hook for AuthContext
│   ├── components/
│   │   ├── ProtectedRoute.tsx
│   │   ├── AdminRoute.tsx
│   │   └── AppLayout.tsx     # Minimal shell navigation header + <Outlet />
│   └── pages/                # Route view placeholders in Phase 1; fleshed out per UI module
│       ├── LoginPage.tsx
│       ├── RegisterPage.tsx
│       ├── EventsDashboardPage.tsx
│       ├── MyBookingsPage.tsx
│       └── AdminPanelPage.tsx
└── tests/
    ├── setup.ts              # jest-dom, localStorage clear, RTL cleanup, MSW lifecycle
    ├── test-utils.tsx        # renderWithProviders (fresh QueryClient + MemoryRouter + AuthProvider)
    └── mocks/
        ├── handlers.ts       # Default MSW handlers under http://localhost:3000/api
        └── server.ts         # MSW setupServer instance
```

---

## 4. Data Flow, Auth & Error Handling Contracts

### 4.1 Backend API DTO Parity (`src/types/`)

- **`PublicUser`:** `{ id: string; name: string; email: string; role: 'user' | 'admin' }`
- **`AuthResponse`:** `{ user: PublicUser; token: string }`
- **`PublicEvent`:** `{ id: string; eventCode: string; name: string; venue: string; category: string; dateTime: string; ticketPrice: string; seatsAvailable: number }`
- **`PublicBooking`:** `{ id: string; userId: string; eventId: string; tickets: number; totalPrice: string; bookedAt: string; status: 'confirmed' | 'cancelled' }`
- **`PublicBookingWithEvent`:** `PublicBooking & { event: { id: string; eventCode: string; name: string; venue: string; category: string; dateTime: string } }`
- **Error response from backend:** `{ error: string }`

### 4.2 `api-client.ts` & `ApiClientError`

- Base URL resolves from `import.meta.env.VITE_API_BASE_URL || 'http://localhost:3000/api'`.
- **Request interceptor:** Reads current token via `auth-storage.ts` and sets `Authorization: Bearer <token>` when present.
- **Response error normalization:**
  - Extracts `err.response?.data?.error` (falling back to `'An unexpected error occurred'` when unavailable) and HTTP status into a typed `ApiClientError extends Error` (`status: number`, `message: string`).
- **401 handling without circular imports:**
  - `api-client.ts` exports `setUnauthorizedHandler(handler: (() => void) | null)`.
  - On HTTP `401` from any non-auth endpoint (i.e. excluding `/auth/login` and `/auth/register`), the registered `onUnauthorized` handler is invoked so `AuthContext` clears persisted credentials and resets the React Query cache.

### 4.3 `AuthContext.tsx` & Route Guards

- **Initial hydration:** Reads `{ token, user }` synchronously via `auth-storage.ts` (corrupted storage entries are cleared safely).
- **Actions:** `setSession(auth: AuthResponse)` persists credentials and updates React state; `logout()` clears `auth-storage`, clears React state, and calls `queryClient.clear()`.
- **`ProtectedRoute`:** Allows access when `isAuthenticated === true`; otherwise renders `<Navigate to="/login" replace />`.
- **`AdminRoute`:** Requires `isAuthenticated === true` (else `<Navigate to="/login" replace />`) and `user?.role === 'admin'` (else `<Navigate to="/events" replace />`).
- **Public auth routes (`/login`, `/register`):** Redirect authenticated users to `/events`.
- **`/` and unknown routes:** Redirect `/` to `/events` (guarded by `ProtectedRoute`), and unknown paths to `/events`.

---

## 5. Testing Architecture (TDD + MSW)

1. **`tests/setup.ts`:**
   - Registers `@testing-library/jest-dom/vitest`.
   - Calls `server.listen({ onUnhandledRequest: 'error' })` before all tests so missing API mocks fail explicitly.
   - Calls `server.resetHandlers()`, `window.localStorage.clear()`, and `cleanup()` after each test; closes server after all tests.
2. **`tests/test-utils.tsx`:**
   - Exposes `renderWithProviders(ui, { initialEntries?, queryClient? })` using a fresh `QueryClient` with `retry: false` per test, `MemoryRouter`, and `AuthProvider`.
3. **Foundation Tests Required in Implementation Plan 1:**
   - `backend/tests/routes/cors.integration.test.ts`: Verifies `Access-Control-Allow-Origin` and `OPTIONS` preflight headers for configured frontend origin.
   - `frontend/tests/services/auth-storage.test.ts`: Save, load, clear, and malformed JSON resilience.
   - `frontend/tests/services/api-client.test.ts`: Base URL usage, Bearer token attachment, `{ error }` normalization into `ApiClientError`, and `401` unauthorized callback behavior (triggered on protected endpoints, skipped on `/auth/login` and `/auth/register`).
   - `frontend/tests/context/auth-context.test.tsx`: Storage hydration, `setSession`, `logout` clearing storage & React Query cache, and `isAdmin` derivation.
   - `frontend/tests/components/route-guards.test.tsx`: `ProtectedRoute`, `AdminRoute`, and `/login` redirect behavior across anonymous, `'user'`, and `'admin'` states.

---

## 6. Phased Delivery Roadmap

1. **Plan 1 — Frontend Stack & Core Foundation *(this spec)*:** Backend `cors` + `frontend/` scaffold + tooling + types + `auth-storage` + `api-client` + `AuthContext` + route guards + routed shell.
2. **Plan 2 — Auth UI:** `auth.schema.ts`, `auth.api.ts`, `LoginPage`, `RegisterPage` (form validation, server error rendering, redirects).
3. **Plan 3 — Events & Bookings UI:** `events.api.ts`, `bookings.api.ts`, `use-events.ts`, `use-bookings.ts`, `EventsDashboardPage` (search/filters, book flow, sold-out/past disabled states), `MyBookingsPage` (booking list, conditional cancel button).
4. **Plan 4 — Admin Panel UI:** `AdminPanelPage` (create, edit, delete events, add seats, duplicate `eventCode` conflict feedback).
