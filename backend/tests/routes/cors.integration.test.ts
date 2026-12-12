import 'dotenv/config';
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
