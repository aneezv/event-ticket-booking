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

const priceInputSchema = z
  .union([z.number(), z.string()])
  .transform((val, ctx) => {
    const str = typeof val === 'number' ? String(val) : val.trim();
    if (!/^\d+(\.\d{1,2})?$/.test(str)) {
      ctx.addIssue({
        code: 'custom',
        message:
          'ticketPrice must be a non-negative amount with up to 2 decimal places',
      });
      return z.NEVER;
    }
    return str;
  });

const dateTimeSchema = z
  .string()
  .trim()
  .refine((v) => !Number.isNaN(Date.parse(v)), 'Valid ISO dateTime is required')
  .transform((v) => new Date(v));

const UPLOAD_PATH_REGEX = /^\/uploads\/events\/[a-zA-Z0-9._-]+$/;

const isAllowedImageUrl = (value: string): boolean => {
  if (value.includes('..')) {
    return false;
  }
  if (UPLOAD_PATH_REGEX.test(value)) {
    return true;
  }
  try {
    const parsed = new URL(value);
    return parsed.protocol === 'http:' || parsed.protocol === 'https:';
  } catch {
    return false;
  }
};

const optionalDescriptionSchema = z
  .string()
  .trim()
  .max(1000, 'description must be 1000 characters or fewer')
  .transform((v) => (v.length > 0 ? v : null))
  .nullable()
  .optional();

const optionalImageUrlSchema = z
  .string()
  .trim()
  .refine(
    (v) => v.length === 0 || isAllowedImageUrl(v),
    'imageUrl must be a valid http(s) URL or /uploads/events/ path',
  )
  .transform((v) => (v.length > 0 ? v : null))
  .nullable()
  .optional();

const createEventSchema = z.object({
  eventCode: z.string().trim().min(1, 'eventCode is required'),
  name: z.string().trim().min(1, 'name is required'),
  venue: z.string().trim().min(1, 'venue is required'),
  category: z.string().trim().min(1, 'category is required'),
  dateTime: dateTimeSchema,
  ticketPrice: priceInputSchema,
  seatsAvailable: z
    .number()
    .int('seatsAvailable must be a whole integer')
    .min(0, 'seatsAvailable cannot be negative'),
  description: optionalDescriptionSchema,
  imageUrl: optionalImageUrlSchema,
});

const updateEventSchema = createEventSchema
  .partial()
  .refine(
    (data) => Object.values(data).some((v) => v !== undefined),
    'At least one field must be provided for update',
  );

const addSeatsSchema = z.object({
  seats: z
    .number()
    .int('seats must be a whole integer')
    .min(1, 'seats must be at least 1'),
});

export const createEventHandler = async (
  req: Request,
  res: Response,
): Promise<void> => {
  const input = parseWithSchema(
    createEventSchema,
    req.body,
    'Invalid event creation payload',
  );
  const event = await eventService.createEvent(input);
  res.status(201).json({ event });
};

export const updateEventHandler = async (
  req: Request,
  res: Response,
): Promise<void> => {
  const id = parseUuidParam(req.params.id);
  const input = parseWithSchema(
    updateEventSchema,
    req.body,
    'Invalid event update payload',
  );
  const event = await eventService.updateEvent(id, input);
  res.status(200).json({ event });
};

export const deleteEventHandler = async (
  req: Request,
  res: Response,
): Promise<void> => {
  const id = parseUuidParam(req.params.id);
  await eventService.deleteEvent(id);
  res.status(200).json({ message: 'Event deleted' });
};

export const addSeatsHandler = async (
  req: Request,
  res: Response,
): Promise<void> => {
  const id = parseUuidParam(req.params.id);
  const { seats } = parseWithSchema(
    addSeatsSchema,
    req.body,
    'Invalid add-seats payload',
  );
  const event = await eventService.addSeats(id, seats);
  res.status(200).json({ event });
};
