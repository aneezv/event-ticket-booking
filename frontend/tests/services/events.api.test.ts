import { http, HttpResponse } from 'msw';
import { describe, expect, it } from 'vitest';
import {
  addEventSeats,
  createEvent,
  deleteEvent,
  fetchEventById,
  fetchEvents,
  searchEvents,
  updateEvent,
} from '../../src/services/events.api';
import { API_BASE_URL, mockEvents } from '../mocks/handlers';
import { server } from '../mocks/server';

describe('events.api', () => {
  it('fetchEvents retrieves GET /events and unwraps events array', async () => {
    const events = await fetchEvents();
    expect(events).toEqual(mockEvents);
  });

  it('searchEvents sends only normalized non-empty query parameters to GET /events/search', async () => {
    let capturedUrl = '';
    server.use(
      http.get(`${API_BASE_URL}/events/search`, ({ request }) => {
        capturedUrl = request.url;
        return HttpResponse.json({ events: mockEvents }, { status: 200 });
      }),
    );

    const events = await searchEvents({
      name: ' Golden ',
      venue: '',
      category: 'concert',
      startDate: '',
      minPrice: 10,
      maxPrice: 50,
    });

    const parsed = new URL(capturedUrl);
    expect(parsed.searchParams.get('name')).toBe('Golden');
    expect(parsed.searchParams.get('category')).toBe('concert');
    expect(parsed.searchParams.get('minPrice')).toBe('10');
    expect(parsed.searchParams.get('maxPrice')).toBe('50');
    expect(parsed.searchParams.has('venue')).toBe(false);
    expect(parsed.searchParams.has('startDate')).toBe(false);
    expect(events).toEqual(mockEvents);
  });

  it('fetchEventById retrieves GET /events/:id and unwraps event', async () => {
    server.use(
      http.get(`${API_BASE_URL}/events/${mockEvents[0].id}`, () => {
        return HttpResponse.json({ event: mockEvents[0] }, { status: 200 });
      }),
    );

    const event = await fetchEventById(mockEvents[0].id);
    expect(event).toEqual(mockEvents[0]);
  });

  it('encodes eventId path segment in fetchEventById', async () => {
    let capturedPath = '';
    server.use(
      http.get(`${API_BASE_URL}/events/:id`, ({ request }) => {
        capturedPath = new URL(request.url).pathname;
        return HttpResponse.json({ event: mockEvents[0] }, { status: 200 });
      }),
    );

    await fetchEventById('evt 1/2?x=1');
    expect(capturedPath).toBe('/api/events/evt%201%2F2%3Fx%3D1');
  });

  it('createEvent, updateEvent, addEventSeats, and deleteEvent hit the admin endpoints', async () => {
    let createdBody: unknown;
    let updatedBody: unknown;
    let addedBody: unknown;

    server.use(
      http.post(`${API_BASE_URL}/events`, async ({ request }) => {
        createdBody = await request.json();
        return HttpResponse.json({ event: mockEvents[0] }, { status: 201 });
      }),
      http.put(
        `${API_BASE_URL}/events/${mockEvents[0].id}`,
        async ({ request }) => {
          updatedBody = await request.json();
          return HttpResponse.json(
            { event: { ...mockEvents[0], name: 'Updated Name' } },
            { status: 200 },
          );
        },
      ),
      http.post(
        `${API_BASE_URL}/events/${mockEvents[0].id}/add-seats`,
        async ({ request }) => {
          addedBody = await request.json();
          return HttpResponse.json(
            { event: { ...mockEvents[0], seatsAvailable: 24 } },
            { status: 200 },
          );
        },
      ),
      http.delete(`${API_BASE_URL}/events/${mockEvents[0].id}`, () => {
        return HttpResponse.json({ message: 'Event deleted' }, { status: 200 });
      }),
    );

    const created = await createEvent({
      eventCode: 'EVT-NEW',
      name: 'New Event',
      venue: 'Venue',
      category: 'concert',
      dateTime: '2027-06-01T19:00:00.000Z',
      ticketPrice: 25,
      seatsAvailable: 50,
    });
    expect(created).toEqual(mockEvents[0]);
    expect(createdBody).toMatchObject({ eventCode: 'EVT-NEW' });

    const updated = await updateEvent(mockEvents[0].id, {
      name: 'Updated Name',
    });
    expect(updated.name).toBe('Updated Name');
    expect(updatedBody).toEqual({ name: 'Updated Name' });

    const withSeats = await addEventSeats(mockEvents[0].id, { seats: 10 });
    expect(withSeats.seatsAvailable).toBe(24);
    expect(addedBody).toEqual({ seats: 10 });

    const deleted = await deleteEvent(mockEvents[0].id);
    expect(deleted).toEqual({ message: 'Event deleted' });
  });
});
