import express, { NextFunction, Request, Response } from 'express';
import jwt from 'jsonwebtoken';
import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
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
  const originalJwtSecret = process.env.JWT_SECRET;
  const originalJwtExpiresIn = process.env.JWT_EXPIRES_IN;

  beforeAll(() => {
    process.env.JWT_SECRET = TEST_JWT_SECRET;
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
