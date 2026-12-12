import { useMutation, useQueryClient } from '@tanstack/react-query';
import {
  addEventSeats,
  createEvent,
  deleteEvent,
  updateEvent,
} from '../services/events.api';
import { ApiClientError } from '../types/api.types';
import type {
  AddSeatsInput,
  CreateEventInput,
  PublicEvent,
  UpdateEventInput,
} from '../types/event.types';
import { queryKeys } from './query-keys';

interface UpdateEventVariables {
  eventId: string;
  input: UpdateEventInput;
}

interface AddSeatsVariables {
  eventId: string;
  input: AddSeatsInput;
}

function useInvalidateEventCaches() {
  const queryClient = useQueryClient();
  return () =>
    Promise.all([
      queryClient.invalidateQueries({ queryKey: queryKeys.events.all }),
      queryClient.invalidateQueries({ queryKey: queryKeys.bookings.me() }),
    ]);
}

/** Creates an event (admin) and invalidates events and user bookings caches. */
export function useCreateEventMutation() {
  const invalidate = useInvalidateEventCaches();
  return useMutation<PublicEvent, ApiClientError, CreateEventInput>({
    mutationFn: createEvent,
    onSuccess: invalidate,
  });
}

/** Updates an event (admin) and invalidates events and user bookings caches. */
export function useUpdateEventMutation() {
  const invalidate = useInvalidateEventCaches();
  return useMutation<PublicEvent, ApiClientError, UpdateEventVariables>({
    mutationFn: ({ eventId, input }) => updateEvent(eventId, input),
    onSuccess: invalidate,
  });
}

/** Deletes an event (admin) and invalidates events and user bookings caches. */
export function useDeleteEventMutation() {
  const invalidate = useInvalidateEventCaches();
  return useMutation<{ message: string }, ApiClientError, string>({
    mutationFn: deleteEvent,
    onSuccess: invalidate,
  });
}

/** Adds seats to an event (admin) and invalidates events and user bookings caches. */
export function useAddSeatsMutation() {
  const invalidate = useInvalidateEventCaches();
  return useMutation<PublicEvent, ApiClientError, AddSeatsVariables>({
    mutationFn: ({ eventId, input }) => addEventSeats(eventId, input),
    onSuccess: invalidate,
  });
}
