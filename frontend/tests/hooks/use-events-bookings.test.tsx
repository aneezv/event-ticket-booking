import { QueryClientProvider } from '@tanstack/react-query';
import { act, renderHook, waitFor } from '@testing-library/react';
import { http, HttpResponse } from 'msw';
import type { ReactNode } from 'react';
import { MemoryRouter } from 'react-router-dom';
import { describe, expect, it } from 'vitest';
import { AuthProvider } from '../../src/context/AuthContext';
import {
  useBookTicketsMutation,
  useCancelBookingMutation,
  useMyBookingsQuery,
} from '../../src/hooks/use-bookings';
import { useEventQuery, useEventsQuery } from '../../src/hooks/use-events';
import { API_BASE_URL, mockBookings, mockEvents } from '../mocks/handlers';
import { server } from '../mocks/server';
import { createTestQueryClient } from '../test-utils';

function createHookHarness() {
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
  return { queryClient, Wrapper };
}

describe('useEventsQuery & useBookings hooks', () => {
  it('calls GET /events when filters are empty and GET /events/search when filters exist', async () => {
    let hitList = 0;
    let hitSearch = 0;

    server.use(
      http.get(`${API_BASE_URL}/events`, () => {
        hitList += 1;
        return HttpResponse.json({ events: mockEvents });
      }),
      http.get(`${API_BASE_URL}/events/search`, () => {
        hitSearch += 1;
        return HttpResponse.json({ events: mockEvents });
      }),
    );

    const { Wrapper } = createHookHarness();
    const { result, rerender } = renderHook(
      ({ filters }) => useEventsQuery(filters),
      {
        initialProps: { filters: { name: '   ' } },
        wrapper: Wrapper,
      },
    );

    await waitFor(() => expect(result.current.isSuccess).toBe(true));
    expect(hitList).toBe(1);
    expect(hitSearch).toBe(0);

    rerender({ filters: { name: 'Golden' } });
    await waitFor(() => expect(hitSearch).toBe(1));
  });

  it('useBookTicketsMutation and useCancelBookingMutation invalidate events and myBookings queries', async () => {
    let bookingsFetchCount = 0;
    let eventsFetchCount = 0;

    server.use(
      http.get(`${API_BASE_URL}/events`, () => {
        eventsFetchCount += 1;
        return HttpResponse.json({ events: mockEvents });
      }),
      http.get(`${API_BASE_URL}/bookings/me`, () => {
        bookingsFetchCount += 1;
        return HttpResponse.json({ bookings: mockBookings });
      }),
      http.post(`${API_BASE_URL}/events/${mockEvents[0].id}/book`, () => {
        return HttpResponse.json({ booking: mockBookings[0] }, { status: 201 });
      }),
      http.post(`${API_BASE_URL}/bookings/${mockBookings[0].id}/cancel`, () => {
        return HttpResponse.json(
          { booking: { ...mockBookings[0], status: 'cancelled' } },
          { status: 200 },
        );
      }),
    );

    const { Wrapper } = createHookHarness();
    const { result } = renderHook(
      () => ({
        events: useEventsQuery({}),
        bookings: useMyBookingsQuery(),
        book: useBookTicketsMutation(),
        cancel: useCancelBookingMutation(),
      }),
      { wrapper: Wrapper },
    );

    await waitFor(() => {
      expect(result.current.events.isSuccess).toBe(true);
      expect(result.current.bookings.isSuccess).toBe(true);
    });

    const initialEventsCount = eventsFetchCount;
    const initialBookingsCount = bookingsFetchCount;

    await act(async () => {
      await result.current.book.mutateAsync({
        eventId: mockEvents[0].id,
        input: { tickets: 1 },
      });
    });

    await waitFor(() => {
      expect(eventsFetchCount).toBeGreaterThan(initialEventsCount);
      expect(bookingsFetchCount).toBeGreaterThan(initialBookingsCount);
    });

    const afterBookEvents = eventsFetchCount;
    const afterBookBookings = bookingsFetchCount;

    await act(async () => {
      await result.current.cancel.mutateAsync(mockBookings[0].id);
    });

    await waitFor(() => {
      expect(eventsFetchCount).toBeGreaterThan(afterBookEvents);
      expect(bookingsFetchCount).toBeGreaterThan(afterBookBookings);
    });
  });

  it('useEventQuery calls GET /events/:id and returns single event data', async () => {
    let requestedId = '';
    server.use(
      http.get(`${API_BASE_URL}/events/:id`, ({ params }) => {
        requestedId = String(params.id);
        return HttpResponse.json({ event: mockEvents[0] }, { status: 200 });
      }),
    );

    const { Wrapper } = createHookHarness();
    const { result } = renderHook(() => useEventQuery(mockEvents[0].id), {
      wrapper: Wrapper,
    });

    await waitFor(() => expect(result.current.isSuccess).toBe(true));
    expect(requestedId).toBe(mockEvents[0].id);
    expect(result.current.data).toEqual(mockEvents[0]);
  });
});
