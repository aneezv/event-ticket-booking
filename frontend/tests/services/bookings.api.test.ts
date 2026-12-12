import { http, HttpResponse } from 'msw';
import { describe, expect, it } from 'vitest';
import {
  bookTickets,
  cancelBooking,
  fetchMyBookings,
} from '../../src/services/bookings.api';
import { API_BASE_URL, mockBookings, mockEvents } from '../mocks/handlers';
import { server } from '../mocks/server';

describe('bookings.api', () => {
  it('fetchMyBookings retrieves GET /bookings/me', async () => {
    const bookings = await fetchMyBookings();
    expect(bookings).toEqual(mockBookings);
  });

  it('bookTickets posts { tickets } to POST /events/:id/book and unwraps booking', async () => {
    let capturedBody: unknown;
    server.use(
      http.post(
        `${API_BASE_URL}/events/${mockEvents[0].id}/book`,
        async ({ request }) => {
          capturedBody = await request.json();
          return HttpResponse.json(
            { booking: mockBookings[0] },
            { status: 201 },
          );
        },
      ),
    );

    const booking = await bookTickets(mockEvents[0].id, { tickets: 2 });
    expect(capturedBody).toEqual({ tickets: 2 });
    expect(booking).toEqual(mockBookings[0]);
  });

  it('cancelBooking posts to POST /bookings/:id/cancel and propagates 409 error', async () => {
    server.use(
      http.post(`${API_BASE_URL}/bookings/b-1/cancel`, () => {
        return HttpResponse.json(
          { error: 'Booking is already cancelled' },
          { status: 409 },
        );
      }),
    );

    await expect(cancelBooking('b-1')).rejects.toMatchObject({
      name: 'ApiClientError',
      status: 409,
      message: 'Booking is already cancelled',
    });
  });

  it('encodes eventId and bookingId path segments in bookTickets and cancelBooking', async () => {
    let bookPath = '';
    let cancelPath = '';
    server.use(
      http.post(`${API_BASE_URL}/events/:id/book`, ({ request }) => {
        bookPath = new URL(request.url).pathname;
        return HttpResponse.json({ booking: mockBookings[0] }, { status: 201 });
      }),
      http.post(`${API_BASE_URL}/bookings/:id/cancel`, ({ request }) => {
        cancelPath = new URL(request.url).pathname;
        return HttpResponse.json({ booking: mockBookings[0] }, { status: 200 });
      }),
    );

    await bookTickets('evt/1?a=b', { tickets: 1 });
    await cancelBooking('bk/1?a=b');
    expect(bookPath).toBe('/api/events/evt%2F1%3Fa%3Db/book');
    expect(cancelPath).toBe('/api/bookings/bk%2F1%3Fa%3Db/cancel');
  });
});
