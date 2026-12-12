# Auth Module Test & Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Design and implement a comprehensive, TDD-driven test suite (unit, middleware, and HTTP/PostgreSQL integration) for the Auth module (`POST /api/auth/register`, `POST /api/auth/login`, JWT `authenticate`, and RBAC `requireRole`), followed by minimal production code to turn every test green.

**Architecture:** Mirror `backend/src/` across three test layers:
1. **Service unit tests** (`backend/tests/services/auth.service.test.ts`): exercise real `bcrypt` hashing and real `jsonwebtoken` signing/verification against a typed `UserRepository` test double (no real DB needed here, fast edge-case coverage).
2. **Middleware unit/pipeline tests** (`backend/tests/middleware/auth.middleware.test.ts`): mount `authenticate` and `requireRole` on a minimal `express()` test app driven by `supertest`, verifying real HTTP `401`/`403`/`200` behavior and `req.user` attachment.
3. **HTTP + PostgreSQL integration tests** (`backend/tests/routes/auth.integration.test.ts`): drive `supertest(app)` against the real Express app and real PostgreSQL via `prisma`, verifying status codes, JSON response contracts, `passwordHash` omission, email normalization, duplicate rejection, and database state.

**Tech Stack:** TypeScript 5.9 (`NodeNext`, `strict: true`), Express 5, Prisma 7 (`@prisma/client` + `@prisma/adapter-pg`), PostgreSQL 17, Zod 4, `bcrypt`, `jsonwebtoken`, Vitest 5, Supertest 7.

**Spec / Rules:** `AGENTS.md` (Section 4 Domain & Business Rules, Section 5 TDD Workflow, Section 6 Guardrails) and `docs/superpowers/specs/2026-12-12-database-schema-design.md`.

## Global Constraints

- Follow strict TypeScript (`strict: true`, no `any`, no `@ts-ignore`, `.js` extensions on all relative ESM imports per `NodeNext`).
- Ask for user confirmation before installing new npm packages (`bcrypt`, `jsonwebtoken`, `@types/bcrypt`, `@types/jsonwebtoken`).
- Never read, print, commit, or modify `.env`. Document required keys (`JWT_SECRET`, `JWT_EXPIRES_IN`) in `backend/.env.example`.
- Never use SQLite `:memory:` or mock arrays for integration tests — run HTTP integration tests against persistent PostgreSQL.
- Follow Red-Green-Refactor strictly: write failing tests first, verify failure for the expected reason, write minimal implementation, verify green, then refactor.
- Include `Co-authored-by: Antigravity <AI@users.noreply.github.com>` after two blank lines on AI-assisted commits.

---

## Test Matrix (Break-Oriented Design)

Every test names the specific production bug it catches:

| Layer | File | Test Case | Production Break Caught |
|-------|------|-----------|-------------------------|
| Service (Unit) | `tests/services/auth.service.test.ts` | `register` hashes password with bcrypt and never returns `passwordHash` | Storing plaintext passwords or leaking `passwordHash` in response |
| Service (Unit) | `tests/services/auth.service.test.ts` | `register` normalizes email (`trim().toLowerCase()`) and forces `role: 'user'` | Case-sensitive duplicate bypass or privilege escalation |
| Service (Unit) | `tests/services/auth.service.test.ts` | `register` signs JWT with `sub`, `email`, lowercase `role: 'user'` | Missing JWT claims or uppercase `USER` role in token |
| Service (Unit) | `tests/services/auth.service.test.ts` | `register` throws `ConflictError` (`409`) on existing normalized email without calling `create` | Allowing duplicate accounts or crashing with raw DB error |
| Service (Unit) | `tests/services/auth.service.test.ts` | `login` verifies bcrypt hash, normalizes email, returns `{ user, token }` | Accepting invalid passwords or failing on uppercase login email |
| Service (Unit) | `tests/services/auth.service.test.ts` | `login` throws `UnauthorizedError` (`401`) with identical message for unknown email and wrong password | User enumeration via distinct error messages |
| Service (Unit) | `tests/services/auth.service.test.ts` | `login` preserves `'admin'` role in returned user and signed JWT | Hardcoding `'user'` role on login instead of reading stored role |
| Middleware | `tests/middleware/auth.middleware.test.ts` | `authenticate` rejects missing `Authorization` header with `401` | Unauthenticated access passing through |
| Middleware | `tests/middleware/auth.middleware.test.ts` | `authenticate` rejects non-Bearer scheme or empty Bearer token with `401` | Broken header parsing accepting `Basic` or blank tokens |
| Middleware | `tests/middleware/auth.middleware.test.ts` | `authenticate` rejects invalid signature / malformed JWT with `401` | Skipping signature verification (`jwt.decode` instead of `jwt.verify`) |
| Middleware | `tests/middleware/auth.middleware.test.ts` | `authenticate` rejects expired JWT with `401` | Ignoring `exp` claim |
| Middleware | `tests/middleware/auth.middleware.test.ts` | `authenticate` attaches `{ userId, email, role }` and calls `next()` for valid JWT | Failing to populate `req.user` for downstream handlers |
| Middleware | `tests/middleware/auth.middleware.test.ts` | `requireRole('admin')` returns `401` when `req.user` is missing | Returning `500` or `403` when auth middleware wasn't run |
| Middleware | `tests/middleware/auth.middleware.test.ts` | `requireRole('admin')` returns `403` when `req.user.role` is `'user'` | Missing RBAC check allowing regular users into admin routes |
| Middleware | `tests/middleware/auth.middleware.test.ts` | `requireRole('admin')` allows `'admin'` and `requireRole('user', 'admin')` allows both | Overly strict role check blocking allowed roles |
| HTTP Integration | `tests/routes/auth.integration.test.ts` | `POST /api/auth/register` returns `201`, `{ user, token }`, persists hashed password in PostgreSQL | Route not mounted, wrong status code, or user not persisted |
| HTTP Integration | `tests/routes/auth.integration.test.ts` | `POST /api/auth/register` ignores client `role: 'admin'` and creates `'user'` | Privilege escalation via mass-assignment |
| HTTP Integration | `tests/routes/auth.integration.test.ts` | `POST /api/auth/register` rejects invalid inputs (`400`) without creating a DB row | Missing boundary validation |
| HTTP Integration | `tests/routes/auth.integration.test.ts` | `POST /api/auth/register` rejects duplicate email including case variants (`409`) | Missing unique-constraint error mapping (`P2002` -> `409`) |
| HTTP Integration | `tests/routes/auth.integration.test.ts` | `POST /api/auth/login` returns `200` + verifiable JWT for registered user | Login flow broken end-to-end |
| HTTP Integration | `tests/routes/auth.integration.test.ts` | `POST /api/auth/login` returns `401` with identical message for wrong password & unknown email | Leaking account existence or returning `500` |
| HTTP Integration | `tests/routes/auth.integration.test.ts` | `POST /api/auth/login` returns `400` for malformed email or empty password | Missing input validation on login |

---

## File Structure

### Test Files (Create)
- `backend/tests/services/auth.service.test.ts` — Unit tests for `AuthService` (`register`, `login`, bcrypt, JWT claims, error types).
- `backend/tests/middleware/auth.middleware.test.ts` — Express pipeline tests for `authenticate` and `requireRole`.
- `backend/tests/routes/auth.integration.test.ts` — End-to-end Supertest + PostgreSQL integration tests for `/api/auth/register` and `/api/auth/login`.

### Production Files (Create / Modify during Green phase)
- `backend/.env.example` (Modify) — Document `JWT_SECRET` and `JWT_EXPIRES_IN`.
- `backend/src/errors/app-error.ts` (Create) — `AppError`, `BadRequestError` (`400`), `UnauthorizedError` (`401`), `ForbiddenError` (`403`), `ConflictError` (`409`).
- `backend/src/types/auth.types.ts` (Create) — `UserRole` (`'user' | 'admin'`), `PublicUser`, `AuthResult`, `AuthTokenPayload`, `RegisterInput`, `LoginInput`.
- `backend/src/utils/jwt.ts` (Create) — `signAuthToken`, `verifyAuthToken` reading `process.env.JWT_SECRET` (throwing if missing).
- `backend/src/repositories/user.repository.ts` (Create) — `UserRepository` interface and `PrismaUserRepository`.
- `backend/src/services/auth.service.ts` (Create) — `AuthService` (`register`, `login`).
- `backend/src/middleware/auth.middleware.ts` (Create) — `authenticate`, `requireRole` (plus Express `Request.user` module augmentation).
- `backend/src/controllers/auth.controller.ts` (Create) — Zod schemas + thin `registerHandler`, `loginHandler`.
- `backend/src/routes/auth.routes.ts` (Create) — `POST /register`, `POST /login`.
- `backend/src/app.ts` (Modify) — Mount `/api/auth` and handle `ZodError` (`400`) + `AppError` cleanly in global error middleware.

---

### Task 1: Dependencies & Environment Contract Setup

**Files:**
- Modify: `backend/package.json` (via `npm install` AFTER explicit user confirmation)
- Modify: `backend/.env.example`

- [ ] **Step 1: Confirm dependency installation with user**

Ask user confirmation before running `npm install` per `AGENTS.md` Section 6:
- Runtime dependencies: `bcrypt`, `jsonwebtoken`
- Dev dependencies: `@types/bcrypt`, `@types/jsonwebtoken`

- [ ] **Step 2: Install approved packages (only after confirmation)**

Run from `backend/`:
```powershell
npm install bcrypt jsonwebtoken
npm install -D @types/bcrypt @types/jsonwebtoken
```

- [ ] **Step 3: Document JWT env vars in `backend/.env.example`**

Update `backend/.env.example`:
```env
PORT=3000
DATABASE_URL="postgresql://dbuser:dbpassword@localhost:5432/event_booking?schema=public"
JWT_SECRET="replace-with-a-strong-random-secret"
JWT_EXPIRES_IN="1h"
```
*(Note: Ensure the local `.env` has `JWT_SECRET` configured by the user; never read or modify `.env`.)*

- [ ] **Step 4: Verify baseline tests still pass**

Run from `backend/`:
```powershell
npm test
```
Expected: `tests/db/schema.integration.test.ts` passes (5 passed).

- [ ] **Step 5: Commit**

```powershell
git add backend/package.json backend/package-lock.json backend/.env.example
git commit -m "chore(auth): add bcrypt and jwt dependencies and document env vars" -m "" -m "Co-authored-by: Antigravity <AI@users.noreply.github.com>"
```

---

### Task 2: `AuthService` Unit Tests (RED -> GREEN -> REFACTOR)

**Files:**
- Test: `backend/tests/services/auth.service.test.ts`
- Create (Green): `backend/src/errors/app-error.ts`, `backend/src/types/auth.types.ts`, `backend/src/utils/jwt.ts`, `backend/src/repositories/user.repository.ts`, `backend/src/services/auth.service.ts`

**Interfaces:**
- `UserRepository`:
  - `findByEmail(email: string): Promise<User | null>`
  - `create(data: { name: string; email: string; passwordHash: string; role: Role }): Promise<User>`
- `AuthService`:
  - `constructor(userRepository: UserRepository)`
  - `register(input: { name: string; email: string; password: string }): Promise<AuthResult>`
  - `login(input: { email: string; password: string }): Promise<AuthResult>`
- `AuthResult`: `{ user: { id: string; name: string; email: string; role: 'user' | 'admin' }; token: string }`

- [ ] **Step 1: Write failing unit tests in `backend/tests/services/auth.service.test.ts`**

```typescript
import { Role, User } from '@prisma/client';
import bcrypt from 'bcrypt';
import jwt from 'jsonwebtoken';
import { beforeAll, describe, expect, it, vi } from 'vitest';
import { ConflictError, UnauthorizedError } from '../../src/errors/app-error.js';
import { UserRepository } from '../../src/repositories/user.repository.js';
import { AuthService } from '../../src/services/auth.service.js';

const TEST_JWT_SECRET = 'unit-test-jwt-secret-key-at-least-32-chars';

const buildUserRecord = (overrides: Partial<User> = {}): User => ({
  id: '11111111-1111-4111-8111-111111111111',
  name: 'Alice Example',
  email: 'alice@example.com',
  passwordHash: '$2b$10$placeholderhashplaceholderhashplaceholderhashpl',
  role: Role.USER,
  createdAt: new Date('2026-12-12T00:00:00.000Z'),
  updatedAt: new Date('2026-12-12T00:00:00.000Z'),
  ...overrides,
});

describe('AuthService', () => {
  beforeAll(() => {
    process.env.JWT_SECRET = TEST_JWT_SECRET;
    process.env.JWT_EXPIRES_IN = '1h';
  });

  describe('register', () => {
    it('hashes password with bcrypt, normalizes email, forces USER role, and omits passwordHash', async () => {
      let capturedCreateInput:
        | { name: string; email: string; passwordHash: string; role: Role }
        | undefined;

      const repo: UserRepository = {
        findByEmail: vi.fn().mockResolvedValue(null),
        create: vi.fn(async (data) => {
          capturedCreateInput = data;
          return buildUserRecord({
            name: data.name,
            email: data.email,
            passwordHash: data.passwordHash,
            role: data.role,
          });
        }),
      };

      const service = new AuthService(repo);
      const result = await service.register({
        name: '  Alice Example  ',
        email: '  Alice@Example.COM ',
        password: 'StrongPassword123',
      });

      expect(repo.findByEmail).toHaveBeenCalledWith('alice@example.com');
      expect(capturedCreateInput).toBeDefined();
      expect(capturedCreateInput?.name).toBe('Alice Example');
      expect(capturedCreateInput?.email).toBe('alice@example.com');
      expect(capturedCreateInput?.role).toBe(Role.USER);
      expect(capturedCreateInput?.passwordHash).not.toBe('StrongPassword123');
      await expect(
        bcrypt.compare('StrongPassword123', capturedCreateInput!.passwordHash),
      ).resolves.toBe(true);

      expect(result.user).toEqual({
        id: '11111111-1111-4111-8111-111111111111',
        name: 'Alice Example',
        email: 'alice@example.com',
        role: 'user',
      });
      expect('passwordHash' in result.user).toBe(false);

      const decoded = jwt.verify(result.token, TEST_JWT_SECRET) as jwt.JwtPayload;
      expect(decoded.sub).toBe('11111111-1111-4111-8111-111111111111');
      expect(decoded.email).toBe('alice@example.com');
      expect(decoded.role).toBe('user');
    });

    it('throws ConflictError when normalized email already exists without creating user', async () => {
      const repo: UserRepository = {
        findByEmail: vi.fn().mockResolvedValue(buildUserRecord()),
        create: vi.fn(),
      };

      const service = new AuthService(repo);

      await expect(
        service.register({
          name: 'Alice',
          email: 'ALICE@example.com',
          password: 'StrongPassword123',
        }),
      ).rejects.toBeInstanceOf(ConflictError);

      expect(repo.create).not.toHaveBeenCalled();
    });
  });

  describe('login', () => {
    it('verifies password hash, normalizes email, and returns user + signed JWT', async () => {
      const passwordHash = await bcrypt.hash('CorrectHorseBattery', 10);
      const repo: UserRepository = {
        findByEmail: vi.fn().mockResolvedValue(
          buildUserRecord({
            id: '22222222-2222-4222-8222-222222222222',
            email: 'admin@example.com',
            role: Role.ADMIN,
            passwordHash,
          }),
        ),
        create: vi.fn(),
      };

      const service = new AuthService(repo);
      const result = await service.login({
        email: '  ADMIN@Example.com ',
        password: 'CorrectHorseBattery',
      });

      expect(repo.findByEmail).toHaveBeenCalledWith('admin@example.com');
      expect(result.user).toEqual({
        id: '22222222-2222-4222-8222-222222222222',
        name: 'Alice Example',
        email: 'admin@example.com',
        role: 'admin',
      });
      expect('passwordHash' in result.user).toBe(false);

      const decoded = jwt.verify(result.token, TEST_JWT_SECRET) as jwt.JwtPayload;
      expect(decoded.sub).toBe('22222222-2222-4222-8222-222222222222');
      expect(decoded.role).toBe('admin');
    });

    it('throws UnauthorizedError with identical message for unknown email and wrong password', async () => {
      const passwordHash = await bcrypt.hash('CorrectPassword123', 10);

      const missingUserRepo: UserRepository = {
        findByEmail: vi.fn().mockResolvedValue(null),
        create: vi.fn(),
      };
      const wrongPassRepo: UserRepository = {
        findByEmail: vi.fn().mockResolvedValue(buildUserRecord({ passwordHash })),
        create: vi.fn(),
      };

      const missingErr = await new AuthService(missingUserRepo)
        .login({ email: 'nobody@example.com', password: 'AnyPassword123' })
        .catch((err: unknown) => err);

      const wrongPassErr = await new AuthService(wrongPassRepo)
        .login({ email: 'alice@example.com', password: 'WrongPassword123' })
        .catch((err: unknown) => err);

      expect(missingErr).toBeInstanceOf(UnauthorizedError);
      expect(wrongPassErr).toBeInstanceOf(UnauthorizedError);
      expect((missingErr as Error).message).toBe((wrongPassErr as Error).message);
    });
  });
});
```

- [ ] **Step 2: Run test to verify RED**

Run from `backend/`:
```powershell
npx vitest run tests/services/auth.service.test.ts
```
Expected: FAIL because `src/errors/app-error.js`, `src/repositories/user.repository.js`, and `src/services/auth.service.js` do not exist yet.

- [ ] **Step 3: Write minimal production implementation (GREEN)**

Create `backend/src/errors/app-error.ts`:
```typescript
export class AppError extends Error {
  public readonly statusCode: number;

  constructor(statusCode: number, message: string) {
    super(message);
    this.statusCode = statusCode;
    this.name = new.target.name;
  }
}

export class BadRequestError extends AppError {
  constructor(message = 'Bad request') {
    super(400, message);
  }
}

export class UnauthorizedError extends AppError {
  constructor(message = 'Unauthorized') {
    super(401, message);
  }
}

export class ForbiddenError extends AppError {
  constructor(message = 'Forbidden') {
    super(403, message);
  }
}

export class ConflictError extends AppError {
  constructor(message = 'Resource already exists') {
    super(409, message);
  }
}
```

Create `backend/src/types/auth.types.ts`:
```typescript
export type UserRole = 'user' | 'admin';

export interface PublicUser {
  id: string;
  name: string;
  email: string;
  role: UserRole;
}

export interface AuthResult {
  user: PublicUser;
  token: string;
}

export interface AuthTokenPayload {
  userId: string;
  email: string;
  role: UserRole;
}

export interface RegisterInput {
  name: string;
  email: string;
  password: string;
}

export interface LoginInput {
  email: string;
  password: string;
}
```

Create `backend/src/utils/jwt.ts` (note: read `process.env.JWT_SECRET` inside `getJwtSecret()` at call time rather than module load time so tests and `dotenv` can configure env vars cleanly):
```typescript
import jwt, { SignOptions } from 'jsonwebtoken';
import { UnauthorizedError } from '../errors/app-error.js';
import { AuthTokenPayload, UserRole } from '../types/auth.types.js';

const getJwtSecret = (): string => {
  const secret = process.env.JWT_SECRET;
  if (!secret) {
    throw new Error('JWT_SECRET environment variable is not set');
  }
  return secret;
};

export const signAuthToken = (payload: AuthTokenPayload): string => {
  const expiresIn = (process.env.JWT_EXPIRES_IN ?? '1h') as SignOptions['expiresIn'];
  return jwt.sign(
    { email: payload.email, role: payload.role },
    getJwtSecret(),
    { subject: payload.userId, expiresIn },
  );
};

export const verifyAuthToken = (token: string): AuthTokenPayload => {
  try {
    const decoded = jwt.verify(token, getJwtSecret());
    if (typeof decoded === 'string' || !decoded.sub) {
      throw new UnauthorizedError('Invalid or expired token');
    }
    const role = decoded.role as UserRole | undefined;
    const email = decoded.email as string | undefined;
    if (!email || (role !== 'user' && role !== 'admin')) {
      throw new UnauthorizedError('Invalid or expired token');
    }
    return { userId: decoded.sub, email, role };
  } catch (err) {
    if (err instanceof UnauthorizedError) {
      throw err;
    }
    throw new UnauthorizedError('Invalid or expired token');
  }
};
```

Create `backend/src/repositories/user.repository.ts`:
```typescript
import { Prisma, Role, User } from '@prisma/client';
import { prisma } from '../config/db.js';
import { ConflictError } from '../errors/app-error.js';

export interface CreateUserData {
  name: string;
  email: string;
  passwordHash: string;
  role: Role;
}

export interface UserRepository {
  findByEmail(email: string): Promise<User | null>;
  create(data: CreateUserData): Promise<User>;
}

export class PrismaUserRepository implements UserRepository {
  async findByEmail(email: string): Promise<User | null> {
    return prisma.user.findUnique({ where: { email } });
  }

  async create(data: CreateUserData): Promise<User> {
    try {
      return await prisma.user.create({ data });
    } catch (err) {
      if (err instanceof Prisma.PrismaClientKnownRequestError && err.code === 'P2002') {
        throw new ConflictError('An account with this email already exists');
      }
      throw err;
    }
  }
}
```

Create `backend/src/services/auth.service.ts`:
```typescript
import { Role, User } from '@prisma/client';
import bcrypt from 'bcrypt';
import { ConflictError, UnauthorizedError } from '../errors/app-error.js';
import { UserRepository } from '../repositories/user.repository.js';
import {
  AuthResult,
  LoginInput,
  PublicUser,
  RegisterInput,
  UserRole,
} from '../types/auth.types.js';
import { signAuthToken } from '../utils/jwt.js';

const BCRYPT_SALT_ROUNDS = 10;
const INVALID_CREDENTIALS_MESSAGE = 'Invalid email or password';

const toApiRole = (role: Role): UserRole =>
  role === Role.ADMIN ? 'admin' : 'user';

const toPublicUser = (user: User): PublicUser => ({
  id: user.id,
  name: user.name,
  email: user.email,
  role: toApiRole(user.role),
});

const normalizeEmail = (email: string): string => email.trim().toLowerCase();

export class AuthService {
  constructor(private readonly userRepository: UserRepository) {}

  async register(input: RegisterInput): Promise<AuthResult> {
    const normalizedEmail = normalizeEmail(input.email);
    const existingUser = await this.userRepository.findByEmail(normalizedEmail);
    if (existingUser) {
      throw new ConflictError('An account with this email already exists');
    }

    const passwordHash = await bcrypt.hash(input.password, BCRYPT_SALT_ROUNDS);
    const createdUser = await this.userRepository.create({
      name: input.name.trim(),
      email: normalizedEmail,
      passwordHash,
      role: Role.USER,
    });

    const user = toPublicUser(createdUser);
    const token = signAuthToken({
      userId: user.id,
      email: user.email,
      role: user.role,
    });

    return { user, token };
  }

  async login(input: LoginInput): Promise<AuthResult> {
    const normalizedEmail = normalizeEmail(input.email);
    const foundUser = await this.userRepository.findByEmail(normalizedEmail);
    if (!foundUser) {
      throw new UnauthorizedError(INVALID_CREDENTIALS_MESSAGE);
    }

    const passwordMatches = await bcrypt.compare(
      input.password,
      foundUser.passwordHash,
    );
    if (!passwordMatches) {
      throw new UnauthorizedError(INVALID_CREDENTIALS_MESSAGE);
    }

    const user = toPublicUser(foundUser);
    const token = signAuthToken({
      userId: user.id,
      email: user.email,
      role: user.role,
    });

    return { user, token };
  }
}
```

- [ ] **Step 4: Run test to verify GREEN**

Run from `backend/`:
```powershell
npx vitest run tests/services/auth.service.test.ts
```
Expected: PASS (4 passed).

- [ ] **Step 5: Commit**

```powershell
git add backend/tests/services/auth.service.test.ts backend/src/errors/app-error.ts backend/src/types/auth.types.ts backend/src/utils/jwt.ts backend/src/repositories/user.repository.ts backend/src/services/auth.service.ts
git commit -m "feat(auth): add AuthService unit tests and service implementation" -m "" -m "Co-authored-by: Antigravity <AI@users.noreply.github.com>"
```

---

### Task 3: Auth & RBAC Middleware Tests (RED -> GREEN -> REFACTOR)

**Files:**
- Test: `backend/tests/middleware/auth.middleware.test.ts`
- Create (Green): `backend/src/middleware/auth.middleware.ts`

**Interfaces:**
- `authenticate(req: Request, _res: Response, next: NextFunction): void`
  - Reads `Authorization: Bearer <token>`, verifies with `verifyAuthToken`, sets `req.user = { userId, email, role }`.
  - Passes `UnauthorizedError` (`401`) to `next(err)` on missing/malformed/expired/invalid token.
- `requireRole(...allowedRoles: UserRole[]): RequestHandler`
  - Passes `UnauthorizedError` (`401`) if `req.user` is missing.
  - Passes `ForbiddenError` (`403`) if `!allowedRoles.includes(req.user.role)`.
  - Calls `next()` otherwise.

- [ ] **Step 1: Write failing middleware tests in `backend/tests/middleware/auth.middleware.test.ts`**

```typescript
import express, { NextFunction, Request, Response } from 'express';
import jwt from 'jsonwebtoken';
import request from 'supertest';
import { beforeAll, describe, expect, it } from 'vitest';
import { AppError } from '../../src/errors/app-error.js';
import { authenticate, requireRole } from '../../src/middleware/auth.middleware.js';

const TEST_JWT_SECRET = 'middleware-test-jwt-secret-at-least-32-chars';

const buildTestApp = () => {
  const testApp = express();

  testApp.get('/protected', authenticate, (req: Request, res: Response) => {
    res.status(200).json({ user: req.user });
  });

  testApp.get(
    '/admin-only',
    authenticate,
    requireRole('admin'),
    (req: Request, res: Response) => {
      res.status(200).json({ ok: true, role: req.user?.role });
    },
  );

  testApp.get(
    '/user-or-admin',
    authenticate,
    requireRole('user', 'admin'),
    (req: Request, res: Response) => {
      res.status(200).json({ ok: true, role: req.user?.role });
    },
  );

  testApp.get('/role-without-auth', requireRole('admin'), (_req: Request, res: Response) => {
    res.status(200).json({ ok: true });
  });

  testApp.use((err: Error, _req: Request, res: Response, _next: NextFunction) => {
    const statusCode = err instanceof AppError ? err.statusCode : 500;
    const message = statusCode === 500 ? 'Internal server error' : err.message;
    res.status(statusCode).json({ error: message });
  });

  return testApp;
};

describe('Auth and RBAC middleware', () => {
  beforeAll(() => {
    process.env.JWT_SECRET = TEST_JWT_SECRET;
  });

  describe('authenticate', () => {
    it('returns 401 when Authorization header is missing', async () => {
      const res = await request(buildTestApp()).get('/protected');
      expect(res.status).toBe(401);
      expect(res.body).toEqual({ error: expect.any(String) });
    });

    it('returns 401 for non-Bearer scheme or empty Bearer token', async () => {
      const testApp = buildTestApp();

      const basicRes = await request(testApp)
        .get('/protected')
        .set('Authorization', 'Basic dXNlcjpwYXNz');
      expect(basicRes.status).toBe(401);

      const emptyBearerRes = await request(testApp)
        .get('/protected')
        .set('Authorization', 'Bearer ');
      expect(emptyBearerRes.status).toBe(401);
    });

    it('returns 401 for malformed or invalid-signature JWT', async () => {
      const testApp = buildTestApp();

      const malformedRes = await request(testApp)
        .get('/protected')
        .set('Authorization', 'Bearer not.a.jwt');
      expect(malformedRes.status).toBe(401);

      const wrongSigToken = jwt.sign(
        { sub: 'u1', email: 'a@b.com', role: 'user' },
        'wrong-secret-key',
      );
      const wrongSigRes = await request(testApp)
        .get('/protected')
        .set('Authorization', `Bearer ${wrongSigToken}`);
      expect(wrongSigRes.status).toBe(401);
    });

    it('returns 401 for expired JWT', async () => {
      const expiredToken = jwt.sign(
        { sub: 'u1', email: 'a@b.com', role: 'user' },
        TEST_JWT_SECRET,
        { expiresIn: -10 },
      );

      const res = await request(buildTestApp())
        .get('/protected')
        .set('Authorization', `Bearer ${expiredToken}`);

      expect(res.status).toBe(401);
    });

    it('attaches req.user and allows request for valid JWT', async () => {
      const validToken = jwt.sign(
        { sub: 'user-123', email: 'alice@example.com', role: 'user' },
        TEST_JWT_SECRET,
        { expiresIn: '1h' },
      );

      const res = await request(buildTestApp())
        .get('/protected')
        .set('Authorization', `Bearer ${validToken}`);

      expect(res.status).toBe(200);
      expect(res.body.user).toEqual({
        userId: 'user-123',
        email: 'alice@example.com',
        role: 'user',
      });
    });
  });

  describe('requireRole', () => {
    it('returns 401 when req.user is absent', async () => {
      const res = await request(buildTestApp()).get('/role-without-auth');
      expect(res.status).toBe(401);
    });

    it('returns 403 when authenticated user lacks required role', async () => {
      const userToken = jwt.sign(
        { sub: 'user-123', email: 'alice@example.com', role: 'user' },
        TEST_JWT_SECRET,
        { expiresIn: '1h' },
      );

      const res = await request(buildTestApp())
        .get('/admin-only')
        .set('Authorization', `Bearer ${userToken}`);

      expect(res.status).toBe(403);
      expect(res.body).toEqual({ error: expect.any(String) });
    });

    it('allows request when user holds an allowed role', async () => {
      const testApp = buildTestApp();
      const adminToken = jwt.sign(
        { sub: 'admin-1', email: 'admin@example.com', role: 'admin' },
        TEST_JWT_SECRET,
        { expiresIn: '1h' },
      );
      const userToken = jwt.sign(
        { sub: 'user-1', email: 'user@example.com', role: 'user' },
        TEST_JWT_SECRET,
        { expiresIn: '1h' },
      );

      const adminRes = await request(testApp)
        .get('/admin-only')
        .set('Authorization', `Bearer ${adminToken}`);
      expect(adminRes.status).toBe(200);
      expect(adminRes.body).toEqual({ ok: true, role: 'admin' });

      const multiRes = await request(testApp)
        .get('/user-or-admin')
        .set('Authorization', `Bearer ${userToken}`);
      expect(multiRes.status).toBe(200);
      expect(multiRes.body).toEqual({ ok: true, role: 'user' });
    });
  });
});
```

- [ ] **Step 2: Run test to verify RED**

Run from `backend/`:
```powershell
npx vitest run tests/middleware/auth.middleware.test.ts
```
Expected: FAIL because `src/middleware/auth.middleware.js` does not exist yet.

- [ ] **Step 3: Implement `backend/src/middleware/auth.middleware.ts` (GREEN)**

```typescript
import { NextFunction, Request, RequestHandler, Response } from 'express';
import { ForbiddenError, UnauthorizedError } from '../errors/app-error.js';
import { AuthTokenPayload, UserRole } from '../types/auth.types.js';
import { verifyAuthToken } from '../utils/jwt.js';

declare global {
  namespace Express {
    interface Request {
      user?: AuthTokenPayload;
    }
  }
}

export const authenticate = (
  req: Request,
  _res: Response,
  next: NextFunction,
): void => {
  const authHeader = req.headers.authorization;
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    next(new UnauthorizedError('Authentication required'));
    return;
  }

  const token = authHeader.slice('Bearer '.length).trim();
  if (!token) {
    next(new UnauthorizedError('Authentication required'));
    return;
  }

  try {
    req.user = verifyAuthToken(token);
    next();
  } catch (err) {
    next(err);
  }
};

export const requireRole = (...allowedRoles: UserRole[]): RequestHandler => {
  return (req: Request, _res: Response, next: NextFunction): void => {
    if (!req.user) {
      next(new UnauthorizedError('Authentication required'));
      return;
    }
    if (!allowedRoles.includes(req.user.role)) {
      next(new ForbiddenError('Insufficient permissions'));
      return;
    }
    next();
  };
};
```

- [ ] **Step 4: Run test to verify GREEN**

Run from `backend/`:
```powershell
npx vitest run tests/middleware/auth.middleware.test.ts
```
Expected: PASS (8 passed).

- [ ] **Step 5: Commit**

```powershell
git add backend/tests/middleware/auth.middleware.test.ts backend/src/middleware/auth.middleware.ts
git commit -m "feat(auth): add authenticate and requireRole middleware tests and implementation" -m "" -m "Co-authored-by: Antigravity <AI@users.noreply.github.com>"
```

---

### Task 4: Auth HTTP + PostgreSQL Integration Tests (RED -> GREEN -> REFACTOR)

**Files:**
- Test: `backend/tests/routes/auth.integration.test.ts`
- Create (Green): `backend/src/controllers/auth.controller.ts`, `backend/src/routes/auth.routes.ts`
- Modify (Green): `backend/src/app.ts`

**Interfaces:**
- `POST /api/auth/register`:
  - Body validated by Zod: `{ name: string (trimmed, min 1), email: string (valid email), password: string (min 8, max 72) }`
  - Response `201`: `{ user: { id, name, email, role: 'user' }, token }`
  - Errors: `400` validation failure, `409` duplicate email
- `POST /api/auth/login`:
  - Body validated by Zod: `{ email: string (valid email), password: string (min 1) }`
  - Response `200`: `{ user: { id, name, email, role }, token }`
  - Errors: `400` validation failure, `401` invalid credentials

- [ ] **Step 1: Write failing integration tests in `backend/tests/routes/auth.integration.test.ts`**

```typescript
import 'dotenv/config';
import { Role } from '@prisma/client';
import bcrypt from 'bcrypt';
import jwt from 'jsonwebtoken';
import request from 'supertest';
import { afterAll, afterEach, beforeAll, describe, expect, it } from 'vitest';
import app from '../../src/app.js';
import { disconnectDb, prisma } from '../../src/config/db.js';

describe('Auth API integration (/api/auth)', () => {
  const createdUserEmails: string[] = [];

  const uniqueEmail = (prefix = 'auth-test'): string =>
    `${prefix}-${Date.now()}-${Math.random().toString(36).slice(2, 8)}@example.com`;

  beforeAll(() => {
    process.env.JWT_SECRET ??= 'integration-test-jwt-secret-at-least-32-chars';
    process.env.JWT_EXPIRES_IN ??= '1h';
  });

  afterEach(async () => {
    if (createdUserEmails.length > 0) {
      await prisma.user.deleteMany({
        where: { email: { in: createdUserEmails } },
      });
      createdUserEmails.length = 0;
    }
  });

  afterAll(async () => {
    await disconnectDb();
  });

  describe('POST /api/auth/register', () => {
    it('registers a user, hashes password in PostgreSQL, and returns 201 with JWT', async () => {
      const rawEmail = `  ${uniqueEmail('reg').toUpperCase()} `;
      const normalizedEmail = rawEmail.trim().toLowerCase();
      createdUserEmails.push(normalizedEmail);

      const res = await request(app).post('/api/auth/register').send({
        name: '  Jane Doe  ',
        email: rawEmail,
        password: 'SecurePassword123',
      });

      expect(res.status).toBe(201);
      expect(res.body.user).toEqual({
        id: expect.any(String),
        name: 'Jane Doe',
        email: normalizedEmail,
        role: 'user',
      });
      expect(res.body.user.passwordHash).toBeUndefined();
      expect(typeof res.body.token).toBe('string');

      const decoded = jwt.verify(
        res.body.token,
        process.env.JWT_SECRET!,
      ) as jwt.JwtPayload;
      expect(decoded.sub).toBe(res.body.user.id);
      expect(decoded.role).toBe('user');

      const storedUser = await prisma.user.findUniqueOrThrow({
        where: { email: normalizedEmail },
      });
      expect(storedUser.passwordHash).not.toBe('SecurePassword123');
      await expect(
        bcrypt.compare('SecurePassword123', storedUser.passwordHash),
      ).resolves.toBe(true);
    });

    it('never allows self-elevation when role="admin" is supplied in body', async () => {
      const email = uniqueEmail('elevate');
      createdUserEmails.push(email);

      const res = await request(app).post('/api/auth/register').send({
        name: 'Attacker',
        email,
        password: 'SecurePassword123',
        role: 'admin',
      });

      expect(res.status).toBe(201);
      expect(res.body.user.role).toBe('user');

      const storedUser = await prisma.user.findUniqueOrThrow({ where: { email } });
      expect(storedUser.role).toBe(Role.USER);
    });

    it.each([
      { label: 'missing name', payload: { email: 'valid@example.com', password: 'Password123' } },
      { label: 'blank name', payload: { name: '   ', email: 'valid@example.com', password: 'Password123' } },
      { label: 'invalid email', payload: { name: 'Jane', email: 'not-an-email', password: 'Password123' } },
      { label: 'short password', payload: { name: 'Jane', email: 'valid@example.com', password: 'short' } },
    ])('returns 400 for $label without inserting a user', async ({ payload }) => {
      const res = await request(app).post('/api/auth/register').send(payload);

      expect(res.status).toBe(400);
      expect(res.body).toEqual({ error: expect.any(String) });
    });

    it('returns 409 when registering a duplicate email (including case variant)', async () => {
      const email = uniqueEmail('dup');
      createdUserEmails.push(email);

      const first = await request(app).post('/api/auth/register').send({
        name: 'First User',
        email,
        password: 'SecurePassword123',
      });
      expect(first.status).toBe(201);

      const second = await request(app).post('/api/auth/register').send({
        name: 'Second User',
        email: email.toUpperCase(),
        password: 'AnotherPassword123',
      });
      expect(second.status).toBe(409);
      expect(second.body).toEqual({ error: expect.any(String) });
    });
  });

  describe('POST /api/auth/login', () => {
    it('authenticates valid credentials (case-insensitive email) and returns 200 with JWT', async () => {
      const email = uniqueEmail('login');
      createdUserEmails.push(email);

      await request(app).post('/api/auth/register').send({
        name: 'Login User',
        email,
        password: 'SecurePassword123',
      });

      const res = await request(app).post('/api/auth/login').send({
        email: `  ${email.toUpperCase()} `,
        password: 'SecurePassword123',
      });

      expect(res.status).toBe(200);
      expect(res.body.user).toEqual({
        id: expect.any(String),
        name: 'Login User',
        email,
        role: 'user',
      });
      expect(res.body.user.passwordHash).toBeUndefined();

      const decoded = jwt.verify(
        res.body.token,
        process.env.JWT_SECRET!,
      ) as jwt.JwtPayload;
      expect(decoded.sub).toBe(res.body.user.id);
      expect(decoded.role).toBe('user');
    });

    it('returns 401 with identical error for unknown email and wrong password', async () => {
      const email = uniqueEmail('invalid-login');
      createdUserEmails.push(email);

      await request(app).post('/api/auth/register').send({
        name: 'Existing User',
        email,
        password: 'SecurePassword123',
      });

      const wrongPassRes = await request(app).post('/api/auth/login').send({
        email,
        password: 'WrongPassword123',
      });
      const unknownEmailRes = await request(app).post('/api/auth/login').send({
        email: uniqueEmail('missing'),
        password: 'WrongPassword123',
      });

      expect(wrongPassRes.status).toBe(401);
      expect(unknownEmailRes.status).toBe(401);
      expect(wrongPassRes.body).toEqual(unknownEmailRes.body);
    });

    it('returns 400 for malformed email or empty password', async () => {
      const badEmail = await request(app).post('/api/auth/login').send({
        email: 'bad-email',
        password: 'SecurePassword123',
      });
      expect(badEmail.status).toBe(400);

      const emptyPass = await request(app).post('/api/auth/login').send({
        email: 'user@example.com',
        password: '',
      });
      expect(emptyPass.status).toBe(400);
    });
  });
});
```

- [ ] **Step 2: Run test to verify RED**

Run from `backend/`:
```powershell
npx vitest run tests/routes/auth.integration.test.ts
```
Expected: FAIL with `404` on `/api/auth/register` and `/api/auth/login` (routes not mounted in `app.ts`).

- [ ] **Step 3: Implement controller, routes, and mount in `app.ts` (GREEN)**

Create `backend/src/controllers/auth.controller.ts`:
```typescript
import { Request, Response } from 'express';
import { z } from 'zod';
import { BadRequestError } from '../errors/app-error.js';
import { PrismaUserRepository } from '../repositories/user.repository.js';
import { AuthService } from '../services/auth.service.js';

const registerSchema = z.object({
  name: z.string().trim().min(1, 'Name is required'),
  email: z.string().trim().email('Valid email is required'),
  password: z
    .string()
    .min(8, 'Password must be at least 8 characters')
    .max(72, 'Password must be at most 72 characters'),
});

const loginSchema = z.object({
  email: z.string().trim().email('Valid email is required'),
  password: z.string().min(1, 'Password is required'),
});

const authService = new AuthService(new PrismaUserRepository());

export const registerHandler = async (
  req: Request,
  res: Response,
): Promise<void> => {
  const parsed = registerSchema.safeParse(req.body);
  if (!parsed.success) {
    throw new BadRequestError(
      parsed.error.issues[0]?.message ?? 'Invalid registration payload',
    );
  }
  const result = await authService.register(parsed.data);
  res.status(201).json(result);
};

export const loginHandler = async (
  req: Request,
  res: Response,
): Promise<void> => {
  const parsed = loginSchema.safeParse(req.body);
  if (!parsed.success) {
    throw new BadRequestError(
      parsed.error.issues[0]?.message ?? 'Invalid login payload',
    );
  }
  const result = await authService.login(parsed.data);
  res.status(200).json(result);
};
```

Create `backend/src/routes/auth.routes.ts`:
```typescript
import { Router } from 'express';
import { loginHandler, registerHandler } from '../controllers/auth.controller.js';

const authRouter = Router();

authRouter.post('/register', registerHandler);
authRouter.post('/login', loginHandler);

export default authRouter;
```

Update `backend/src/app.ts` to mount `app.use('/api/auth', authRouter)` before the 404 handler (its existing global error handler already reads `err.statusCode`, which `AppError` provides).

- [ ] **Step 4: Run full test suite & typecheck (GREEN)**

Run from `backend/`:
```powershell
node .\node_modules\typescript\bin\tsc --noEmit
npm test
```
Expected: `tsc --noEmit` exits `0`; all unit, middleware, route integration, and DB schema tests pass.

- [ ] **Step 5: Inspect diff and commit**

```powershell
git status
git add backend/tests/routes/auth.integration.test.ts backend/src/controllers/auth.controller.ts backend/src/routes/auth.routes.ts backend/src/app.ts
git commit -m "feat(auth): add auth integration tests, controller, and routes" -m "" -m "Co-authored-by: Antigravity <AI@users.noreply.github.com>"
```
