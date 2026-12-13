import axios from 'axios';
import type { AxiosError, InternalAxiosRequestConfig } from 'axios';
import { ApiClientError } from '../types/api.types';
import type { ApiErrorPayload } from '../types/api.types';
import { getStoredToken } from './auth-storage';

const DEFAULT_API_BASE_URL = 'http://localhost:3000/api';
const PUBLIC_AUTH_PATHS = ['/auth/login', '/auth/register'];

let unauthorizedHandler: (() => void) | null = null;

/**
 * Registers or clears the callback invoked when a protected endpoint returns 401.
 */
export function setUnauthorizedHandler(handler: (() => void) | null): void {
  unauthorizedHandler = handler;
}

function normalizeRequestPathname(url: string): string {
  const withoutOrigin = url.replace(/^https?:\/\/[^/]+/i, '');
  const pathnameOnly = withoutOrigin.split(/[?#]/)[0] ?? '';
  const withLeadingSlash = pathnameOnly.startsWith('/')
    ? pathnameOnly
    : `/${pathnameOnly}`;
  return withLeadingSlash.length > 1
    ? withLeadingSlash.replace(/\/+$/, '')
    : withLeadingSlash;
}

function isPublicAuthRequest(url?: string): boolean {
  if (!url) {
    return false;
  }
  const pathname = normalizeRequestPathname(url);
  return PUBLIC_AUTH_PATHS.some(
    (path) => pathname === path || pathname === `/api${path}`,
  );
}

export const apiClient = axios.create({
  baseURL: import.meta.env.VITE_API_BASE_URL || DEFAULT_API_BASE_URL,
  // ponytail: one global ceiling instead of per-call timeouts, so a stalled
  // request surfaces as an error rather than an endless spinner.
  timeout: 30_000,
  headers: {
    'Content-Type': 'application/json',
  },
});

apiClient.interceptors.request.use((config: InternalAxiosRequestConfig) => {
  const token = getStoredToken();
  if (token) {
    config.headers.set('Authorization', `Bearer ${token}`);
  }
  return config;
});

apiClient.interceptors.response.use(
  (response) => response,
  (error: AxiosError<ApiErrorPayload>) => {
    const status = error.response?.status ?? 0;
    const serverMessage = error.response?.data?.error;
    const isTimeout =
      error.code === 'ECONNABORTED' || error.code === 'ETIMEDOUT';
    const message =
      typeof serverMessage === 'string' && serverMessage.length > 0
        ? serverMessage
        : isTimeout
          ? 'Request timed out. Please try again.'
          : 'An unexpected error occurred';

    // Public auth endpoints return 401 for bad credentials; avoid triggering session-expired logout loops.
    if (
      status === 401 &&
      unauthorizedHandler &&
      !isPublicAuthRequest(error.config?.url)
    ) {
      unauthorizedHandler();
    }

    return Promise.reject(new ApiClientError(message, status));
  },
);
