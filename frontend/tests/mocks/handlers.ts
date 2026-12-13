import { http, HttpResponse } from 'msw';
import type { AuthResponse } from '../../src/types/auth.types';
import type { PublicBookingWithEvent } from '../../src/types/booking.types';
import type { PublicEvent } from '../../src/types/event.types';

export const API_BASE_URL = 'http://localhost:3000/api';

export const mockEvents: PublicEvent[] = [
  {
    id: '11111111-1111-4111-8111-111111111111',
    eventCode: 'EVT-2026-001',
    name: 'Golden Hour Festival',
    description:
      'An open-air sunset concert featuring live indie and acoustic sets overlooking the skyline.',
    imageUrl: null,
    venue: 'Rooftop, New York',
    category: 'concert',
    dateTime: '2027-05-16T21:00:00.000Z',
    ticketPrice: '24.00',
    seatsAvailable: 14,
  },
];

export const mockBookings: PublicBookingWithEvent[] = [
  {
    id: '22222222-2222-4222-8222-222222222222',
    userId: '33333333-3333-4333-8333-333333333333',
    eventId: mockEvents[0].id,
    tickets: 2,
    totalPrice: '48.00',
    bookedAt: '2026-12-12T10:00:00.000Z',
    status: 'confirmed',
    event: {
      id: mockEvents[0].id,
      eventCode: mockEvents[0].eventCode,
      name: mockEvents[0].name,
      venue: mockEvents[0].venue,
      category: mockEvents[0].category,
      dateTime: mockEvents[0].dateTime,
      ticketPrice: mockEvents[0].ticketPrice,
      imageUrl: mockEvents[0].imageUrl,
    },
  },
];

export const mockAuthResponse: AuthResponse = {
  user: {
    id: '33333333-3333-4333-8333-333333333333',
    name: 'Alex Harry',
    email: 'alex@example.com',
    role: 'user',
  },
  token: 'mock-jwt-token',
};

export const handlers = [
  http.post(`${API_BASE_URL}/auth/login`, () => {
    return HttpResponse.json(mockAuthResponse, { status: 200 });
  }),
  http.post(`${API_BASE_URL}/auth/register`, () => {
    return HttpResponse.json(mockAuthResponse, { status: 201 });
  }),
  http.get(`${API_BASE_URL}/events`, () => {
    return HttpResponse.json({ events: mockEvents }, { status: 200 });
  }),
  http.get(`${API_BASE_URL}/events/:id`, ({ params }) => {
    const found = mockEvents.find((event) => event.id === params.id);
    if (!found) {
      return HttpResponse.json({ error: 'Event not found' }, { status: 404 });
    }
    return HttpResponse.json({ event: found }, { status: 200 });
  }),
  http.post(`${API_BASE_URL}/uploads/events`, () => {
    return HttpResponse.json(
      { imageUrl: '/uploads/events/mock-event.png' },
      { status: 201 },
    );
  }),
  http.get(`${API_BASE_URL}/bookings/me`, () => {
    return HttpResponse.json({ bookings: mockBookings }, { status: 200 });
  }),
];
