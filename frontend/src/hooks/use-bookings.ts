import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  bookTickets,
  cancelBooking,
  fetchMyBookings,
} from '../services/bookings.api';
import { ApiClientError } from '../types/api.types';
import type {
  BookTicketsInput,
  PublicBooking,
  PublicBookingWithEvent,
} from '../types/booking.types';
import { queryKeys } from './query-keys';

interface BookTicketsVariables {
  eventId: string;
  input: BookTicketsInput;
}

/** Queries the authenticated user's booking history. */
export function useMyBookingsQuery() {
  return useQuery<PublicBookingWithEvent[], ApiClientError>({
    queryKey: queryKeys.bookings.me(),
    queryFn: fetchMyBookings,
  });
}

function useInvalidateEventAndBookingQueries() {
  const queryClient = useQueryClient();
  return () =>
    Promise.all([
      queryClient.invalidateQueries({ queryKey: queryKeys.events.all }),
      queryClient.invalidateQueries({ queryKey: queryKeys.bookings.me() }),
    ]);
}

/** Books tickets for an event and invalidates events and user bookings queries. */
export function useBookTicketsMutation() {
  const invalidate = useInvalidateEventAndBookingQueries();

  return useMutation<PublicBooking, ApiClientError, BookTicketsVariables>({
    mutationFn: ({ eventId, input }) => bookTickets(eventId, input),
    onSuccess: invalidate,
  });
}

/** Cancels a booking and invalidates events and user bookings queries. */
export function useCancelBookingMutation() {
  const invalidate = useInvalidateEventAndBookingQueries();

  return useMutation<PublicBooking, ApiClientError, string>({
    mutationFn: cancelBooking,
    onSuccess: invalidate,
  });
}
