import { QueryClientProvider } from '@tanstack/react-query';
import { act, renderHook, waitFor } from '@testing-library/react';
import { http, HttpResponse } from 'msw';
import type { ReactNode } from 'react';
import { MemoryRouter } from 'react-router-dom';
import { describe, expect, it } from 'vitest';
import { AuthProvider } from '../../src/context/AuthContext';
import {
  useAddSeatsMutation,
  useCreateEventMutation,
  useDeleteEventMutation,
  useUpdateEventMutation,
} from '../../src/hooks/use-admin-events';
import { useMyBookingsQuery } from '../../src/hooks/use-bookings';
import { useEventsQuery } from '../../src/hooks/use-events';
import { API_BASE_URL, mockBookings, mockEvents } from '../mocks/handlers';
import { server } from '../mocks/server';
import { createTestQueryClient } from '../test-utils';

function createHarness() {
  const queryClient = createTestQueryClient();
  function Wrapper({ children }: { children: ReactNode }) {
    return (
      <QueryClientProvider client={queryClient}>
        <MemoryRouter>
          <AuthProvider>{children}</AuthProvider>
        </MemoryRouter>
      </QueryClientProvider>
    );
  }
  return { Wrapper };
}

describe('useAdminEvents hooks', () => {
  it('invalidates events and bookings queries after create, update, addSeats, and delete mutations', async () => {
    let eventsReads = 0;
    let bookingsReads = 0;

    server.use(
      http.get(`${API_BASE_URL}/events`, () => {
        eventsReads += 1;
        return HttpResponse.json({ events: mockEvents });
      }),
      http.get(`${API_BASE_URL}/bookings/me`, () => {
        bookingsReads += 1;
        return HttpResponse.json({ bookings: mockBookings });
      }),
      http.post(`${API_BASE_URL}/events`, () =>
        HttpResponse.json({ event: mockEvents[0] }, { status: 201 }),
      ),
      http.put(`${API_BASE_URL}/events/${mockEvents[0].id}`, () =>
        HttpResponse.json({ event: mockEvents[0] }, { status: 200 }),
      ),
      http.post(`${API_BASE_URL}/events/${mockEvents[0].id}/add-seats`, () =>
        HttpResponse.json({ event: mockEvents[0] }, { status: 200 }),
      ),
      http.delete(`${API_BASE_URL}/events/${mockEvents[0].id}`, () =>
        HttpResponse.json({ message: 'Event deleted' }, { status: 200 }),
      ),
    );

    const { Wrapper } = createHarness();
    const { result } = renderHook(
      () => ({
        events: useEventsQuery({}),
        bookings: useMyBookingsQuery(),
        create: useCreateEventMutation(),
        update: useUpdateEventMutation(),
        addSeats: useAddSeatsMutation(),
        remove: useDeleteEventMutation(),
      }),
      { wrapper: Wrapper },
    );

    await waitFor(() => {
      expect(result.current.events.isSuccess).toBe(true);
      expect(result.current.bookings.isSuccess).toBe(true);
    });

    const baseEvents = eventsReads;
    const baseBookings = bookingsReads;

    await act(async () => {
      await result.current.create.mutateAsync({
        eventCode: 'EVT-NEW',
        name: 'New',
        venue: 'Hall',
        category: 'concert',
        dateTime: '2027-05-16T21:00:00.000Z',
        ticketPrice: 20,
        seatsAvailable: 10,
      });
    });

    await waitFor(() => {
      expect(eventsReads).toBe(baseEvents + 1);
      expect(bookingsReads).toBe(baseBookings + 1);
    });

    await act(async () => {
      await result.current.update.mutateAsync({
        eventId: mockEvents[0].id,
        input: { name: 'Edited' },
      });
    });

    await waitFor(() => {
      expect(eventsReads).toBe(baseEvents + 2);
      expect(bookingsReads).toBe(baseBookings + 2);
    });

    await act(async () => {
      await result.current.addSeats.mutateAsync({
        eventId: mockEvents[0].id,
        input: { seats: 5 },
      });
    });

    await waitFor(() => {
      expect(eventsReads).toBe(baseEvents + 3);
      expect(bookingsReads).toBe(baseBookings + 3);
    });

    await act(async () => {
      await result.current.remove.mutateAsync(mockEvents[0].id);
    });

    await waitFor(() => {
      expect(eventsReads).toBe(baseEvents + 4);
      expect(bookingsReads).toBe(baseBookings + 4);
    });
  });
});
