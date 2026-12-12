import type { EventSearchFilters, PublicEvent } from '../types/event.types';
import { normalizeEventSearchFilters } from '../utils/event-helpers';
import { apiClient } from './api-client';

interface EventsListResponse {
  events: PublicEvent[];
}

interface EventSingleResponse {
  event: PublicEvent;
}

/** Fetches the full list of public events. */
export async function fetchEvents(): Promise<PublicEvent[]> {
  const response = await apiClient.get<EventsListResponse>('/events');
  return response.data.events;
}

/** Searches public events using normalized non-empty query filters. */
export async function searchEvents(
  filters: EventSearchFilters,
): Promise<PublicEvent[]> {
  const params = normalizeEventSearchFilters(filters);
  const response = await apiClient.get<EventsListResponse>('/events/search', {
    params,
  });
  return response.data.events;
}

/** Fetches a single public event by ID. */
export async function fetchEventById(eventId: string): Promise<PublicEvent> {
  const response = await apiClient.get<EventSingleResponse>(
    `/events/${encodeURIComponent(eventId)}`,
  );
  return response.data.event;
}
