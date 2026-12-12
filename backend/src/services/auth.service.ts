import { Role, User } from '@prisma/client';
import bcrypt from 'bcrypt';
import { ConflictError, UnauthorizedError } from '../errors/app-error.js';
import type { UserRepository } from '../repositories/user.repository.js';
import {
  AuthResult,
  LoginInput,
  PublicUser,
  RegisterInput,
  UserRole,
} from '../types/auth.types.js';
import { signAuthToken } from '../utils/jwt.js';

const BCRYPT_SALT_ROUNDS = 10;
const INVALID_CREDENTIALS_MESSAGE = 'Invalid email or password';

const toApiRole = (role: Role): UserRole =>
  role === Role.ADMIN ? 'admin' : 'user';

const toPublicUser = (user: User): PublicUser => ({
  id: user.id,
  name: user.name,
  email: user.email,
  role: toApiRole(user.role),
});

const normalizeEmail = (email: string): string => email.trim().toLowerCase();

const buildAuthResult = (record: User): AuthResult => {
  const user = toPublicUser(record);
  const token = signAuthToken({
    userId: user.id,
    email: user.email,
    role: user.role,
  });
  return { user, token };
};

export class AuthService {
  constructor(private readonly userRepository: UserRepository) {}

  async register(input: RegisterInput): Promise<AuthResult> {
    const normalizedEmail = normalizeEmail(input.email);
    const existingUser = await this.userRepository.findByEmail(normalizedEmail);
    if (existingUser) {
      throw new ConflictError('An account with this email already exists');
    }

    const passwordHash = await bcrypt.hash(input.password, BCRYPT_SALT_ROUNDS);
    const createdUser = await this.userRepository.create({
      name: input.name.trim(),
      email: normalizedEmail,
      passwordHash,
      role: Role.USER,
    });

    return buildAuthResult(createdUser);
  }

  async login(input: LoginInput): Promise<AuthResult> {
    const normalizedEmail = normalizeEmail(input.email);
    const foundUser = await this.userRepository.findByEmail(normalizedEmail);
    if (!foundUser) {
      throw new UnauthorizedError(INVALID_CREDENTIALS_MESSAGE);
    }

    const passwordMatches = await bcrypt.compare(
      input.password,
      foundUser.passwordHash,
    );
    if (!passwordMatches) {
      throw new UnauthorizedError(INVALID_CREDENTIALS_MESSAGE);
    }

    return buildAuthResult(foundUser);
  }
}
