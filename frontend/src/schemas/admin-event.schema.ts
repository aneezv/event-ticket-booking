import { z } from 'zod';

const MAX_TICKET_PRICE = 99_999_999.99;
const UPLOAD_PATH_REGEX = /^\/uploads\/events\/[a-zA-Z0-9._-]+$/;

function isAllowedImageUrl(value: string): boolean {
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
}

export const adminEventFormSchema = z.object({
  eventCode: z.string().trim().min(1, 'Event code is required'),
  name: z.string().trim().min(1, 'Event name is required'),
  description: z
    .string()
    .trim()
    .max(1000, 'Description must be 1000 characters or fewer')
    .optional()
    .or(z.literal('')),
  imageUrl: z
    .string()
    .trim()
    .refine(
      (v) => v.length === 0 || isAllowedImageUrl(v),
      'Image URL must be a valid http(s) URL or /uploads/events/ path',
    )
    .optional()
    .or(z.literal('')),
  venue: z.string().trim().min(1, 'Venue is required'),
  category: z.string().trim().min(1, 'Category is required'),
  dateTime: z
    .string()
    .trim()
    .min(1, 'Valid date and time is required')
    .refine(
      (v) => !Number.isNaN(Date.parse(v)),
      'Valid date and time is required',
    ),
  ticketPrice: z
    .number({ error: 'Ticket price must be a non-negative number' })
    .finite('Ticket price must be a valid number')
    .min(0, 'Ticket price cannot be negative')
    .max(MAX_TICKET_PRICE, 'Ticket price exceeds maximum supported value')
    .refine(
      (val) => /^\d+(\.\d{1,2})?$/.test(String(val)),
      'Ticket price can have at most 2 decimal places',
    ),
  seatsAvailable: z
    .number({ error: 'Seats available must be a whole integer' })
    .int('Seats available must be a whole integer')
    .min(0, 'Seats available cannot be negative'),
});

export const addSeatsSchema = z.object({
  seats: z
    .number({ error: 'Seats must be a whole integer' })
    .int('Seats must be a whole integer')
    .min(1, 'Add at least 1 seat'),
});

export type AdminEventFormValues = z.infer<typeof adminEventFormSchema>;
export type AddSeatsFormValues = z.infer<typeof addSeatsSchema>;
