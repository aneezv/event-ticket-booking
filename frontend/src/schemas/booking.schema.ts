import { z } from 'zod';

/** Builds a Zod validation schema enforcing whole-number ticket counts within available seats. */
export function createBookTicketsSchema(seatsAvailable: number) {
  return z.object({
    tickets: z
      .number({ error: 'Tickets must be a whole number' })
      .int('Tickets must be a whole number')
      .min(1, 'Select at least 1 ticket')
      .max(seatsAvailable, `Cannot exceed ${seatsAvailable} available seats`),
  });
}

export interface BookTicketsFormValues {
  tickets: number;
}
