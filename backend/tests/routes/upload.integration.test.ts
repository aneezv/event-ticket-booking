import 'dotenv/config';
import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import request from 'supertest';
import { afterAll, afterEach, beforeAll, describe, expect, it } from 'vitest';
import app from '../../src/app.js';
import { signAuthToken } from '../../src/utils/jwt.js';

const PNG_BYTES = Buffer.from([
  0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0x00, 0x00, 0x00, 0x0d,
  0x49, 0x48, 0x44, 0x52,
]);

const UPLOAD_EVENTS_DIR = path.resolve(
  path.dirname(fileURLToPath(import.meta.url)),
  '../../uploads/events',
);

describe('Uploads API integration (/api/uploads/events)', () => {
  const createdFilePaths: string[] = [];
  const originalJwtSecret = process.env.JWT_SECRET;

  const makeToken = (role: 'admin' | 'user'): string =>
    signAuthToken({
      userId: `test-${role}-id`,
      email: `${role}@example.com`,
      role,
    });

  beforeAll(() => {
    process.env.JWT_SECRET ??= 'uploads-integration-secret-at-least-32-chars';
  });

  afterEach(async () => {
    while (createdFilePaths.length > 0) {
      const filePath = createdFilePaths.pop();
      if (filePath) {
        await fs.rm(filePath, { force: true });
      }
    }
  });

  afterAll(() => {
    if (originalJwtSecret === undefined) {
      delete process.env.JWT_SECRET;
    } else {
      process.env.JWT_SECRET = originalJwtSecret;
    }
  });

  it('returns 401 without token and 403 for non-admin user', async () => {
    const unauthRes = await request(app)
      .post('/api/uploads/events')
      .set('Content-Type', 'image/png')
      .send(PNG_BYTES);

    expect(unauthRes.status).toBe(401);

    const userToken = makeToken('user');
    const forbiddenRes = await request(app)
      .post('/api/uploads/events')
      .set('Authorization', `Bearer ${userToken}`)
      .set('Content-Type', 'image/png')
      .send(PNG_BYTES);

    expect(forbiddenRes.status).toBe(403);
  });

  it('returns 400 for spoofed image content-type or empty body', async () => {
    const adminToken = makeToken('admin');

    const spoofedRes = await request(app)
      .post('/api/uploads/events')
      .set('Authorization', `Bearer ${adminToken}`)
      .set('Content-Type', 'image/png')
      .send(Buffer.from('plain text masquerading as png'));

    expect(spoofedRes.status).toBe(400);
    expect(spoofedRes.body.error).toBeDefined();

    const emptyRes = await request(app)
      .post('/api/uploads/events')
      .set('Authorization', `Bearer ${adminToken}`)
      .set('Content-Type', 'image/png')
      .send(Buffer.alloc(0));

    expect(emptyRes.status).toBe(400);
    expect(emptyRes.body.error).toBeDefined();
  });

  it('returns 413 when body exceeds 5mb', async () => {
    const adminToken = makeToken('admin');
    const oversized = Buffer.concat([
      PNG_BYTES,
      Buffer.alloc(5 * 1024 * 1024 + 1),
    ]);

    const res = await request(app)
      .post('/api/uploads/events')
      .set('Authorization', `Bearer ${adminToken}`)
      .set('Content-Type', 'image/png')
      .send(oversized);

    expect(res.status).toBe(413);
    expect(res.body).toEqual({ error: 'Image file exceeds 5 MB limit' });
  });

  it('returns 413 with generic payload message when non-upload JSON route exceeds size limit', async () => {
    const oversizedJson = {
      email: 'user@example.com',
      password: 'x'.repeat(150 * 1024),
    };

    const res = await request(app).post('/api/auth/login').send(oversizedJson);

    expect(res.status).toBe(413);
    expect(res.body).toEqual({ error: 'Request payload exceeds size limit' });
  });

  it('saves valid PNG upload as admin and serves identical bytes at GET /uploads/events/<file>', async () => {
    const adminToken = makeToken('admin');

    const uploadRes = await request(app)
      .post('/api/uploads/events')
      .set('Authorization', `Bearer ${adminToken}`)
      .set('Content-Type', 'image/png')
      .send(PNG_BYTES);

    expect(uploadRes.status).toBe(201);
    expect(uploadRes.body.imageUrl).toMatch(
      /^\/uploads\/events\/[0-9a-f-]+\.png$/,
    );

    const filename = path.basename(uploadRes.body.imageUrl as string);
    createdFilePaths.push(path.join(UPLOAD_EVENTS_DIR, filename));

    const staticRes = await request(app).get(uploadRes.body.imageUrl as string);
    expect(staticRes.status).toBe(200);
    expect(Buffer.isBuffer(staticRes.body)).toBe(true);
    expect(Buffer.compare(staticRes.body as Buffer, PNG_BYTES)).toBe(0);
  });
});
