import { describe, expect, it } from 'vitest';
import {
  clearStoredAuth,
  getStoredAuth,
  getStoredToken,
  setStoredAuth,
} from '../../src/services/auth-storage';
import type { AuthResponse } from '../../src/types/auth.types';

const sampleAuth: AuthResponse = {
  user: {
    id: 'user-1',
    name: 'Alex Harry',
    email: 'alex@example.com',
    role: 'user',
  },
  token: 'jwt-token-123',
};

describe('auth-storage', () => {
  it('returns null when nothing is stored', () => {
    expect(getStoredAuth()).toBeNull();
    expect(getStoredToken()).toBeNull();
  });

  it('persists and retrieves auth session and token', () => {
    setStoredAuth(sampleAuth);

    expect(getStoredAuth()).toEqual(sampleAuth);
    expect(getStoredToken()).toBe('jwt-token-123');
  });

  it('clears stored auth session', () => {
    setStoredAuth(sampleAuth);
    clearStoredAuth();

    expect(getStoredAuth()).toBeNull();
    expect(getStoredToken()).toBeNull();
  });

  it('returns null and clears storage when stored JSON is corrupted or incomplete', () => {
    window.localStorage.setItem('etb_auth_session', '{not-valid-json');
    expect(getStoredAuth()).toBeNull();
    expect(window.localStorage.getItem('etb_auth_session')).toBeNull();

    window.localStorage.setItem(
      'etb_auth_session',
      JSON.stringify({ token: '', user: { id: 'x' } }),
    );
    expect(getStoredAuth()).toBeNull();
    expect(window.localStorage.getItem('etb_auth_session')).toBeNull();
  });
});
