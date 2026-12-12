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

  it('handles network errors without an HTTP response using status 0 and fallback message', async () => {
    server.use(http.get(`${API_BASE_URL}/events`, () => HttpResponse.error()));

    await expect(apiClient.get('/events')).rejects.toMatchObject({
      name: 'ApiClientError',
      status: 0,
      message: 'An unexpected error occurred',
    });
  });

  it('normalizes pathnames when matching public auth routes on 401', async () => {
    const onUnauthorized = vi.fn();
    setUnauthorizedHandler(onUnauthorized);

    server.use(
      http.post(`${API_BASE_URL}/auth/login`, () =>
        HttpResponse.json({ error: 'Invalid credentials' }, { status: 401 }),
      ),
      http.get(`${API_BASE_URL}/events`, () =>
        HttpResponse.json({ error: 'Unauthorized' }, { status: 401 }),
      ),
      http.get(`${API_BASE_URL}/auth/login-history`, () =>
        HttpResponse.json({ error: 'Unauthorized' }, { status: 401 }),
      ),
    );

    await expect(
      apiClient.post('auth/login', { email: 'a@b.com', password: 'pw' }),
    ).rejects.toBeInstanceOf(ApiClientError);
    expect(onUnauthorized).not.toHaveBeenCalled();

    await expect(
      apiClient.get('/events?next=/auth/login'),
    ).rejects.toBeInstanceOf(ApiClientError);
    expect(onUnauthorized).toHaveBeenCalledTimes(1);

    await expect(apiClient.get('/auth/login-history')).rejects.toBeInstanceOf(
      ApiClientError,
    );
    expect(onUnauthorized).toHaveBeenCalledTimes(2);
  });
});
