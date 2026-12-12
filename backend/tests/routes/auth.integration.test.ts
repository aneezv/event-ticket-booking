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
      {
        label: 'missing name',
        buildPayload: (email: string) => ({ email, password: 'Password123' }),
      },
      {
        label: 'blank name',
        buildPayload: (email: string) => ({
          name: '   ',
          email,
          password: 'Password123',
        }),
      },
      {
        label: 'invalid email',
        buildPayload: (email: string) => ({
          name: 'Jane',
          email: `not-an-email-${email.split('@')[0]}`,
          password: 'Password123',
        }),
      },
      {
        label: 'short password',
        buildPayload: (email: string) => ({
          name: 'Jane',
          email,
          password: 'short',
        }),
      },
      {
        label: 'password exceeding 72 characters',
        buildPayload: (email: string) => ({
          name: 'Jane',
          email,
          password: 'a'.repeat(73),
        }),
      },
    ])(
      'returns 400 for $label without inserting a user',
      async ({ buildPayload }) => {
        const email = uniqueEmail('invalid-reg');
        const payload = buildPayload(email);
        const res = await request(app).post('/api/auth/register').send(payload);

        expect(res.status).toBe(400);
        expect(res.body).toEqual({ error: expect.any(String) });

        const existingUser = await prisma.user.findUnique({
          where: { email: String(payload.email).trim().toLowerCase() },
        });
        expect(existingUser).toBeNull();
      },
    );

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

      const registerRes = await request(app).post('/api/auth/register').send({
        name: 'Login User',
        email,
        password: 'SecurePassword123',
      });
      expect(registerRes.status).toBe(201);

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

      const registerRes = await request(app).post('/api/auth/register').send({
        name: 'Existing User',
        email,
        password: 'SecurePassword123',
      });
      expect(registerRes.status).toBe(201);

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
