import { act, renderHook, waitFor } from '@testing-library/react';
import { http, HttpResponse } from 'msw';
import type { ReactNode } from 'react';
import { QueryClientProvider } from '@tanstack/react-query';
import { MemoryRouter } from 'react-router-dom';
import { describe, expect, it } from 'vitest';
import { AuthProvider } from '../../src/context/AuthContext';
import { useAuth } from '../../src/hooks/use-auth';
import {
  useLoginMutation,
  useRegisterMutation,
} from '../../src/hooks/use-auth-mutations';
import { getStoredAuth } from '../../src/services/auth-storage';
import { API_BASE_URL, mockAuthResponse } from '../mocks/handlers';
import { server } from '../mocks/server';
import { createTestQueryClient } from '../test-utils';

function createWrapper() {
  const queryClient = createTestQueryClient();
  return function Wrapper({ children }: { children: ReactNode }) {
    return (
      <QueryClientProvider client={queryClient}>
        <MemoryRouter>
          <AuthProvider>{children}</AuthProvider>
        </MemoryRouter>
      </QueryClientProvider>
    );
  };
}

describe('useAuthMutations', () => {
  it('useLoginMutation updates AuthContext and local storage on success', async () => {
    const wrapper = createWrapper();
    const { result } = renderHook(
      () => ({
        auth: useAuth(),
        mutation: useLoginMutation(),
      }),
      { wrapper },
    );

    expect(result.current.auth.isAuthenticated).toBe(false);

    await act(async () => {
      await result.current.mutation.mutateAsync({
        email: 'alex@example.com',
        password: 'password123',
      });
    });

    await waitFor(() => {
      expect(result.current.auth.isAuthenticated).toBe(true);
    });
    expect(result.current.auth.user).toEqual(mockAuthResponse.user);
    expect(getStoredAuth()).toEqual(mockAuthResponse);
  });

  it('useLoginMutation surfaces ApiClientError without setting session on 401', async () => {
    server.use(
      http.post(`${API_BASE_URL}/auth/login`, () =>
        HttpResponse.json({ error: 'Invalid credentials' }, { status: 401 }),
      ),
    );

    const wrapper = createWrapper();
    const { result } = renderHook(
      () => ({
        auth: useAuth(),
        mutation: useLoginMutation(),
      }),
      { wrapper },
    );

    act(() => {
      result.current.mutation.mutate({
        email: 'alex@example.com',
        password: 'wrong-password',
      });
    });

    await waitFor(() => {
      expect(result.current.mutation.isError).toBe(true);
    });
    expect(result.current.mutation.error?.message).toBe('Invalid credentials');
    expect(result.current.auth.isAuthenticated).toBe(false);
    expect(getStoredAuth()).toBeNull();
  });

  it('useRegisterMutation updates AuthContext and persists session on success', async () => {
    const wrapper = createWrapper();
    const { result } = renderHook(
      () => ({
        auth: useAuth(),
        mutation: useRegisterMutation(),
      }),
      { wrapper },
    );

    await act(async () => {
      await result.current.mutation.mutateAsync({
        name: 'Alex Harry',
        email: 'alex@example.com',
        password: 'password123',
      });
    });

    await waitFor(() => {
      expect(result.current.auth.isAuthenticated).toBe(true);
    });
    expect(getStoredAuth()).toEqual(mockAuthResponse);
  });
});
