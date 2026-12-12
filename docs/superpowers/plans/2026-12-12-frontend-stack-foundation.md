# Frontend Stack & Core Foundation Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Set up the production-grade React + TypeScript + Vite + Tailwind CSS v4 frontend foundation, backend CORS integration, strict ESLint/Prettier/TypeScript tooling, Axios + TanStack Query + AuthContext data boundary, Vitest + React Testing Library + MSW test harness, and Prestiva-inspired routed shell.

**Architecture:** The backend adds configurable `cors` middleware before route handlers so the Vite SPA (`http://localhost:5173`) can talk directly to `VITE_API_BASE_URL` (`http://localhost:3000/api`). On the frontend, `auth-storage.ts` persists session state, `api-client.ts` injects Bearer tokens and normalizes `{ error }` into typed `ApiClientError` instances while firing an injected `onUnauthorized` hook on `401`, `AuthContext.tsx` owns session state and clears the React Query cache on logout/401, and `AppLayout` + `ProtectedRoute` / `AdminRoute` enforce route and role boundaries.

**Tech Stack:** React 19, TypeScript (strict), Vite, Tailwind CSS v4 (`@tailwindcss/vite`), React Router v7, Axios, TanStack React Query v5, React Hook Form, `@hookform/resolvers`, Zod, Lucide React, ESLint 9, Prettier, Vitest, React Testing Library, jsdom, MSW v2, Express `cors`.

**Spec:** [docs/superpowers/specs/2026-12-12-frontend-stack-design.md](../specs/2026-12-12-frontend-stack-design.md)

## Global Constraints

- Strict TypeScript (`"strict": true`, no `any`, no `@ts-ignore`).
- File naming: `kebab-case` for non-component files (`api-client.ts`, `auth-storage.ts`, `use-auth.ts`, `auth.types.ts`) and `PascalCase` for React components, pages, and TypeScript interfaces/types.
- Strict Red-Green-Refactor TDD: write failing test(s) first, verify failure, commit Red (`test(...): ...`), write minimal implementation, verify passing tests + lint + typecheck, commit Green (`feat(...): ...`).
- Every AI-assisted commit must include two blank lines followed by `Co-authored-by: Antigravity <AI@users.noreply.github.com>`.
- NEVER read, print, commit, or modify `.env` files (document keys in `.env.example` only).
- Visual theme baseline: warm editorial off-white/stone canvas (`#F5F4F0` / `#FAF9F6`), subtle hairline borders (`#E7E5DF`), charcoal pill primary actions (`#1E1E1E`), coral brand spark accent (`#F06449`), muted secondary text (`#6E6D68`), crisp sidebar + rounded workspace frame matching the user's design references.
- On Windows PowerShell 5.1, use `;` (not `&&`) and write commit messages via UTF-8 without BOM (`[System.IO.File]::WriteAllText(..., [System.Text.UTF8Encoding]::new($false))` + `git commit --cleanup=verbatim -F ...`).

---

### Task 1: Backend CORS Middleware & Environment Configuration

**Files:**
- Modify: `backend/package.json:13-35`
- Modify: `backend/.env.example:1-4`
- Modify: `backend/src/app.ts:1-15`
- Test: `backend/tests/routes/cors.integration.test.ts`

**Interfaces:**
- Consumes: `express` app in `backend/src/app.ts`, `process.env.CORS_ORIGIN` (defaults to `'http://localhost:5173'`)
- Produces: Express CORS middleware returning `Access-Control-Allow-Origin` for configured frontend origin and `OPTIONS` preflight responses.

- [ ] **Step 1: Install `cors` and `@types/cors` in `backend/` and update `backend/.env.example`**

Run from `backend/`:
```powershell
npm install cors; npm install -D @types/cors
```

Update `backend/.env.example`:
```dotenv
PORT=3000
DATABASE_URL="postgresql://dbuser:dbpassword@localhost:5432/event_booking?schema=public"
JWT_SECRET="replace-with-a-strong-random-secret"
JWT_EXPIRES_IN="1h"
CORS_ORIGIN="http://localhost:5173"
```

- [ ] **Step 2: Write the failing CORS integration test**

Create `backend/tests/routes/cors.integration.test.ts`:
```typescript
import request from 'supertest';
import { describe, expect, it } from 'vitest';
import app from '../../src/app.js';

describe('CORS middleware', () => {
  it('sets Access-Control-Allow-Origin for the default frontend origin', async () => {
    const response = await request(app)
      .get('/health')
      .set('Origin', 'http://localhost:5173');

    expect(response.status).toBe(200);
    expect(response.headers['access-control-allow-origin']).toBe(
      'http://localhost:5173',
    );
  });

  it('responds to OPTIONS preflight requests with allowed methods and headers', async () => {
    const response = await request(app)
      .options('/api/events')
      .set('Origin', 'http://localhost:5173')
      .set('Access-Control-Request-Method', 'POST')
      .set('Access-Control-Request-Headers', 'Authorization,Content-Type');

    expect(response.status).toBe(204);
    expect(response.headers['access-control-allow-origin']).toBe(
      'http://localhost:5173',
    );
    expect(response.headers['access-control-allow-headers']).toContain(
      'Authorization',
    );
  });

  it('omits Access-Control-Allow-Origin for disallowed origins', async () => {
    const response = await request(app)
      .get('/health')
      .set('Origin', 'https://untrusted.example.com');

    expect(response.status).toBe(200);
    expect(response.headers['access-control-allow-origin']).toBeUndefined();
  });
});
```

- [ ] **Step 3: Run test to verify it fails, then commit Red**

Run from `backend/`:
```powershell
node .\node_modules\vitest\vitest.mjs run tests/routes/cors.integration.test.ts
```
Expected: FAIL (`expected undefined to be 'http://localhost:5173'`).

Commit Red from repo root:
```powershell
git add backend/package.json backend/package-lock.json backend/.env.example backend/tests/routes/cors.integration.test.ts
[System.IO.File]::WriteAllText('.git/COMMIT_MSG_TASK1_RED', "test(backend): add failing CORS integration tests`n`n`nCo-authored-by: Antigravity <AI@users.noreply.github.com>`n", [System.Text.UTF8Encoding]::new($false))
git commit --cleanup=verbatim -F .git/COMMIT_MSG_TASK1_RED
Remove-Item .git/COMMIT_MSG_TASK1_RED -ErrorAction SilentlyContinue
```

- [ ] **Step 4: Mount `cors` in `backend/src/app.ts`**

Edit `backend/src/app.ts` to import `cors` and register it before `express.json()`:
```typescript
import cors from 'cors';
import express, { Express, NextFunction, Request, Response } from 'express';
import authRouter from './routes/auth.routes.js';
import bookingRouter from './routes/booking.routes.js';
import eventRouter from './routes/event.routes.js';

const app: Express = express();
const allowedOrigin = process.env.CORS_ORIGIN || 'http://localhost:5173';

app.use(
  cors({
    origin: allowedOrigin,
    allowedHeaders: ['Content-Type', 'Authorization'],
    methods: ['GET', 'POST', 'PUT', 'DELETE', 'OPTIONS'],
  }),
);
app.use(express.json());
```

- [ ] **Step 5: Run backend tests & typecheck, then commit Green**

Run from `backend/`:
```powershell
node .\node_modules\typescript\bin\tsc --noEmit; node .\node_modules\vitest\vitest.mjs run
```
Expected: Typecheck passes (`0` errors) and all backend tests pass (10 files, 104 tests).

Commit Green from repo root:
```powershell
git add backend/src/app.ts
[System.IO.File]::WriteAllText('.git/COMMIT_MSG_TASK1_GREEN', "feat(backend): configure CORS middleware for frontend origin`n`n`nCo-authored-by: Antigravity <AI@users.noreply.github.com>`n", [System.Text.UTF8Encoding]::new($false))
git commit --cleanup=verbatim -F .git/COMMIT_MSG_TASK1_GREEN
Remove-Item .git/COMMIT_MSG_TASK1_GREEN -ErrorAction SilentlyContinue
```

---

### Task 2: Frontend Workspace Scaffold, Tooling, Theme Tokens, DTO Types & MSW Infrastructure

**Files:**
- Create: `frontend/package.json`
- Create: `frontend/.env.example`
- Create: `frontend/.gitignore`
- Create: `frontend/index.html`
- Create: `frontend/vite.config.ts`
- Create: `frontend/tsconfig.json`
- Create: `frontend/eslint.config.js`
- Create: `frontend/.prettierrc`
- Create: `frontend/src/index.css`
- Create: `frontend/src/types/api.types.ts`
- Create: `frontend/src/types/auth.types.ts`
- Create: `frontend/src/types/event.types.ts`
- Create: `frontend/src/types/booking.types.ts`
- Create: `frontend/src/hooks/query-keys.ts`
- Create: `frontend/tests/mocks/handlers.ts`
- Create: `frontend/tests/mocks/server.ts`
- Create: `frontend/tests/setup.ts`

**Interfaces:**
- Produces:
  - `ApiErrorPayload`, `ApiClientError` (`frontend/src/types/api.types.ts`)
  - `UserRole`, `PublicUser`, `AuthResponse`, `LoginInput`, `RegisterInput` (`frontend/src/types/auth.types.ts`)
  - `PublicEvent`, `EventSearchFilters`, `CreateEventInput`, `UpdateEventInput`, `AddSeatsInput` (`frontend/src/types/event.types.ts`)
  - `BookingStatus`, `PublicBooking`, `PublicBookingWithEvent`, `BookTicketsInput` (`frontend/src/types/booking.types.ts`)
  - `queryKeys` (`frontend/src/hooks/query-keys.ts`)
  - `server` (`frontend/tests/mocks/server.ts`), `handlers` (`frontend/tests/mocks/handlers.ts`), `API_BASE_URL` (`'http://localhost:3000/api'`)

- [ ] **Step 1: Create `frontend/package.json`, `frontend/.env.example`, `frontend/.gitignore`, and install dependencies**

Create `frontend/package.json`:
```json
{
  "name": "frontend",
  "private": true,
  "version": "1.0.0",
  "type": "module",
  "scripts": {
    "dev": "vite",
    "build": "tsc --noEmit && vite build",
    "preview": "vite preview",
    "typecheck": "tsc --noEmit",
    "lint": "eslint .",
    "format": "prettier --write .",
    "format:check": "prettier --check .",
    "test": "vitest run"
  },
  "dependencies": {
    "@hookform/resolvers": "^5.0.1",
    "@tanstack/react-query": "^5.90.0",
    "axios": "^1.13.2",
    "lucide-react": "^0.562.0",
    "react": "^19.2.0",
    "react-dom": "^19.2.0",
    "react-hook-form": "^7.71.1",
    "react-router-dom": "^7.12.0",
    "zod": "^4.3.5"
  },
  "devDependencies": {
    "@eslint/js": "^9.39.2",
    "@tailwindcss/vite": "^4.1.18",
    "@testing-library/jest-dom": "^6.9.1",
    "@testing-library/react": "^16.3.1",
    "@testing-library/user-event": "^14.6.1",
    "@types/react": "^19.2.8",
    "@types/react-dom": "^19.2.3",
    "@vitejs/plugin-react": "^5.1.2",
    "eslint": "^9.39.2",
    "eslint-plugin-react-hooks": "^7.0.1",
    "eslint-plugin-react-refresh": "^0.4.26",
    "globals": "^16.0.0",
    "jsdom": "^27.4.0",
    "msw": "^2.12.7",
    "prettier": "^3.7.4",
    "tailwindcss": "^4.1.18",
    "typescript": "^5.9.3",
    "typescript-eslint": "^8.53.0",
    "vitest": "^4.0.18"
  }
}
```
*(Note: If any exact semver fails resolution during `npm install`, use the latest compatible major version matching the spec packages.)*

Create `frontend/.env.example`:
```dotenv
VITE_API_BASE_URL=http://localhost:3000/api
```

Create `frontend/.gitignore`:
```gitignore
node_modules
dist
.env
.env.*
!.env.example
```

Run from `frontend/`:
```powershell
npm install
```

- [ ] **Step 2: Create Vite, TypeScript, ESLint, Prettier, HTML, and Tailwind v4 theme configs**

Create `frontend/index.html`:
```html
<!doctype html>
<html lang="en">
  <head>
    <meta charset="UTF-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1.0" />
    <title>Prestiva — Event Ticket Booking</title>
  </head>
  <body class="bg-canvas text-ink antialiased">
    <div id="root"></div>
    <script type="module" src="/src/main.tsx"></script>
  </body>
</html>
```

Create `frontend/vite.config.ts`:
```typescript
import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import { defineConfig } from 'vitest/config';

export default defineConfig({
  plugins: [react(), tailwindcss()],
  test: {
    environment: 'jsdom',
    setupFiles: ['./tests/setup.ts'],
    css: false,
  },
});
```

Create `frontend/tsconfig.json`:
```json
{
  "compilerOptions": {
    "target": "ES2022",
    "useDefineForClassFields": true,
    "lib": ["ES2022", "DOM", "DOM.Iterable"],
    "module": "ESNext",
    "skipLibCheck": true,
    "moduleResolution": "bundler",
    "allowImportingTsExtensions": true,
    "isolatedModules": true,
    "moduleDetection": "force",
    "noEmit": true,
    "jsx": "react-jsx",
    "strict": true,
    "noUnusedLocals": true,
    "noUnusedParameters": true,
    "noFallthroughCasesInSwitch": true,
    "types": ["vitest/globals", "@testing-library/jest-dom"]
  },
  "include": ["src", "tests", "vite.config.ts"]
}
```

Create `frontend/eslint.config.js`:
```javascript
import js from '@eslint/js';
import reactHooks from 'eslint-plugin-react-hooks';
import reactRefresh from 'eslint-plugin-react-refresh';
import globals from 'globals';
import tseslint from 'typescript-eslint';

export default tseslint.config(
  { ignores: ['dist'] },
  {
    extends: [js.configs.recommended, ...tseslint.configs.recommended],
    files: ['**/*.{ts,tsx}'],
    languageOptions: {
      ecmaVersion: 2022,
      globals: globals.browser,
    },
    plugins: {
      'react-hooks': reactHooks,
    },
    rules: {
      ...reactHooks.configs.recommended.rules,
      '@typescript-eslint/no-explicit-any': 'error',
    },
  },
  {
    files: ['src/**/*.{ts,tsx}'],
    plugins: {
      'react-refresh': reactRefresh,
    },
    rules: {
      'react-refresh/only-export-components': [
        'warn',
        { allowConstantExport: true },
      ],
    },
  },
);
```

Create `frontend/.prettierrc`:
```json
{
  "semi": true,
  "singleQuote": true,
  "trailingComma": "all",
  "printWidth": 80
}
```

Create `frontend/src/index.css`:
```css
@import 'tailwindcss';

@theme {
  --color-canvas: #f5f4f0;
  --color-surface: #faf9f6;
  --color-card: #ffffff;
  --color-border: #e7e5df;
  --color-ink: #191918;
  --color-muted: #6e6d68;
  --color-accent: #f06449;
  --color-accent-hover: #df543a;
  --color-charcoal: #1e1e1e;
  --color-charcoal-hover: #2d2d2c;
  --color-pastel-teal: #8ac7c0;
  --color-pastel-lilac: #b5a8d5;
  --color-pastel-rose: #d89aa2;
  --color-pastel-sage: #9bbf7d;
}
```

- [ ] **Step 3: Create TypeScript DTO types and React Query key factory**

Create `frontend/src/types/api.types.ts`:
```typescript
export interface ApiErrorPayload {
  error: string;
}

export class ApiClientError extends Error {
  public readonly status: number;

  constructor(message: string, status: number) {
    super(message);
    this.name = 'ApiClientError';
    this.status = status;
  }
}
```

Create `frontend/src/types/auth.types.ts`:
```typescript
export type UserRole = 'user' | 'admin';

export interface PublicUser {
  id: string;
  name: string;
  email: string;
  role: UserRole;
}

export interface AuthResponse {
  user: PublicUser;
  token: string;
}

export interface LoginInput {
  email: string;
  password: string;
}

export interface RegisterInput {
  name: string;
  email: string;
  password: string;
}
```

Create `frontend/src/types/event.types.ts`:
```typescript
export interface PublicEvent {
  id: string;
  eventCode: string;
  name: string;
  venue: string;
  category: string;
  dateTime: string;
  ticketPrice: string;
  seatsAvailable: number;
}

export interface EventSearchFilters {
  name?: string;
  venue?: string;
  category?: string;
  startDate?: string;
  endDate?: string;
  minPrice?: number;
  maxPrice?: number;
}

export interface CreateEventInput {
  eventCode: string;
  name: string;
  venue: string;
  category: string;
  dateTime: string;
  ticketPrice: number;
  seatsAvailable: number;
}

export type UpdateEventInput = Partial<CreateEventInput>;

export interface AddSeatsInput {
  seats: number;
}
```

Create `frontend/src/types/booking.types.ts`:
```typescript
export type BookingStatus = 'confirmed' | 'cancelled';

export interface PublicBooking {
  id: string;
  userId: string;
  eventId: string;
  tickets: number;
  totalPrice: string;
  bookedAt: string;
  status: BookingStatus;
}

export interface BookingEventSummary {
  id: string;
  eventCode: string;
  name: string;
  venue: string;
  category: string;
  dateTime: string;
}

export interface PublicBookingWithEvent extends PublicBooking {
  event: BookingEventSummary;
}

export interface BookTicketsInput {
  tickets: number;
}
```

Create `frontend/src/hooks/query-keys.ts`:
```typescript
import type { EventSearchFilters } from '../types/event.types';

export const queryKeys = {
  events: {
    all: ['events'] as const,
    list: () => ['events', 'list'] as const,
    search: (filters: EventSearchFilters) =>
      ['events', 'search', filters] as const,
    detail: (eventId: string) => ['events', 'detail', eventId] as const,
  },
  bookings: {
    all: ['bookings'] as const,
    me: () => ['bookings', 'me'] as const,
  },
} as const;
```

- [ ] **Step 4: Create MSW server, default handlers, and `tests/setup.ts`**

Create `frontend/tests/mocks/handlers.ts`:
```typescript
import { http, HttpResponse } from 'msw';
import type { AuthResponse } from '../../src/types/auth.types';
import type { PublicBookingWithEvent } from '../../src/types/booking.types';
import type { PublicEvent } from '../../src/types/event.types';

export const API_BASE_URL = 'http://localhost:3000/api';

export const mockEvents: PublicEvent[] = [
  {
    id: '11111111-1111-4111-8111-111111111111',
    eventCode: 'EVT-2026-001',
    name: 'Golden Hour Festival',
    venue: 'Rooftop, New York',
    category: 'concert',
    dateTime: '2027-05-16T21:00:00.000Z',
    ticketPrice: '24.00',
    seatsAvailable: 14,
  },
];

export const mockBookings: PublicBookingWithEvent[] = [
  {
    id: '22222222-2222-4222-8222-222222222222',
    userId: '33333333-3333-4333-8333-333333333333',
    eventId: mockEvents[0].id,
    tickets: 2,
    totalPrice: '48.00',
    bookedAt: '2026-12-12T10:00:00.000Z',
    status: 'confirmed',
    event: {
      id: mockEvents[0].id,
      eventCode: mockEvents[0].eventCode,
      name: mockEvents[0].name,
      venue: mockEvents[0].venue,
      category: mockEvents[0].category,
      dateTime: mockEvents[0].dateTime,
    },
  },
];

export const mockAuthResponse: AuthResponse = {
  user: {
    id: '33333333-3333-4333-8333-333333333333',
    name: 'Alex Harry',
    email: 'alex@example.com',
    role: 'user',
  },
  token: 'mock-jwt-token',
};

export const handlers = [
  http.post(`${API_BASE_URL}/auth/login`, () => {
    return HttpResponse.json(mockAuthResponse, { status: 200 });
  }),
  http.post(`${API_BASE_URL}/auth/register`, () => {
    return HttpResponse.json(mockAuthResponse, { status: 201 });
  }),
  http.get(`${API_BASE_URL}/events`, () => {
    return HttpResponse.json({ events: mockEvents }, { status: 200 });
  }),
  http.get(`${API_BASE_URL}/bookings/me`, () => {
    return HttpResponse.json({ bookings: mockBookings }, { status: 200 });
  }),
];
```

Create `frontend/tests/mocks/server.ts`:
```typescript
import { setupServer } from 'msw/node';
import { handlers } from './handlers';

export const server = setupServer(...handlers);
```

Create `frontend/tests/setup.ts`:
```typescript
import '@testing-library/jest-dom/vitest';
import { cleanup } from '@testing-library/react';
import { afterAll, afterEach, beforeAll } from 'vitest';
import { server } from './mocks/server';

beforeAll(() => {
  server.listen({ onUnhandledRequest: 'error' });
});

afterEach(() => {
  server.resetHandlers();
  window.localStorage.clear();
  cleanup();
});

afterAll(() => {
  server.close();
});
```

- [ ] **Step 5: Verify tooling (`typecheck`, `lint`, `format:check`) and commit scaffold**

Run from `frontend/`:
```powershell
npm run format; npm run typecheck; npm run lint; npm run format:check
```
Expected: All three verification checks exit `0`.

Commit scaffold from repo root:
```powershell
git add frontend
[System.IO.File]::WriteAllText('.git/COMMIT_MSG_TASK2', "chore(frontend): initialize Vite React Tailwind ESLint Vitest MSW scaffold`n`n`nCo-authored-by: Antigravity <AI@users.noreply.github.com>`n", [System.Text.UTF8Encoding]::new($false))
git commit --cleanup=verbatim -F .git/COMMIT_MSG_TASK2
Remove-Item .git/COMMIT_MSG_TASK2 -ErrorAction SilentlyContinue
```

---

### Task 3: Auth Storage Service (`auth-storage.ts`) [TDD]

**Files:**
- Create: `frontend/src/services/auth-storage.ts`
- Test: `frontend/tests/services/auth-storage.test.ts`

**Interfaces:**
- Consumes: `AuthResponse` (`frontend/src/types/auth.types.ts`)
- Produces:
  - `getStoredAuth(): AuthResponse | null`
  - `getStoredToken(): string | null`
  - `setStoredAuth(auth: AuthResponse): void`
  - `clearStoredAuth(): void`

- [ ] **Step 1: Write failing tests for `auth-storage.ts`**

Create `frontend/tests/services/auth-storage.test.ts`:
```typescript
import { describe, expect, it } from 'vitest';
import {
  clearStoredAuth,
  getStoredAuth,
  getStoredToken,
  setStoredAuth,
} from '../../src/services/auth-storage';
import type { AuthResponse } from '../../src/types/auth.types';

const sampleAuth: AuthResponse = {
  user: {
    id: 'user-1',
    name: 'Alex Harry',
    email: 'alex@example.com',
    role: 'user',
  },
  token: 'jwt-token-123',
};

describe('auth-storage', () => {
  it('returns null when nothing is stored', () => {
    expect(getStoredAuth()).toBeNull();
    expect(getStoredToken()).toBeNull();
  });

  it('persists and retrieves auth session and token', () => {
    setStoredAuth(sampleAuth);

    expect(getStoredAuth()).toEqual(sampleAuth);
    expect(getStoredToken()).toBe('jwt-token-123');
  });

  it('clears stored auth session', () => {
    setStoredAuth(sampleAuth);
    clearStoredAuth();

    expect(getStoredAuth()).toBeNull();
    expect(getStoredToken()).toBeNull();
  });

  it('returns null and clears storage when stored JSON is corrupted or incomplete', () => {
    window.localStorage.setItem('etb_auth_session', '{not-valid-json');
    expect(getStoredAuth()).toBeNull();
    expect(window.localStorage.getItem('etb_auth_session')).toBeNull();

    window.localStorage.setItem(
      'etb_auth_session',
      JSON.stringify({ token: '', user: { id: 'x' } }),
    );
    expect(getStoredAuth()).toBeNull();
    expect(window.localStorage.getItem('etb_auth_session')).toBeNull();
  });
});
```

- [ ] **Step 2: Run test to verify it fails, then commit Red**

Run from `frontend/`:
```powershell
node .\node_modules\vitest\vitest.mjs run tests/services/auth-storage.test.ts
```
Expected: FAIL (`Failed to resolve import "../../src/services/auth-storage"`).

Commit Red from repo root:
```powershell
git add frontend/tests/services/auth-storage.test.ts
[System.IO.File]::WriteAllText('.git/COMMIT_MSG_TASK3_RED', "test(frontend): add failing auth-storage unit tests`n`n`nCo-authored-by: Antigravity <AI@users.noreply.github.com>`n", [System.Text.UTF8Encoding]::new($false))
git commit --cleanup=verbatim -F .git/COMMIT_MSG_TASK3_RED
Remove-Item .git/COMMIT_MSG_TASK3_RED -ErrorAction SilentlyContinue
```

- [ ] **Step 3: Write minimal implementation of `frontend/src/services/auth-storage.ts`**

Create `frontend/src/services/auth-storage.ts`:
```typescript
import type { AuthResponse, PublicUser } from '../types/auth.types';

const AUTH_STORAGE_KEY = 'etb_auth_session';

function isPublicUser(value: unknown): value is PublicUser {
  if (typeof value !== 'object' || value === null) {
    return false;
  }

  const candidate = value as Record<string, unknown>;
  return (
    typeof candidate.id === 'string' &&
    candidate.id.length > 0 &&
    typeof candidate.name === 'string' &&
    typeof candidate.email === 'string' &&
    (candidate.role === 'user' || candidate.role === 'admin')
  );
}

export function getStoredAuth(): AuthResponse | null {
  const raw = window.localStorage.getItem(AUTH_STORAGE_KEY);
  if (!raw) {
    return null;
  }

  try {
    const parsed: unknown = JSON.parse(raw);
    if (
      typeof parsed === 'object' &&
      parsed !== null &&
      typeof (parsed as Record<string, unknown>).token === 'string' &&
      ((parsed as Record<string, unknown>).token as string).length > 0 &&
      isPublicUser((parsed as Record<string, unknown>).user)
    ) {
      return parsed as AuthResponse;
    }
  } catch {
    // Corrupted JSON falls through to cleanup
  }

  window.localStorage.removeItem(AUTH_STORAGE_KEY);
  return null;
}

export function getStoredToken(): string | null {
  return getStoredAuth()?.token ?? null;
}

export function setStoredAuth(auth: AuthResponse): void {
  window.localStorage.setItem(AUTH_STORAGE_KEY, JSON.stringify(auth));
}

export function clearStoredAuth(): void {
  window.localStorage.removeItem(AUTH_STORAGE_KEY);
}
```

- [ ] **Step 4: Run tests, lint, typecheck, and commit Green**

Run from `frontend/`:
```powershell
npm run typecheck; npm run lint; npm run format:check; node .\node_modules\vitest\vitest.mjs run tests/services/auth-storage.test.ts
```
Expected: All 4 tests pass; typecheck/lint/format pass.

Commit Green from repo root:
```powershell
git add frontend/src/services/auth-storage.ts
[System.IO.File]::WriteAllText('.git/COMMIT_MSG_TASK3_GREEN', "feat(frontend): implement local auth storage service`n`n`nCo-authored-by: Antigravity <AI@users.noreply.github.com>`n", [System.Text.UTF8Encoding]::new($false))
git commit --cleanup=verbatim -F .git/COMMIT_MSG_TASK3_GREEN
Remove-Item .git/COMMIT_MSG_TASK3_GREEN -ErrorAction SilentlyContinue
```

---

### Task 4: Axios API Client (`api-client.ts`) & Error Normalization [TDD]

**Files:**
- Create: `frontend/src/services/api-client.ts`
- Test: `frontend/tests/services/api-client.test.ts`

**Interfaces:**
- Consumes: `getStoredToken` (`auth-storage.ts`), `ApiClientError`, `ApiErrorPayload` (`api.types.ts`)
- Produces:
  - `apiClient` (AxiosInstance)
  - `setUnauthorizedHandler(handler: (() => void) | null): void`

- [ ] **Step 1: Write failing tests for `api-client.ts` using MSW**

Create `frontend/tests/services/api-client.test.ts`:
```typescript
import { http, HttpResponse } from 'msw';
import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  apiClient,
  setUnauthorizedHandler,
} from '../../src/services/api-client';
import { setStoredAuth } from '../../src/services/auth-storage';
import { ApiClientError } from '../../src/types/api.types';
import { API_BASE_URL } from '../mocks/handlers';
import { server } from '../mocks/server';

describe('apiClient', () => {
  afterEach(() => {
    setUnauthorizedHandler(null);
  });

  it('targets the configured backend API base URL', () => {
    expect(apiClient.defaults.baseURL).toBe(API_BASE_URL);
  });

  it('attaches Authorization Bearer token when session exists and omits it otherwise', async () => {
    let capturedAuthHeader: string | null = null;

    server.use(
      http.get(`${API_BASE_URL}/events`, ({ request }) => {
        capturedAuthHeader = request.headers.get('authorization');
        return HttpResponse.json({ events: [] });
      }),
    );

    await apiClient.get('/events');
    expect(capturedAuthHeader).toBeNull();

    setStoredAuth({
      token: 'secret-jwt-token',
      user: {
        id: 'u1',
        name: 'Alex',
        email: 'alex@example.com',
        role: 'user',
      },
    });

    await apiClient.get('/events');
    expect(capturedAuthHeader).toBe('Bearer secret-jwt-token');
  });

  it('normalizes backend { error } responses into ApiClientError', async () => {
    server.use(
      http.post(`${API_BASE_URL}/events/evt-1/book`, () => {
        return HttpResponse.json(
          { error: 'Not enough seats available' },
          { status: 409 },
        );
      }),
    );

    await expect(
      apiClient.post('/events/evt-1/book', { tickets: 5 }),
    ).rejects.toMatchObject({
      name: 'ApiClientError',
      status: 409,
      message: 'Not enough seats available',
    });
  });

  it('falls back to generic message when error payload lacks an error string', async () => {
    server.use(
      http.get(`${API_BASE_URL}/events`, () => {
        return HttpResponse.json({ detail: 'bad' }, { status: 500 });
      }),
    );

    let caughtError: unknown;
    try {
      await apiClient.get('/events');
    } catch (error) {
      caughtError = error;
    }

    expect(caughtError).toBeInstanceOf(ApiClientError);
    expect((caughtError as ApiClientError).status).toBe(500);
    expect((caughtError as ApiClientError).message).toBe(
      'An unexpected error occurred',
    );
  });

  it('invokes onUnauthorized for 401 on protected endpoints but skips /auth/login and /auth/register', async () => {
    const onUnauthorized = vi.fn();
    setUnauthorizedHandler(onUnauthorized);

    server.use(
      http.post(`${API_BASE_URL}/auth/login`, () =>
        HttpResponse.json({ error: 'Invalid credentials' }, { status: 401 }),
      ),
      http.post(`${API_BASE_URL}/auth/register`, () =>
        HttpResponse.json({ error: 'Unauthorized' }, { status: 401 }),
      ),
      http.get(`${API_BASE_URL}/bookings/me`, () =>
        HttpResponse.json({ error: 'Token expired' }, { status: 401 }),
      ),
    );

    await expect(
      apiClient.post('/auth/login', { email: 'a@b.com', password: 'wrong' }),
    ).rejects.toBeInstanceOf(ApiClientError);
    expect(onUnauthorized).not.toHaveBeenCalled();

    await expect(
      apiClient.post('/auth/register', {
        name: 'Alex',
        email: 'a@b.com',
        password: 'password123',
      }),
    ).rejects.toBeInstanceOf(ApiClientError);
    expect(onUnauthorized).not.toHaveBeenCalled();

    await expect(apiClient.get('/bookings/me')).rejects.toBeInstanceOf(
      ApiClientError,
    );
    expect(onUnauthorized).toHaveBeenCalledTimes(1);
  });
});
```

- [ ] **Step 2: Run test to verify it fails, then commit Red**

Run from `frontend/`:
```powershell
node .\node_modules\vitest\vitest.mjs run tests/services/api-client.test.ts
```
Expected: FAIL (`Failed to resolve import "../../src/services/api-client"`).

Commit Red from repo root:
```powershell
git add frontend/tests/services/api-client.test.ts
[System.IO.File]::WriteAllText('.git/COMMIT_MSG_TASK4_RED', "test(frontend): add failing api-client tests with MSW`n`n`nCo-authored-by: Antigravity <AI@users.noreply.github.com>`n", [System.Text.UTF8Encoding]::new($false))
git commit --cleanup=verbatim -F .git/COMMIT_MSG_TASK4_RED
Remove-Item .git/COMMIT_MSG_TASK4_RED -ErrorAction SilentlyContinue
```

- [ ] **Step 3: Write minimal implementation of `frontend/src/services/api-client.ts`**

Create `frontend/src/services/api-client.ts`:
```typescript
import axios, { AxiosError, InternalAxiosRequestConfig } from 'axios';
import { ApiClientError, ApiErrorPayload } from '../types/api.types';
import { getStoredToken } from './auth-storage';

const DEFAULT_API_BASE_URL = 'http://localhost:3000/api';
const PUBLIC_AUTH_PATHS = ['/auth/login', '/auth/register'];

let unauthorizedHandler: (() => void) | null = null;

export function setUnauthorizedHandler(handler: (() => void) | null): void {
  unauthorizedHandler = handler;
}

function isPublicAuthRequest(url?: string): boolean {
  if (!url) {
    return false;
  }
  return PUBLIC_AUTH_PATHS.some((path) => url.includes(path));
}

export const apiClient = axios.create({
  baseURL: import.meta.env.VITE_API_BASE_URL || DEFAULT_API_BASE_URL,
  headers: {
    'Content-Type': 'application/json',
  },
});

apiClient.interceptors.request.use((config: InternalAxiosRequestConfig) => {
  const token = getStoredToken();
  if (token) {
    config.headers.set('Authorization', `Bearer ${token}`);
  }
  return config;
});

apiClient.interceptors.response.use(
  (response) => response,
  (error: AxiosError<ApiErrorPayload>) => {
    const status = error.response?.status ?? 0;
    const serverMessage = error.response?.data?.error;
    const message =
      typeof serverMessage === 'string' && serverMessage.length > 0
        ? serverMessage
        : 'An unexpected error occurred';

    if (
      status === 401 &&
      unauthorizedHandler &&
      !isPublicAuthRequest(error.config?.url)
    ) {
      unauthorizedHandler();
    }

    return Promise.reject(new ApiClientError(message, status));
  },
);
```

- [ ] **Step 4: Run tests, lint, typecheck, and commit Green**

Run from `frontend/`:
```powershell
npm run typecheck; npm run lint; npm run format:check; node .\node_modules\vitest\vitest.mjs run tests/services/api-client.test.ts
```
Expected: All 5 tests pass; typecheck/lint/format pass.

Commit Green from repo root:
```powershell
git add frontend/src/services/api-client.ts
[System.IO.File]::WriteAllText('.git/COMMIT_MSG_TASK4_GREEN', "feat(frontend): implement axios apiClient with auth and error normalization`n`n`nCo-authored-by: Antigravity <AI@users.noreply.github.com>`n", [System.Text.UTF8Encoding]::new($false))
git commit --cleanup=verbatim -F .git/COMMIT_MSG_TASK4_GREEN
Remove-Item .git/COMMIT_MSG_TASK4_GREEN -ErrorAction SilentlyContinue
```

---

### Task 5: `AuthContext` & `useAuth` Hook [TDD]

**Files:**
- Create: `frontend/src/context/AuthContext.tsx`
- Create: `frontend/src/hooks/use-auth.ts`
- Test: `frontend/tests/context/auth-context.test.tsx`

**Interfaces:**
- Consumes: `getStoredAuth`, `setStoredAuth`, `clearStoredAuth` (`auth-storage.ts`), `setUnauthorizedHandler` (`api-client.ts`), `useQueryClient` (`@tanstack/react-query`)
- Produces:
  - `AuthContextValue` (`user: PublicUser | null`, `token: string | null`, `isAuthenticated: boolean`, `isAdmin: boolean`, `setSession: (auth: AuthResponse) => void`, `logout: () => void`)
  - `AuthProvider` (`frontend/src/context/AuthContext.tsx`)
  - `useAuth(): AuthContextValue` (`frontend/src/hooks/use-auth.ts`)

- [ ] **Step 1: Write failing tests for `AuthContext` & `useAuth`**

Create `frontend/tests/context/auth-context.test.tsx`:
```typescript
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, render, screen } from '@testing-library/react';
import { http, HttpResponse } from 'msw';
import { describe, expect, it } from 'vitest';
import { AuthProvider } from '../../src/context/AuthContext';
import { useAuth } from '../../src/hooks/use-auth';
import { apiClient } from '../../src/services/api-client';
import { getStoredAuth, setStoredAuth } from '../../src/services/auth-storage';
import { API_BASE_URL } from '../mocks/handlers';
import { server } from '../mocks/server';

function AuthConsumer() {
  const { user, token, isAuthenticated, isAdmin, setSession, logout } =
    useAuth();

  return (
    <div>
      <span data-testid="authenticated">{String(isAuthenticated)}</span>
      <span data-testid="admin">{String(isAdmin)}</span>
      <span data-testid="email">{user?.email ?? 'none'}</span>
      <span data-testid="token">{token ?? 'none'}</span>
      <button
        type="button"
        onClick={() =>
          setSession({
            token: 'admin-jwt',
            user: {
              id: 'admin-1',
              name: 'Ada Admin',
              email: 'ada@example.com',
              role: 'admin',
            },
          })
        }
      >
        Set Admin Session
      </button>
      <button type="button" onClick={logout}>
        Logout
      </button>
    </div>
  );
}

describe('AuthContext & useAuth', () => {
  it('throws when useAuth is used outside AuthProvider', () => {
    expect(() => render(<AuthConsumer />)).toThrow(
      'useAuth must be used within an AuthProvider',
    );
  });

  it('hydrates initial session from local storage', () => {
    setStoredAuth({
      token: 'stored-token',
      user: {
        id: 'u-1',
        name: 'Alex',
        email: 'alex@example.com',
        role: 'user',
      },
    });

    const queryClient = new QueryClient();
    render(
      <QueryClientProvider client={queryClient}>
        <AuthProvider>
          <AuthConsumer />
        </AuthProvider>
      </QueryClientProvider>,
    );

    expect(screen.getByTestId('authenticated')).toHaveTextContent('true');
    expect(screen.getByTestId('admin')).toHaveTextContent('false');
    expect(screen.getByTestId('email')).toHaveTextContent('alex@example.com');
    expect(screen.getByTestId('token')).toHaveTextContent('stored-token');
  });

  it('persists session on setSession and clears state, storage, and QueryClient cache on logout', () => {
    const queryClient = new QueryClient();
    queryClient.setQueryData(['bookings', 'me'], [{ id: 'b1' }]);

    render(
      <QueryClientProvider client={queryClient}>
        <AuthProvider>
          <AuthConsumer />
        </AuthProvider>
      </QueryClientProvider>,
    );

    expect(screen.getByTestId('authenticated')).toHaveTextContent('false');

    act(() => {
      screen.getByRole('button', { name: 'Set Admin Session' }).click();
    });

    expect(screen.getByTestId('authenticated')).toHaveTextContent('true');
    expect(screen.getByTestId('admin')).toHaveTextContent('true');
    expect(getStoredAuth()?.token).toBe('admin-jwt');

    act(() => {
      screen.getByRole('button', { name: 'Logout' }).click();
    });

    expect(screen.getByTestId('authenticated')).toHaveTextContent('false');
    expect(screen.getByTestId('email')).toHaveTextContent('none');
    expect(getStoredAuth()).toBeNull();
    expect(queryClient.getQueryData(['bookings', 'me'])).toBeUndefined();
  });

  it('automatically logs out and clears cache when apiClient receives 401 on a protected call', async () => {
    setStoredAuth({
      token: 'expired-token',
      user: {
        id: 'u-1',
        name: 'Alex',
        email: 'alex@example.com',
        role: 'user',
      },
    });

    server.use(
      http.get(`${API_BASE_URL}/bookings/me`, () =>
        HttpResponse.json({ error: 'Token expired' }, { status: 401 }),
      ),
    );

    const queryClient = new QueryClient();
    queryClient.setQueryData(['bookings', 'me'], [{ id: 'b1' }]);

    render(
      <QueryClientProvider client={queryClient}>
        <AuthProvider>
          <AuthConsumer />
        </AuthProvider>
      </QueryClientProvider>,
    );

    await expect(apiClient.get('/bookings/me')).rejects.toThrow(
      'Token expired',
    );

    expect(screen.getByTestId('authenticated')).toHaveTextContent('false');
    expect(getStoredAuth()).toBeNull();
    expect(queryClient.getQueryData(['bookings', 'me'])).toBeUndefined();
  });
});
```

- [ ] **Step 2: Run test to verify it fails, then commit Red**

Run from `frontend/`:
```powershell
node .\node_modules\vitest\vitest.mjs run tests/context/auth-context.test.tsx
```
Expected: FAIL (`Failed to resolve import "../../src/context/AuthContext"`).

Commit Red from repo root:
```powershell
git add frontend/tests/context/auth-context.test.tsx
[System.IO.File]::WriteAllText('.git/COMMIT_MSG_TASK5_RED', "test(frontend): add failing AuthContext and useAuth tests`n`n`nCo-authored-by: Antigravity <AI@users.noreply.github.com>`n", [System.Text.UTF8Encoding]::new($false))
git commit --cleanup=verbatim -F .git/COMMIT_MSG_TASK5_RED
Remove-Item .git/COMMIT_MSG_TASK5_RED -ErrorAction SilentlyContinue
```

- [ ] **Step 3: Implement `frontend/src/context/AuthContext.tsx` and `frontend/src/hooks/use-auth.ts`**

Create `frontend/src/context/AuthContext.tsx`:
```tsx
import { useQueryClient } from '@tanstack/react-query';
import {
  createContext,
  ReactNode,
  useCallback,
  useEffect,
  useMemo,
  useState,
} from 'react';
import { setUnauthorizedHandler } from '../services/api-client';
import {
  clearStoredAuth,
  getStoredAuth,
  setStoredAuth,
} from '../services/auth-storage';
import type { AuthResponse, PublicUser } from '../types/auth.types';

export interface AuthContextValue {
  user: PublicUser | null;
  token: string | null;
  isAuthenticated: boolean;
  isAdmin: boolean;
  setSession: (auth: AuthResponse) => void;
  logout: () => void;
}

// eslint-disable-next-line react-refresh/only-export-components
export const AuthContext = createContext<AuthContextValue | null>(null);

interface AuthProviderProps {
  children: ReactNode;
}

export function AuthProvider({ children }: AuthProviderProps) {
  const queryClient = useQueryClient();
  const [session, setSessionState] = useState<AuthResponse | null>(() =>
    getStoredAuth(),
  );

  const setSession = useCallback((auth: AuthResponse) => {
    setStoredAuth(auth);
    setSessionState(auth);
  }, []);

  const logout = useCallback(() => {
    clearStoredAuth();
    setSessionState(null);
    queryClient.clear();
  }, [queryClient]);

  useEffect(() => {
    setUnauthorizedHandler(logout);
    return () => {
      setUnauthorizedHandler(null);
    };
  }, [logout]);

  const value = useMemo<AuthContextValue>(
    () => ({
      user: session?.user ?? null,
      token: session?.token ?? null,
      isAuthenticated: session !== null,
      isAdmin: session?.user.role === 'admin',
      setSession,
      logout,
    }),
    [session, setSession, logout],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}
```

Create `frontend/src/hooks/use-auth.ts`:
```typescript
import { useContext } from 'react';
import { AuthContext, AuthContextValue } from '../context/AuthContext';

export function useAuth(): AuthContextValue {
  const context = useContext(AuthContext);
  if (!context) {
    throw new Error('useAuth must be used within an AuthProvider');
  }
  return context;
}
```

- [ ] **Step 4: Run tests, lint, typecheck, and commit Green**

Run from `frontend/`:
```powershell
npm run typecheck; npm run lint; npm run format:check; node .\node_modules\vitest\vitest.mjs run tests/context/auth-context.test.tsx
```
Expected: All 4 tests pass; typecheck/lint/format pass.

Commit Green from repo root:
```powershell
git add frontend/src/context/AuthContext.tsx frontend/src/hooks/use-auth.ts
[System.IO.File]::WriteAllText('.git/COMMIT_MSG_TASK5_GREEN', "feat(frontend): implement AuthContext, useAuth, and 401 cache reset`n`n`nCo-authored-by: Antigravity <AI@users.noreply.github.com>`n", [System.Text.UTF8Encoding]::new($false))
git commit --cleanup=verbatim -F .git/COMMIT_MSG_TASK5_GREEN
Remove-Item .git/COMMIT_MSG_TASK5_GREEN -ErrorAction SilentlyContinue
```

---

### Task 6: Route Guards (`ProtectedRoute`, `AdminRoute`), Prestiva-Inspired `AppLayout`, Page Placeholders & `App.tsx` Shell [TDD]

**Files:**
- Create: `frontend/tests/test-utils.tsx`
- Create: `frontend/tests/components/route-guards.test.tsx`
- Create: `frontend/src/components/ProtectedRoute.tsx`
- Create: `frontend/src/components/AdminRoute.tsx`
- Create: `frontend/src/components/AppLayout.tsx`
- Create: `frontend/src/pages/LoginPage.tsx`
- Create: `frontend/src/pages/RegisterPage.tsx`
- Create: `frontend/src/pages/EventsDashboardPage.tsx`
- Create: `frontend/src/pages/MyBookingsPage.tsx`
- Create: `frontend/src/pages/AdminPanelPage.tsx`
- Create: `frontend/src/App.tsx`
- Create: `frontend/src/main.tsx`

**Interfaces:**
- Consumes: `AuthProvider`, `useAuth` (`Task 5`), `setStoredAuth` (`Task 3`)
- Produces:
  - `renderWithProviders(ui, { initialEntries?, queryClient? })` (`frontend/tests/test-utils.tsx`)
  - `ProtectedRoute`, `AdminRoute`, `AppLayout`, `AppRoutes` (`App.tsx` exports `AppRoutes` and default `App` for clean router testing)

- [ ] **Step 1: Create `frontend/tests/test-utils.tsx` and write failing route guard & shell tests**

Create `frontend/tests/test-utils.tsx`:
```tsx
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, RenderOptions } from '@testing-library/react';
import type { ReactElement } from 'react';
import { MemoryRouter } from 'react-router-dom';
import { AuthProvider } from '../src/context/AuthContext';

export interface RenderWithProvidersOptions extends Omit<
  RenderOptions,
  'wrapper'
> {
  initialEntries?: string[];
  queryClient?: QueryClient;
}

export function createTestQueryClient(): QueryClient {
  return new QueryClient({
    defaultOptions: {
      queries: { retry: false },
      mutations: { retry: false },
    },
  });
}

export function renderWithProviders(
  ui: ReactElement,
  {
    initialEntries = ['/'],
    queryClient = createTestQueryClient(),
    ...renderOptions
  }: RenderWithProvidersOptions = {},
) {
  function Wrapper({ children }: { children: React.ReactNode }) {
    return (
      <QueryClientProvider client={queryClient}>
        <MemoryRouter initialEntries={initialEntries}>
          <AuthProvider>{children}</AuthProvider>
        </MemoryRouter>
      </QueryClientProvider>
    );
  }

  return {
    queryClient,
    ...render(ui, { wrapper: Wrapper, ...renderOptions }),
  };
}
```

Create `frontend/tests/components/route-guards.test.tsx`:
```tsx
import { screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';
import App from '../../src/App';
import { setStoredAuth } from '../../src/services/auth-storage';
import { renderWithProviders } from '../test-utils';

describe('Route guards & App shell', () => {
  it('redirects anonymous users from /, /events, /bookings, and /admin to /login', () => {
    for (const path of ['/', '/events', '/bookings', '/admin']) {
      const { unmount } = renderWithProviders(<App />, {
        initialEntries: [path],
      });

      expect(
        screen.getByRole('heading', { name: /sign in/i }),
      ).toBeInTheDocument();
      unmount();
    }
  });

  it('allows anonymous users to view /register', () => {
    renderWithProviders(<App />, { initialEntries: ['/register'] });
    expect(
      screen.getByRole('heading', { name: /create account/i }),
    ).toBeInTheDocument();
  });

  it('allows authenticated regular users to access /events and /bookings, hides Admin link, and redirects /admin, /login, and unknown paths to /events', () => {
    setStoredAuth({
      token: 'user-jwt',
      user: {
        id: 'u1',
        name: 'Alex Harry',
        email: 'alex@example.com',
        role: 'user',
      },
    });

    const { unmount } = renderWithProviders(<App />, {
      initialEntries: ['/events'],
    });
    expect(
      screen.getByRole('heading', { name: /events dashboard/i }),
    ).toBeInTheDocument();
    expect(screen.getByText('Alex Harry')).toBeInTheDocument();
    expect(
      screen.queryByRole('link', { name: /admin panel/i }),
    ).not.toBeInTheDocument();
    unmount();

    for (const redirectedPath of ['/admin', '/login', '/register', '/missing']) {
      const view = renderWithProviders(<App />, {
        initialEntries: [redirectedPath],
      });
      expect(
        screen.getByRole('heading', { name: /events dashboard/i }),
      ).toBeInTheDocument();
      view.unmount();
    }

    renderWithProviders(<App />, { initialEntries: ['/bookings'] });
    expect(
      screen.getByRole('heading', { name: /my bookings/i }),
    ).toBeInTheDocument();
  });

  it('allows admin users to see Admin Panel link and access /admin', () => {
    setStoredAuth({
      token: 'admin-jwt',
      user: {
        id: 'a1',
        name: 'Ada Admin',
        email: 'ada@example.com',
        role: 'admin',
      },
    });

    renderWithProviders(<App />, { initialEntries: ['/admin'] });
    expect(
      screen.getByRole('heading', { name: /admin panel/i }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole('link', { name: /admin panel/i }),
    ).toBeInTheDocument();
  });

  it('logs out via the sidebar Sign Out button and redirects to /login', async () => {
    const user = userEvent.setup();
    setStoredAuth({
      token: 'user-jwt',
      user: {
        id: 'u1',
        name: 'Alex Harry',
        email: 'alex@example.com',
        role: 'user',
      },
    });

    renderWithProviders(<App />, { initialEntries: ['/events'] });

    await user.click(screen.getByRole('button', { name: /sign out/i }));

    expect(
      screen.getByRole('heading', { name: /sign in/i }),
    ).toBeInTheDocument();
  });
});
```

- [ ] **Step 2: Run test to verify it fails, then commit Red**

Run from `frontend/`:
```powershell
node .\node_modules\vitest\vitest.mjs run tests/components/route-guards.test.tsx
```
Expected: FAIL (`Failed to resolve import "../../src/App"`).

Commit Red from repo root:
```powershell
git add frontend/tests/test-utils.tsx frontend/tests/components/route-guards.test.tsx
[System.IO.File]::WriteAllText('.git/COMMIT_MSG_TASK6_RED', "test(frontend): add failing route guard and App shell tests`n`n`nCo-authored-by: Antigravity <AI@users.noreply.github.com>`n", [System.Text.UTF8Encoding]::new($false))
git commit --cleanup=verbatim -F .git/COMMIT_MSG_TASK6_RED
Remove-Item .git/COMMIT_MSG_TASK6_RED -ErrorAction SilentlyContinue
```

- [ ] **Step 3: Implement guards, Prestiva-inspired `AppLayout`, placeholder pages, `App.tsx`, and `main.tsx`**

Create `frontend/src/components/ProtectedRoute.tsx`:
```tsx
import { Navigate, Outlet } from 'react-router-dom';
import { useAuth } from '../hooks/use-auth';

export function ProtectedRoute() {
  const { isAuthenticated } = useAuth();

  if (!isAuthenticated) {
    return <Navigate to="/login" replace />;
  }

  return <Outlet />;
}
```

Create `frontend/src/components/AdminRoute.tsx`:
```tsx
import { Navigate, Outlet } from 'react-router-dom';
import { useAuth } from '../hooks/use-auth';

export function AdminRoute() {
  const { isAuthenticated, isAdmin } = useAuth();

  if (!isAuthenticated) {
    return <Navigate to="/login" replace />;
  }

  if (!isAdmin) {
    return <Navigate to="/events" replace />;
  }

  return <Outlet />;
}
```

Create `frontend/src/components/AppLayout.tsx`:
```tsx
import { Calendar, LogOut, ShieldCheck, Sparkles, Ticket } from 'lucide-react';
import { NavLink, Outlet } from 'react-router-dom';
import { useAuth } from '../hooks/use-auth';

function navLinkClassName({ isActive }: { isActive: boolean }): string {
  const base =
    'flex items-center gap-3 rounded-full px-3.5 py-2 text-sm font-medium transition';
  return isActive
    ? `${base} bg-card text-ink border border-border shadow-xs`
    : `${base} text-muted hover:text-ink hover:bg-card/60`;
}

export function AppLayout() {
  const { user, isAdmin, logout } = useAuth();

  return (
    <div className="min-h-screen bg-canvas text-ink flex flex-col md:flex-row">
      <aside className="w-full md:w-64 shrink-0 border-b md:border-b-0 md:border-r border-border bg-surface p-5 flex flex-col justify-between gap-6">
        <div className="space-y-6">
          <div className="flex items-center gap-2.5 px-2">
            <span className="inline-flex h-8 w-8 items-center justify-center rounded-full bg-accent text-white">
              <Sparkles className="h-4 w-4" />
            </span>
            <span className="text-lg font-semibold tracking-tight">
              Prestiva
            </span>
          </div>

          <div className="space-y-4">
            <div>
              <p className="px-3 mb-2 text-[11px] font-semibold uppercase tracking-wider text-muted">
                Discover
              </p>
              <nav className="space-y-1">
                <NavLink to="/events" className={navLinkClassName}>
                  <Calendar className="h-4 w-4" />
                  Events
                </NavLink>
                <NavLink to="/bookings" className={navLinkClassName}>
                  <Ticket className="h-4 w-4" />
                  My Bookings
                </NavLink>
              </nav>
            </div>

            {isAdmin && (
              <div>
                <p className="px-3 mb-2 text-[11px] font-semibold uppercase tracking-wider text-muted">
                  Management
                </p>
                <nav className="space-y-1">
                  <NavLink to="/admin" className={navLinkClassName}>
                    <ShieldCheck className="h-4 w-4" />
                    Admin Panel
                  </NavLink>
                </nav>
              </div>
            )}
          </div>
        </div>

        <div className="rounded-2xl border border-border bg-card p-3.5 space-y-3">
          <div>
            <p className="text-sm font-semibold text-ink truncate">
              {user?.name}
            </p>
            <p className="text-xs text-muted capitalize">{user?.role} account</p>
          </div>
          <button
            type="button"
            onClick={logout}
            className="w-full inline-flex items-center justify-center gap-2 rounded-full border border-border bg-surface px-3 py-1.5 text-xs font-medium text-ink hover:bg-canvas transition cursor-pointer"
          >
            <LogOut className="h-3.5 w-3.5" />
            Sign Out
          </button>
        </div>
      </aside>

      <main className="flex-1 p-6 md:p-8 overflow-y-auto">
        <div className="mx-auto max-w-6xl rounded-3xl border border-border bg-card/70 p-6 md:p-8 shadow-xs">
          <Outlet />
        </div>
      </main>
    </div>
  );
}
```

Create the five focused page placeholders:
`frontend/src/pages/LoginPage.tsx`:
```tsx
export function LoginPage() {
  return (
    <div className="min-h-screen bg-canvas flex items-center justify-center p-6">
      <div className="w-full max-w-md rounded-3xl border border-border bg-card p-8 shadow-xs">
        <h1 className="text-2xl font-semibold text-ink">Sign In</h1>
      </div>
    </div>
  );
}
```

`frontend/src/pages/RegisterPage.tsx`:
```tsx
export function RegisterPage() {
  return (
    <div className="min-h-screen bg-canvas flex items-center justify-center p-6">
      <div className="w-full max-w-md rounded-3xl border border-border bg-card p-8 shadow-xs">
        <h1 className="text-2xl font-semibold text-ink">Create Account</h1>
      </div>
    </div>
  );
}
```

`frontend/src/pages/EventsDashboardPage.tsx`:
```tsx
export function EventsDashboardPage() {
  return (
    <div>
      <h1 className="text-2xl font-semibold text-ink">Events Dashboard</h1>
    </div>
  );
}
```

`frontend/src/pages/MyBookingsPage.tsx`:
```tsx
export function MyBookingsPage() {
  return (
    <div>
      <h1 className="text-2xl font-semibold text-ink">My Bookings</h1>
    </div>
  );
}
```

`frontend/src/pages/AdminPanelPage.tsx`:
```tsx
export function AdminPanelPage() {
  return (
    <div>
      <h1 className="text-2xl font-semibold text-ink">Admin Panel</h1>
    </div>
  );
}
```

Create `frontend/src/App.tsx`:
```tsx
import { Navigate, Outlet, Route, Routes } from 'react-router-dom';
import { AdminRoute } from './components/AdminRoute';
import { AppLayout } from './components/AppLayout';
import { ProtectedRoute } from './components/ProtectedRoute';
import { useAuth } from './hooks/use-auth';
import { AdminPanelPage } from './pages/AdminPanelPage';
import { EventsDashboardPage } from './pages/EventsDashboardPage';
import { LoginPage } from './pages/LoginPage';
import { MyBookingsPage } from './pages/MyBookingsPage';
import { RegisterPage } from './pages/RegisterPage';

function PublicOnlyRoute() {
  const { isAuthenticated } = useAuth();
  return isAuthenticated ? <Navigate to="/events" replace /> : <Outlet />;
}

export default function App() {
  return (
    <Routes>
      <Route element={<PublicOnlyRoute />}>
        <Route path="/login" element={<LoginPage />} />
        <Route path="/register" element={<RegisterPage />} />
      </Route>

      <Route element={<ProtectedRoute />}>
        <Route element={<AppLayout />}>
          <Route path="/" element={<Navigate to="/events" replace />} />
          <Route path="/events" element={<EventsDashboardPage />} />
          <Route path="/bookings" element={<MyBookingsPage />} />
          <Route element={<AdminRoute />}>
            <Route path="/admin" element={<AdminPanelPage />} />
          </Route>
        </Route>
      </Route>

      <Route path="*" element={<Navigate to="/events" replace />} />
    </Routes>
  );
}
```

Create `frontend/src/main.tsx`:
```tsx
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { BrowserRouter } from 'react-router-dom';
import App from './App';
import { AuthProvider } from './context/AuthContext';
import './index.css';

const queryClient = new QueryClient();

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

- [ ] **Step 4: Run full frontend & backend verification, then commit Green**

Run from `frontend/`:
```powershell
npm run format; npm run typecheck; npm run lint; npm run format:check; npm test; npm run build
```
Expected: Typecheck, ESLint, Prettier check, all Vitest files (4 files, 18 tests), and Vite production build all exit `0`.

Run from `backend/`:
```powershell
node .\node_modules\typescript\bin\tsc --noEmit; node .\node_modules\vitest\vitest.mjs run
```
Expected: Backend typecheck + all 10 test files (104 tests) pass.

Commit Green from repo root:
```powershell
git add frontend
[System.IO.File]::WriteAllText('.git/COMMIT_MSG_TASK6_GREEN', "feat(frontend): implement route guards, AppLayout shell, and App routes`n`n`nCo-authored-by: Antigravity <AI@users.noreply.github.com>`n", [System.Text.UTF8Encoding]::new($false))
git commit --cleanup=verbatim -F .git/COMMIT_MSG_TASK6_GREEN
Remove-Item .git/COMMIT_MSG_TASK6_GREEN -ErrorAction SilentlyContinue
```
