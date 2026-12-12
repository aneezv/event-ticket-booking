import { Request, Response } from 'express';
import { z } from 'zod';
import { PrismaUserRepository } from '../repositories/user.repository.js';
import { AuthService } from '../services/auth.service.js';
import { parseWithSchema } from '../utils/validation.js';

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

export const registerHandler = async (
  req: Request,
  res: Response,
): Promise<void> => {
  const input = parseWithSchema(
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
  const input = parseWithSchema(loginSchema, req.body, 'Invalid login payload');
  const result = await authService.login(input);
  res.status(200).json(result);
};
