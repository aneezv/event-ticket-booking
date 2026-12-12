import { useQuery } from '@tanstack/react-query';
import {
  fetchEventById,
  fetchEvents,
  searchEvents,
} from '../services/events.api';
import { ApiClientError } from '../types/api.types';
import type { EventSearchFilters, PublicEvent } from '../types/event.types';
import { normalizeEventSearchFilters } from '../utils/event-helpers';
import { queryKeys } from './query-keys';

/** Queries all events when no search filters are active, or searches with normalized filters. */
export function useEventsQuery(filters: EventSearchFilters) {
  const normalized = normalizeEventSearchFilters(filters);
  const hasFilters = Object.keys(normalized).length > 0;

  return useQuery<PublicEvent[], ApiClientError>({
    queryKey: hasFilters
      ? queryKeys.events.search(normalized)
      : queryKeys.events.list(),
    queryFn: () => (hasFilters ? searchEvents(normalized) : fetchEvents()),
  });
}

/** Queries a single public event by ID. */
export function useEventQuery(eventId: string) {
  return useQuery<PublicEvent, ApiClientError>({
    queryKey: queryKeys.events.detail(eventId),
    queryFn: () => fetchEventById(eventId),
    enabled: Boolean(eventId),
  });
}
