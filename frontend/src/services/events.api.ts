import type {
  AddSeatsInput,
  CreateEventInput,
  EventSearchFilters,
  PublicEvent,
  UpdateEventInput,
} from '../types/event.types';
import { normalizeEventSearchFilters } from '../utils/event-helpers';
import { apiClient } from './api-client';

interface EventsListResponse {
  events: PublicEvent[];
}

interface EventSingleResponse {
  event: PublicEvent;
}

interface DeleteEventResponse {
  message: string;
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

/** Creates a new event (admin only). */
export async function createEvent(
  input: CreateEventInput,
): Promise<PublicEvent> {
  const response = await apiClient.post<EventSingleResponse>('/events', input);
  return response.data.event;
}

/** Updates an existing event by ID (admin only). */
export async function updateEvent(
  eventId: string,
  input: UpdateEventInput,
): Promise<PublicEvent> {
  const response = await apiClient.put<EventSingleResponse>(
    `/events/${encodeURIComponent(eventId)}`,
    input,
  );
  return response.data.event;
}

/** Deletes an event by ID (admin only). */
export async function deleteEvent(
  eventId: string,
): Promise<DeleteEventResponse> {
  const response = await apiClient.delete<DeleteEventResponse>(
    `/events/${encodeURIComponent(eventId)}`,
  );
  return response.data;
}

/** Adds seats to an existing event by ID (admin only). */
export async function addEventSeats(
  eventId: string,
  input: AddSeatsInput,
): Promise<PublicEvent> {
  const response = await apiClient.post<EventSingleResponse>(
    `/events/${encodeURIComponent(eventId)}/add-seats`,
    input,
  );
  return response.data.event;
}
