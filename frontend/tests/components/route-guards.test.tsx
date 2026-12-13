import { screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';
import App from '../../src/App';
import { setStoredAuth } from '../../src/services/auth-storage';
import { renderWithProviders } from '../test-utils';

describe('Route guards & App shell', () => {
  it('redirects anonymous users from /, /events, /bookings, and /admin to /login', () => {
    for (const path of ['/', '/events', '/bookings', '/admin']) {
      const { unmount } = renderWithProviders(<App />, {
        initialEntries: [path],
      });

      expect(
        screen.getByRole('heading', { name: /sign in/i }),
      ).toBeInTheDocument();
      unmount();
    }
  });

  it('allows anonymous users to view /register', () => {
    renderWithProviders(<App />, { initialEntries: ['/register'] });
    expect(
      screen.getByRole('heading', { name: /create account/i }),
    ).toBeInTheDocument();
  });

  it('allows authenticated regular users to access /events and /bookings, hides Admin link, and redirects /admin, /login, and unknown paths to /events', () => {
    setStoredAuth({
      token: 'user-jwt',
      user: {
        id: 'u1',
        name: 'Alex Harry',
        email: 'alex@example.com',
        role: 'user',
      },
    });

    const { unmount } = renderWithProviders(<App />, {
      initialEntries: ['/events'],
    });
    expect(
      screen.getByRole('heading', { name: /browse categories/i }),
    ).toBeInTheDocument();
    expect(screen.getByText('Alex Harry')).toBeInTheDocument();
    expect(
      screen.queryByRole('link', { name: /admin panel/i }),
    ).not.toBeInTheDocument();
    unmount();

    for (const redirectedPath of [
      '/admin',
      '/login',
      '/register',
      '/missing',
    ]) {
      const view = renderWithProviders(<App />, {
        initialEntries: [redirectedPath],
      });
      expect(
        screen.getByRole('heading', { name: /browse categories/i }),
      ).toBeInTheDocument();
      view.unmount();
    }

    renderWithProviders(<App />, { initialEntries: ['/bookings'] });
    expect(
      screen.getByRole('heading', { name: /my bookings/i }),
    ).toBeInTheDocument();
  });

  it('restricts admin users exclusively to /admin with no sidebar and redirects all other routes to /admin', () => {
    setStoredAuth({
      token: 'admin-jwt',
      user: {
        id: 'a1',
        name: 'Ada Admin',
        email: 'ada@example.com',
        role: 'admin',
      },
    });

    for (const path of [
      '/admin',
      '/',
      '/events',
      '/events/11111111-1111-4111-8111-111111111111',
      '/bookings',
      '/login',
      '/register',
      '/unknown',
    ]) {
      const { unmount } = renderWithProviders(<App />, {
        initialEntries: [path],
      });
      expect(
        screen.getByRole('heading', { name: /admin panel/i }),
      ).toBeInTheDocument();
      expect(document.querySelector('aside')).toBeNull();
      expect(screen.queryByRole('navigation')).not.toBeInTheDocument();
      unmount();
    }
  });

  it('logs out via the user profile menu Sign Out button and redirects to /login', async () => {
    const user = userEvent.setup();
    setStoredAuth({
      token: 'user-jwt',
      user: {
        id: 'u1',
        name: 'Alex Harry',
        email: 'alex@example.com',
        role: 'user',
      },
    });

    renderWithProviders(<App />, { initialEntries: ['/events'] });

    await user.click(screen.getByRole('button', { name: /alex harry/i }));
    await user.click(screen.getByRole('button', { name: /sign out/i }));

    expect(
      screen.getByRole('heading', { name: /sign in/i }),
    ).toBeInTheDocument();
  });
});
