import { useMutation, type UseMutationResult } from '@tanstack/react-query';
import { loginUser, registerUser } from '../services/auth.api';
import { ApiClientError } from '../types/api.types';
import type {
  AuthResponse,
  LoginInput,
  RegisterInput,
} from '../types/auth.types';
import { useAuth } from './use-auth';

/**
 * Shared mutation wrapper that persists the returned auth session on success.
 */
function useSessionMutation<TInput>(
  mutationFn: (input: TInput) => Promise<AuthResponse>,
): UseMutationResult<AuthResponse, ApiClientError, TInput> {
  const { setSession } = useAuth();

  return useMutation<AuthResponse, ApiClientError, TInput>({
    mutationFn,
    onSuccess: (auth) => {
      setSession(auth);
    },
  });
}

/**
 * Authenticates an existing user and updates AuthContext on success.
 */
export function useLoginMutation(): UseMutationResult<
  AuthResponse,
  ApiClientError,
  LoginInput
> {
  return useSessionMutation(loginUser);
}

/**
 * Registers a new user account and updates AuthContext on success.
 */
export function useRegisterMutation(): UseMutationResult<
  AuthResponse,
  ApiClientError,
  RegisterInput
> {
  return useSessionMutation(registerUser);
}
