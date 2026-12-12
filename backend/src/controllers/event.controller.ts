import { Prisma } from '@prisma/client';
import { Request, Response } from 'express';
import { z } from 'zod';
import { PrismaEventRepository } from '../repositories/event.repository.js';
import { EventService } from '../services/event.service.js';
import { parseUuidParam, parseWithSchema } from '../utils/validation.js';

const optionalNonEmptyString = z
  .string()
  .trim()
  .transform((v) => (v.length > 0 ? v : undefined))
  .optional();

const optionalDateQuery = z
  .string()
  .trim()
  .refine((v) => !Number.isNaN(Date.parse(v)), 'Invalid date format')
  .transform((v) => new Date(v))
  .optional();

const optionalPriceQuery = z
  .string()
  .trim()
  .regex(
    /^\d+(\.\d{1,2})?$/,
    'Price filter must be a non-negative decimal with up to 2 decimal places',
  )
  .transform((v) => new Prisma.Decimal(v))
  .optional();

const searchQuerySchema = z.object({
  name: optionalNonEmptyString,
  venue: optionalNonEmptyString,
  category: optionalNonEmptyString,
  startDate: optionalDateQuery,
  endDate: optionalDateQuery,
  minPrice: optionalPriceQuery,
  maxPrice: optionalPriceQuery,
});

export const eventService = new EventService(new PrismaEventRepository());

export const listEventsHandler = async (
  _req: Request,
  res: Response,
): Promise<void> => {
  const events = await eventService.listEvents();
  res.status(200).json({ events });
};

export const getEventByIdHandler = async (
  req: Request,
  res: Response,
): Promise<void> => {
  const id = parseUuidParam(req.params.id);
  const event = await eventService.getEventById(id);
  res.status(200).json({ event });
};

export const searchEventsHandler = async (
  req: Request,
  res: Response,
): Promise<void> => {
  const filters = parseWithSchema(
    searchQuerySchema,
    req.query,
    'Invalid search query parameters',
  );
  const events = await eventService.searchEvents(filters);
  res.status(200).json({ events });
};
