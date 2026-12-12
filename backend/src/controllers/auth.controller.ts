import { Request, Response } from 'express';
import { z } from 'zod';
import { BadRequestError } from '../errors/app-error.js';
import { PrismaUserRepository } from '../repositories/user.repository.js';
import { AuthService } from '../services/auth.service.js';

const registerSchema = z.object({
  name: z.string().trim().min(1, 'Name is required'),
  email: z.string().trim().email('Valid email is required'),
  password: z
    .string()
    .min(8, 'Password must be at least 8 characters')
    .max(72, 'Password must be at most 72 characters'),
});

const loginSchema = z.object({
  email: z.string().trim().email('Valid email is required'),
  password: z.string().min(1, 'Password is required'),
});

const authService = new AuthService(new PrismaUserRepository());

const parseBody = <T>(
  schema: z.ZodType<T>,
  body: unknown,
  fallbackMessage: string,
): T => {
  const parsed = schema.safeParse(body);
  if (!parsed.success) {
    throw new BadRequestError(
      parsed.error.issues[0]?.message ?? fallbackMessage,
    );
  }
  return parsed.data;
};

export const registerHandler = async (
  req: Request,
  res: Response,
): Promise<void> => {
  const input = parseBody(
    registerSchema,
    req.body,
    'Invalid registration payload',
  );
  const result = await authService.register(input);
  res.status(201).json(result);
};

export const loginHandler = async (
  req: Request,
  res: Response,
): Promise<void> => {
  const input = parseBody(loginSchema, req.body, 'Invalid login payload');
  const result = await authService.login(input);
  res.status(200).json(result);
};
