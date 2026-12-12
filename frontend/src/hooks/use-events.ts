import { useQuery } from '@tanstack/react-query';
import { fetchEvents, searchEvents } from '../services/events.api';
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
