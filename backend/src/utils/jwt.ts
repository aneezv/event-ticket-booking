import jwt, { SignOptions } from 'jsonwebtoken';
import { UnauthorizedError } from '../errors/app-error.js';
import { AuthTokenPayload } from '../types/auth.types.js';

const getJwtSecret = (): string => {
  const secret = process.env.JWT_SECRET;
  if (!secret) {
    throw new Error('JWT_SECRET environment variable is not set');
  }
  return secret;
};

export const signAuthToken = (payload: AuthTokenPayload): string => {
  const expiresIn = (process.env.JWT_EXPIRES_IN || '1h') as SignOptions['expiresIn'];
  return jwt.sign(
    { email: payload.email, role: payload.role },
    getJwtSecret(),
    { subject: payload.userId, expiresIn, algorithm: 'HS256' },
  );
};

export const verifyAuthToken = (token: string): AuthTokenPayload => {
  const secret = getJwtSecret();
  try {
    const decoded = jwt.verify(token, secret, { algorithms: ['HS256'] });
    if (typeof decoded === 'string' || !decoded.sub) {
      throw new UnauthorizedError('Invalid or expired token');
    }
    const { email, role } = decoded;
    if (
      typeof email !== 'string' ||
      !email ||
      (role !== 'user' && role !== 'admin')
    ) {
      throw new UnauthorizedError('Invalid or expired token');
    }
    return { userId: decoded.sub, email, role };
  } catch (err) {
    if (err instanceof UnauthorizedError) {
      throw err;
    }
    throw new UnauthorizedError('Invalid or expired token');
  }
};
