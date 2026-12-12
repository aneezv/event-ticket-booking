import type { AuthResponse, PublicUser } from '../types/auth.types';

const AUTH_STORAGE_KEY = 'etb_auth_session';

function isPublicUser(value: unknown): value is PublicUser {
  if (typeof value !== 'object' || value === null) {
    return false;
  }

  const candidate = value as Record<string, unknown>;
  return (
    typeof candidate.id === 'string' &&
    candidate.id.length > 0 &&
    typeof candidate.name === 'string' &&
    typeof candidate.email === 'string' &&
    (candidate.role === 'user' || candidate.role === 'admin')
  );
}

/**
 * Retrieves and validates the persisted auth session from localStorage.
 * Clears corrupted or malformed entries before returning null.
 */
export function getStoredAuth(): AuthResponse | null {
  const raw = window.localStorage.getItem(AUTH_STORAGE_KEY);
  if (!raw) {
    return null;
  }

  try {
    const parsed: unknown = JSON.parse(raw);
    if (typeof parsed === 'object' && parsed !== null) {
      const candidate = parsed as Record<string, unknown>;
      if (
        typeof candidate.token === 'string' &&
        candidate.token.length > 0 &&
        isPublicUser(candidate.user)
      ) {
        return {
          user: candidate.user,
          token: candidate.token,
        };
      }
    }
  } catch {
    // Corrupted JSON falls through to cleanup
  }

  window.localStorage.removeItem(AUTH_STORAGE_KEY);
  return null;
}

/**
 * Returns the stored JWT token if a valid auth session exists.
 */
export function getStoredToken(): string | null {
  return getStoredAuth()?.token ?? null;
}

/**
 * Persists the authenticated user session to localStorage.
 */
export function setStoredAuth(auth: AuthResponse): void {
  window.localStorage.setItem(AUTH_STORAGE_KEY, JSON.stringify(auth));
}

/**
 * Removes any persisted auth session from localStorage.
 */
export function clearStoredAuth(): void {
  window.localStorage.removeItem(AUTH_STORAGE_KEY);
}
