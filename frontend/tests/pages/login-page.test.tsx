import { screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { http, HttpResponse } from 'msw';
import { describe, expect, it } from 'vitest';
import App from '../../src/App';
import { getStoredAuth } from '../../src/services/auth-storage';
import { API_BASE_URL, mockAuthResponse } from '../mocks/handlers';
import { server } from '../mocks/server';
import { renderWithProviders } from '../test-utils';

describe('LoginPage', () => {
  it('shows client-side Zod validation errors without calling the API', async () => {
    const user = userEvent.setup();
    let apiCalled = false;
    server.use(
      http.post(`${API_BASE_URL}/auth/login`, () => {
        apiCalled = true;
        return HttpResponse.json(mockAuthResponse);
      }),
    );

    renderWithProviders(<App />, { initialEntries: ['/login'] });

    const authMain = screen.getByRole('main');
    expect(authMain).toBeInTheDocument();
    expect(authMain.className).toContain('bg-prestiva-canvas');
    expect(
      screen.getByRole('button', { name: /^sign in$/i }).className,
    ).toContain('bg-prestiva-cta');

    await user.type(screen.getByLabelText(/email/i), 'invalid-email');
    await user.click(screen.getByRole('button', { name: /^sign in$/i }));

    expect(
      await screen.findByText('Valid email is required'),
    ).toBeInTheDocument();
    expect(screen.getByLabelText(/email/i)).toHaveAccessibleDescription(
      'Valid email is required',
    );
    expect(screen.getByText('Password is required')).toBeInTheDocument();
    expect(apiCalled).toBe(false);
  });

  it('toggles password visibility cleanly', async () => {
    const user = userEvent.setup();
    renderWithProviders(<App />, { initialEntries: ['/login'] });

    const passwordInput = screen.getByLabelText(/^password$/i);
    expect(passwordInput).toHaveAttribute('type', 'password');

    await user.click(screen.getByRole('button', { name: /show password/i }));
    expect(passwordInput).toHaveAttribute('type', 'text');

    await user.click(screen.getByRole('button', { name: /hide password/i }));
    expect(passwordInput).toHaveAttribute('type', 'password');
  });

  it('submits valid credentials, stores session, and navigates to /events', async () => {
    const user = userEvent.setup();
    let submittedPayload: unknown;
    server.use(
      http.post(`${API_BASE_URL}/auth/login`, async ({ request }) => {
        submittedPayload = await request.json();
        return HttpResponse.json(mockAuthResponse, { status: 200 });
      }),
    );

    renderWithProviders(<App />, { initialEntries: ['/login'] });

    await user.type(screen.getByLabelText(/email/i), '  alex@example.com  ');
    await user.type(screen.getByLabelText(/^password$/i), 'password123');
    await user.click(screen.getByRole('button', { name: /^sign in$/i }));

    await waitFor(() => {
      expect(
        screen.getByRole('heading', { name: /browse categories/i }),
      ).toBeInTheDocument();
    });

    expect(submittedPayload).toEqual({
      email: 'alex@example.com',
      password: 'password123',
    });
    expect(getStoredAuth()).toEqual(mockAuthResponse);
  });

  it('displays server 401 error message inline and preserves form inputs', async () => {
    const user = userEvent.setup();
    server.use(
      http.post(`${API_BASE_URL}/auth/login`, () =>
        HttpResponse.json({ error: 'Invalid credentials' }, { status: 401 }),
      ),
    );

    renderWithProviders(<App />, { initialEntries: ['/login'] });

    await user.type(screen.getByLabelText(/email/i), 'alex@example.com');
    await user.type(screen.getByLabelText(/^password$/i), 'wrongpass1');
    await user.click(screen.getByRole('button', { name: /^sign in$/i }));

    expect(await screen.findByRole('alert')).toHaveTextContent(
      'Invalid credentials',
    );
    expect(screen.getByLabelText(/email/i)).toHaveValue('alex@example.com');
  });

  it('navigates to /register when clicking Create an account link', async () => {
    const user = userEvent.setup();
    renderWithProviders(<App />, { initialEntries: ['/login'] });

    await user.click(screen.getByRole('link', { name: /create an account/i }));

    expect(
      screen.getByRole('heading', { name: /create account/i }),
    ).toBeInTheDocument();
  });

  it('disables submit button with pending text while login request is in flight and navigates once resolved', async () => {
    const user = userEvent.setup();
    let requestCount = 0;
    let resolveLogin!: () => void;
    const pendingLogin = new Promise<void>((resolve) => {
      resolveLogin = resolve;
    });

    server.use(
      http.post(`${API_BASE_URL}/auth/login`, async () => {
        requestCount += 1;
        await pendingLogin;
        return HttpResponse.json(mockAuthResponse, { status: 200 });
      }),
    );

    renderWithProviders(<App />, { initialEntries: ['/login'] });

    await user.type(screen.getByLabelText(/email/i), 'alex@example.com');
    const passwordInput = screen.getByLabelText(/^password$/i);
    await user.type(passwordInput, 'password123');
    await user.click(screen.getByRole('button', { name: /^sign in$/i }));

    const pendingButton = await screen.findByRole('button', {
      name: /signing in\.\.\./i,
    });
    expect(pendingButton).toBeDisabled();

    await user.type(passwordInput, '{Enter}');
    expect(requestCount).toBe(1);

    resolveLogin();

    await waitFor(() => {
      expect(
        screen.getByRole('heading', { name: /browse categories/i }),
      ).toBeInTheDocument();
    });
  });

  it('redirects directly to /admin when an admin user signs in and scales the EventPass logo', async () => {
    const user = userEvent.setup();
    server.use(
      http.post(`${API_BASE_URL}/auth/login`, () =>
        HttpResponse.json({
          token: 'admin-jwt',
          user: {
            id: 'a1',
            name: 'Ada Admin',
            email: 'admin@example.com',
            role: 'admin',
          },
        }),
      ),
    );

    renderWithProviders(<App />, { initialEntries: ['/login'] });

    const logo = screen.getByAltText('EventPass');
    expect(logo.className).toContain('h-16');
    expect(logo.parentElement?.className ?? '').toContain('justify-center');

    await user.type(screen.getByLabelText(/email/i), 'admin@example.com');
    await user.type(screen.getByLabelText(/^password$/i), 'Admin1234!');
    await user.click(screen.getByRole('button', { name: /^sign in$/i }));

    await waitFor(() => {
      expect(
        screen.getByRole('heading', { name: /admin panel/i }),
      ).toBeInTheDocument();
    });
    expect(document.querySelector('aside')).toBeNull();
  });
});
