import type {
  AuthResponse,
  LoginInput,
  RegisterInput,
} from '../types/auth.types';
import { apiClient } from './api-client';

/**
 * Authenticates an existing user and returns their public profile and JWT.
 */
export async function loginUser(input: LoginInput): Promise<AuthResponse> {
  const response = await apiClient.post<AuthResponse>('/auth/login', input);
  return response.data;
}

/**
 * Registers a new user account and returns their public profile and JWT.
 */
export async function registerUser(
  input: RegisterInput,
): Promise<AuthResponse> {
  const response = await apiClient.post<AuthResponse>('/auth/register', input);
  return response.data;
}
