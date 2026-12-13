import { screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { http, HttpResponse } from 'msw';
import { describe, expect, it } from 'vitest';
import App from '../../src/App';
import { getStoredAuth } from '../../src/services/auth-storage';
import { API_BASE_URL, mockAuthResponse } from '../mocks/handlers';
import { server } from '../mocks/server';
import { renderWithProviders } from '../test-utils';

describe('RegisterPage', () => {
  it('shows client-side Zod validation errors when fields are invalid', async () => {
    const user = userEvent.setup();
    let apiCalled = false;
    server.use(
      http.post(`${API_BASE_URL}/auth/register`, () => {
        apiCalled = true;
        return HttpResponse.json(mockAuthResponse, { status: 201 });
      }),
    );

    renderWithProviders(<App />, { initialEntries: ['/register'] });

    expect(screen.getByRole('main')).toBeInTheDocument();
    expect(screen.getByAltText('EventPass')).toHaveAttribute(
      'src',
      '/images/eventpass-logo.png',
    );
    expect(screen.getByText(/join eventpass/i)).toBeInTheDocument();

    await user.type(screen.getByLabelText(/email/i), 'bad-email');
    await user.type(screen.getByLabelText(/^password$/i), 'short');
    await user.click(screen.getByRole('button', { name: /^create account$/i }));

    expect(await screen.findByText('Name is required')).toBeInTheDocument();
    expect(screen.getByText('Valid email is required')).toBeInTheDocument();
    expect(screen.getByLabelText(/email/i)).toHaveAccessibleDescription(
      'Valid email is required',
    );
    expect(
      screen.getByText('Password must be at least 8 characters'),
    ).toBeInTheDocument();
    expect(apiCalled).toBe(false);
  });

  it('submits valid registration, stores session, and navigates to /events', async () => {
    const user = userEvent.setup();
    let submittedPayload: unknown;
    server.use(
      http.post(`${API_BASE_URL}/auth/register`, async ({ request }) => {
        submittedPayload = await request.json();
        return HttpResponse.json(mockAuthResponse, { status: 201 });
      }),
    );

    renderWithProviders(<App />, { initialEntries: ['/register'] });

    await user.type(screen.getByLabelText(/full name/i), '  Alex Harry  ');
    await user.type(screen.getByLabelText(/email/i), '  alex@example.com  ');
    await user.type(screen.getByLabelText(/^password$/i), 'password123');
    await user.click(screen.getByRole('button', { name: /^create account$/i }));

    await waitFor(() => {
      expect(
        screen.getByRole('heading', { name: /browse categories/i }),
      ).toBeInTheDocument();
    });

    expect(submittedPayload).toEqual({
      name: 'Alex Harry',
      email: 'alex@example.com',
      password: 'password123',
    });
    expect(getStoredAuth()).toEqual(mockAuthResponse);
  });

  it('displays server 409 conflict message inline when email is already registered', async () => {
    const user = userEvent.setup();
    server.use(
      http.post(`${API_BASE_URL}/auth/register`, () =>
        HttpResponse.json(
          { error: 'Email already registered' },
          { status: 409 },
        ),
      ),
    );

    renderWithProviders(<App />, { initialEntries: ['/register'] });

    await user.type(screen.getByLabelText(/full name/i), 'Alex Harry');
    await user.type(screen.getByLabelText(/email/i), 'alex@example.com');
    await user.type(screen.getByLabelText(/^password$/i), 'password123');
    await user.click(screen.getByRole('button', { name: /^create account$/i }));

    expect(await screen.findByRole('alert')).toHaveTextContent(
      'Email already registered',
    );
  });

  it('navigates to /login when clicking Sign in link', async () => {
    const user = userEvent.setup();
    renderWithProviders(<App />, { initialEntries: ['/register'] });

    await user.click(screen.getByRole('link', { name: /sign in/i }));

    expect(
      screen.getByRole('heading', { name: /sign in/i }),
    ).toBeInTheDocument();
  });

  it('disables submit button with pending text while registration request is in flight and navigates once resolved', async () => {
    const user = userEvent.setup();
    let requestCount = 0;
    let resolveRegister!: () => void;
    const pendingRegister = new Promise<void>((resolve) => {
      resolveRegister = resolve;
    });

    server.use(
      http.post(`${API_BASE_URL}/auth/register`, async () => {
        requestCount += 1;
        await pendingRegister;
        return HttpResponse.json(mockAuthResponse, { status: 201 });
      }),
    );

    renderWithProviders(<App />, { initialEntries: ['/register'] });

    await user.type(screen.getByLabelText(/full name/i), 'Alex Harry');
    await user.type(screen.getByLabelText(/email/i), 'alex@example.com');
    const passwordInput = screen.getByLabelText(/^password$/i);
    await user.type(passwordInput, 'password123');
    await user.click(screen.getByRole('button', { name: /^create account$/i }));

    const pendingButton = await screen.findByRole('button', {
      name: /creating account\.\.\./i,
    });
    expect(pendingButton).toBeDisabled();

    await user.type(passwordInput, '{Enter}');
    expect(requestCount).toBe(1);

    resolveRegister();

    await waitFor(() => {
      expect(
        screen.getByRole('heading', { name: /browse categories/i }),
      ).toBeInTheDocument();
    });
  });
});
