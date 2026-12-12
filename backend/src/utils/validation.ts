import { z } from 'zod';
import { BadRequestError } from '../errors/app-error.js';

const uuidSchema = z.string().uuid('Invalid resource ID format');

export const parseWithSchema = <T>(
  schema: z.ZodType<T>,
  data: unknown,
  fallbackMessage: string,
): T => {
  const parsed = schema.safeParse(data);
  if (!parsed.success) {
    throw new BadRequestError(
      parsed.error.issues[0]?.message ?? fallbackMessage,
    );
  }
  return parsed.data;
};

export const parseUuidParam = (id: unknown): string =>
  parseWithSchema(uuidSchema, id, 'Invalid resource ID format');
