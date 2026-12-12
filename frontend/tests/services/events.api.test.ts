import { http, HttpResponse } from 'msw';
import { describe, expect, it } from 'vitest';
import {
  fetchEventById,
  fetchEvents,
  searchEvents,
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
});
