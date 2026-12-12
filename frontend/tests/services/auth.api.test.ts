import { http, HttpResponse } from 'msw';
import { describe, expect, it } from 'vitest';
import { loginUser, registerUser } from '../../src/services/auth.api';
import { ApiClientError } from '../../src/types/api.types';
import { API_BASE_URL, mockAuthResponse } from '../mocks/handlers';
import { server } from '../mocks/server';

describe('auth.api', () => {
  it('posts login payload and returns AuthResponse', async () => {
    let capturedBody: unknown;
    server.use(
      http.post(`${API_BASE_URL}/auth/login`, async ({ request }) => {
        capturedBody = await request.json();
        return HttpResponse.json(mockAuthResponse, { status: 200 });
      }),
    );

    const result = await loginUser({
      email: 'alex@example.com',
      password: 'password123',
    });

    expect(capturedBody).toEqual({
      email: 'alex@example.com',
      password: 'password123',
    });
    expect(result).toEqual(mockAuthResponse);
  });

  it('propagates normalized ApiClientError on login 401 failure', async () => {
    server.use(
      http.post(`${API_BASE_URL}/auth/login`, () =>
        HttpResponse.json({ error: 'Invalid credentials' }, { status: 401 }),
      ),
    );

    await expect(
      loginUser({ email: 'alex@example.com', password: 'wrong' }),
    ).rejects.toMatchObject({
      name: 'ApiClientError',
      status: 401,
      message: 'Invalid credentials',
    });
  });

  it('posts registration payload and returns created AuthResponse', async () => {
    let capturedBody: unknown;
    server.use(
      http.post(`${API_BASE_URL}/auth/register`, async ({ request }) => {
        capturedBody = await request.json();
        return HttpResponse.json(mockAuthResponse, { status: 201 });
      }),
    );

    const result = await registerUser({
      name: 'Alex Harry',
      email: 'alex@example.com',
      password: 'password123',
    });

    expect(capturedBody).toEqual({
      name: 'Alex Harry',
      email: 'alex@example.com',
      password: 'password123',
    });
    expect(result).toEqual(mockAuthResponse);
  });

  it('propagates ApiClientError on duplicate email 409 conflict', async () => {
    server.use(
      http.post(`${API_BASE_URL}/auth/register`, () =>
        HttpResponse.json(
          { error: 'Email already registered' },
          { status: 409 },
        ),
      ),
    );

    let caught: unknown;
    try {
      await registerUser({
        name: 'Alex Harry',
        email: 'alex@example.com',
        password: 'password123',
      });
    } catch (error) {
      caught = error;
    }

    expect(caught).toBeInstanceOf(ApiClientError);
    expect((caught as ApiClientError).status).toBe(409);
    expect((caught as ApiClientError).message).toBe(
      'Email already registered',
    );
  });
});
