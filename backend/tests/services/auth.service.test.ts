import { Role, User } from '@prisma/client';
import bcrypt from 'bcrypt';
import jwt from 'jsonwebtoken';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { ConflictError, UnauthorizedError } from '../../src/errors/app-error.js';
import type { UserRepository } from '../../src/repositories/user.repository.js';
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
  const originalJwtSecret = process.env.JWT_SECRET;
  const originalJwtExpiresIn = process.env.JWT_EXPIRES_IN;

  beforeAll(() => {
    process.env.JWT_SECRET = TEST_JWT_SECRET;
    process.env.JWT_EXPIRES_IN = '1h';
  });

  afterAll(() => {
    if (originalJwtSecret === undefined) {
      delete process.env.JWT_SECRET;
    } else {
      process.env.JWT_SECRET = originalJwtSecret;
    }

    if (originalJwtExpiresIn === undefined) {
      delete process.env.JWT_EXPIRES_IN;
    } else {
      process.env.JWT_EXPIRES_IN = originalJwtExpiresIn;
    }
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
