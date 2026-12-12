import type { EventSearchFilters } from '../types/event.types';

export const queryKeys = {
  events: {
    all: ['events'] as const,
    list: () => ['events', 'list'] as const,
    search: (filters: EventSearchFilters) =>
      ['events', 'search', filters] as const,
    detail: (eventId: string) => ['events', 'detail', eventId] as const,
  },
  bookings: {
    all: ['bookings'] as const,
    me: () => ['bookings', 'me'] as const,
  },
} as const;
