import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, render, screen } from '@testing-library/react';
import { http, HttpResponse } from 'msw';
import { describe, expect, it, vi } from 'vitest';
import { AuthProvider } from '../../src/context/AuthContext';
import { useAuth } from '../../src/hooks/use-auth';
import { apiClient } from '../../src/services/api-client';
import { getStoredAuth, setStoredAuth } from '../../src/services/auth-storage';
import { API_BASE_URL } from '../mocks/handlers';
import { server } from '../mocks/server';

function AuthConsumer() {
  const { user, token, isAuthenticated, isAdmin, setSession, logout } =
    useAuth();

  return (
    <div>
      <span data-testid="authenticated">{String(isAuthenticated)}</span>
      <span data-testid="admin">{String(isAdmin)}</span>
      <span data-testid="email">{user?.email ?? 'none'}</span>
      <span data-testid="token">{token ?? 'none'}</span>
      <button
        type="button"
        onClick={() =>
          setSession({
            token: 'admin-jwt',
            user: {
              id: 'admin-1',
              name: 'Ada Admin',
              email: 'ada@example.com',
              role: 'admin',
            },
          })
        }
      >
        Set Admin Session
      </button>
      <button type="button" onClick={logout}>
        Logout
      </button>
    </div>
  );
}

describe('AuthContext & useAuth', () => {
  it('throws when useAuth is used outside AuthProvider', () => {
    const consoleErrorSpy = vi
      .spyOn(console, 'error')
      .mockImplementation(() => {});
    try {
      expect(() => render(<AuthConsumer />)).toThrow(
        'useAuth must be used within an AuthProvider',
      );
    } finally {
      consoleErrorSpy.mockRestore();
    }
  });

  it('hydrates initial session from local storage', () => {
    setStoredAuth({
      token: 'stored-token',
      user: {
        id: 'u-1',
        name: 'Alex',
        email: 'alex@example.com',
        role: 'user',
      },
    });

    const queryClient = new QueryClient();
    render(
      <QueryClientProvider client={queryClient}>
        <AuthProvider>
          <AuthConsumer />
        </AuthProvider>
      </QueryClientProvider>,
    );

    expect(screen.getByTestId('authenticated')).toHaveTextContent('true');
    expect(screen.getByTestId('admin')).toHaveTextContent('false');
    expect(screen.getByTestId('email')).toHaveTextContent('alex@example.com');
    expect(screen.getByTestId('token')).toHaveTextContent('stored-token');
  });

  it('persists session on setSession and clears state, storage, and QueryClient cache on logout', () => {
    const queryClient = new QueryClient();
    queryClient.setQueryData(['bookings', 'me'], [{ id: 'b1' }]);

    render(
      <QueryClientProvider client={queryClient}>
        <AuthProvider>
          <AuthConsumer />
        </AuthProvider>
      </QueryClientProvider>,
    );

    expect(screen.getByTestId('authenticated')).toHaveTextContent('false');

    act(() => {
      screen.getByRole('button', { name: 'Set Admin Session' }).click();
    });

    expect(screen.getByTestId('authenticated')).toHaveTextContent('true');
    expect(screen.getByTestId('admin')).toHaveTextContent('true');
    expect(getStoredAuth()?.token).toBe('admin-jwt');

    act(() => {
      screen.getByRole('button', { name: 'Logout' }).click();
    });

    expect(screen.getByTestId('authenticated')).toHaveTextContent('false');
    expect(screen.getByTestId('email')).toHaveTextContent('none');
    expect(getStoredAuth()).toBeNull();
    expect(queryClient.getQueryData(['bookings', 'me'])).toBeUndefined();
  });

  it('automatically logs out and clears cache when apiClient receives 401 on a protected call', async () => {
    setStoredAuth({
      token: 'expired-token',
      user: {
        id: 'u-1',
        name: 'Alex',
        email: 'alex@example.com',
        role: 'user',
      },
    });

    server.use(
      http.get(`${API_BASE_URL}/bookings/me`, () =>
        HttpResponse.json({ error: 'Token expired' }, { status: 401 }),
      ),
    );

    const queryClient = new QueryClient();
    queryClient.setQueryData(['bookings', 'me'], [{ id: 'b1' }]);

    render(
      <QueryClientProvider client={queryClient}>
        <AuthProvider>
          <AuthConsumer />
        </AuthProvider>
      </QueryClientProvider>,
    );

    await act(async () => {
      await expect(apiClient.get('/bookings/me')).rejects.toThrow(
        'Token expired',
      );
    });

    expect(screen.getByTestId('authenticated')).toHaveTextContent('false');
    expect(getStoredAuth()).toBeNull();
    expect(queryClient.getQueryData(['bookings', 'me'])).toBeUndefined();
  });
});
