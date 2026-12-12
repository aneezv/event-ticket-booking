import jwt from 'jsonwebtoken';
import { afterAll, afterEach, beforeEach, describe, expect, it } from 'vitest';
import { UnauthorizedError } from '../../src/errors/app-error.js';
import { signAuthToken, verifyAuthToken } from '../../src/utils/jwt.js';

const TEST_JWT_SECRET = 'jwt-util-test-secret-at-least-32-chars-long';

const restoreEnvVar = (key: string, value: string | undefined): void => {
  if (value === undefined) {
    delete process.env[key];
  } else {
    process.env[key] = value;
  }
};

describe('jwt utility', () => {
  const originalJwtSecret = process.env.JWT_SECRET;
  const originalJwtExpiresIn = process.env.JWT_EXPIRES_IN;

  beforeEach(() => {
    process.env.JWT_SECRET = TEST_JWT_SECRET;
    process.env.JWT_EXPIRES_IN = '1h';
  });

  afterEach(() => {
    restoreEnvVar('JWT_SECRET', originalJwtSecret);
    restoreEnvVar('JWT_EXPIRES_IN', originalJwtExpiresIn);
  });

  afterAll(() => {
    restoreEnvVar('JWT_SECRET', originalJwtSecret);
    restoreEnvVar('JWT_EXPIRES_IN', originalJwtExpiresIn);
  });

  describe('verifyAuthToken', () => {
    it('throws generic Error (not UnauthorizedError) when JWT_SECRET is unset', () => {
      const validToken = signAuthToken({
        userId: 'user-1',
        email: 'alice@example.com',
        role: 'user',
      });

      delete process.env.JWT_SECRET;

      let caught: unknown;
      try {
        verifyAuthToken(validToken);
      } catch (err) {
        caught = err;
      }

      expect(caught).toBeInstanceOf(Error);
      expect(caught).not.toBeInstanceOf(UnauthorizedError);
      expect((caught as Error).message).toBe(
        'JWT_SECRET environment variable is not set',
      );
    });

    it('throws generic Error (not UnauthorizedError) when JWT_SECRET is empty', () => {
      const validToken = signAuthToken({
        userId: 'user-1',
        email: 'alice@example.com',
        role: 'user',
      });

      process.env.JWT_SECRET = '';

      let caught: unknown;
      try {
        verifyAuthToken(validToken);
      } catch (err) {
        caught = err;
      }

      expect(caught).toBeInstanceOf(Error);
      expect(caught).not.toBeInstanceOf(UnauthorizedError);
      expect((caught as Error).message).toBe(
        'JWT_SECRET environment variable is not set',
      );
    });

    it('throws UnauthorizedError for non-object string JWT payload', () => {
      const stringPayloadToken = jwt.sign('just-a-string', TEST_JWT_SECRET, {
        algorithm: 'HS256',
      });

      expect(() => verifyAuthToken(stringPayloadToken)).toThrow(
        UnauthorizedError,
      );
    });

    it('throws UnauthorizedError when sub is missing', () => {
      const tokenWithoutSub = jwt.sign(
        { email: 'alice@example.com', role: 'user' },
        TEST_JWT_SECRET,
        { algorithm: 'HS256' },
      );

      expect(() => verifyAuthToken(tokenWithoutSub)).toThrow(UnauthorizedError);
    });

    it('throws UnauthorizedError when email is missing, empty, or non-string', () => {
      const missingEmail = jwt.sign(
        { sub: 'user-1', role: 'user' },
        TEST_JWT_SECRET,
        { algorithm: 'HS256' },
      );
      const emptyEmail = jwt.sign(
        { sub: 'user-1', email: '', role: 'user' },
        TEST_JWT_SECRET,
        { algorithm: 'HS256' },
      );
      const numericEmail = jwt.sign(
        { sub: 'user-1', email: 42, role: 'user' },
        TEST_JWT_SECRET,
        { algorithm: 'HS256' },
      );

      expect(() => verifyAuthToken(missingEmail)).toThrow(UnauthorizedError);
      expect(() => verifyAuthToken(emptyEmail)).toThrow(UnauthorizedError);
      expect(() => verifyAuthToken(numericEmail)).toThrow(UnauthorizedError);
    });

    it('throws UnauthorizedError for disallowed role', () => {
      const badRoleToken = jwt.sign(
        { sub: 'user-1', email: 'alice@example.com', role: 'superadmin' },
        TEST_JWT_SECRET,
        { algorithm: 'HS256' },
      );

      expect(() => verifyAuthToken(badRoleToken)).toThrow(UnauthorizedError);
    });

    it('throws UnauthorizedError for token signed with non-HS256 algorithm', () => {
      const hs384Token = jwt.sign(
        { sub: 'user-1', email: 'alice@example.com', role: 'user' },
        TEST_JWT_SECRET,
        { algorithm: 'HS384' },
      );

      expect(() => verifyAuthToken(hs384Token)).toThrow(UnauthorizedError);
    });
  });

  describe('signAuthToken', () => {
    it('falls back to 1h when JWT_EXPIRES_IN is empty string and signs verifiable HS256 token', () => {
      process.env.JWT_EXPIRES_IN = '';

      const token = signAuthToken({
        userId: 'user-123',
        email: 'alice@example.com',
        role: 'admin',
      });

      const decodedComplete = jwt.decode(token, { complete: true });
      expect(decodedComplete?.header.alg).toBe('HS256');

      const verified = verifyAuthToken(token);
      expect(verified).toEqual({
        userId: 'user-123',
        email: 'alice@example.com',
        role: 'admin',
      });

      const payload = decodedComplete?.payload as jwt.JwtPayload;
      expect(payload.iat).toEqual(expect.any(Number));
      expect(payload.exp).toEqual(expect.any(Number));
      expect(payload.exp! - payload.iat!).toBe(3600);
    });
  });
});
