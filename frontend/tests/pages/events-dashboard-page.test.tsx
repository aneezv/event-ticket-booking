import { screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { http, HttpResponse } from 'msw';
import { beforeEach, describe, expect, it } from 'vitest';
import App from '../../src/App';
import { setStoredAuth } from '../../src/services/auth-storage';
import type { PublicEvent } from '../../src/types/event.types';
import { API_BASE_URL, mockBookings } from '../mocks/handlers';
import { server } from '../mocks/server';
import { renderWithProviders } from '../test-utils';

const sampleEvents: PublicEvent[] = [
  {
    id: '11111111-1111-4111-8111-111111111111',
    eventCode: 'EVT-UP-1',
    name: 'Golden Hour Festival',
    venue: 'Rooftop, New York',
    category: 'concert',
    dateTime: '2027-05-16T21:00:00.000Z',
    ticketPrice: '24.00',
    seatsAvailable: 14,
  },
  {
    id: '22222222-2222-4222-8222-222222222222',
    eventCode: 'EVT-SOLD-2',
    name: 'Sold Out Tech Expo',
    venue: 'Convention Center',
    category: 'conference',
    dateTime: '2027-06-01T10:00:00.000Z',
    ticketPrice: '50.00',
    seatsAvailable: 0,
  },
  {
    id: '33333333-3333-4333-8333-333333333333',
    eventCode: 'EVT-PAST-3',
    name: 'Yesterday Theatre',
    venue: 'Grand Hall',
    category: 'theatre',
    dateTime: '2020-01-01T19:00:00.000Z',
    ticketPrice: '35.00',
    seatsAvailable: 10,
  },
];

describe('EventsDashboardPage', () => {
  beforeEach(() => {
    setStoredAuth({
      token: 'user-jwt',
      user: {
        id: 'u1',
        name: 'Alex Harry',
        email: 'alex@example.com',
        role: 'user',
      },
    });
  });

  it('renders events and disables Book buttons on sold-out and past events', async () => {
    server.use(
      http.get(`${API_BASE_URL}/events`, () =>
        HttpResponse.json({ events: sampleEvents }),
      ),
    );

    renderWithProviders(<App />, { initialEntries: ['/events'] });

    expect(
      screen.getByRole('heading', { name: /events dashboard/i }),
    ).toBeInTheDocument();

    expect(
      await screen.findByText('Golden Hour Festival'),
    ).toBeInTheDocument();
    expect(screen.getByText('Sold Out Tech Expo')).toBeInTheDocument();
    expect(screen.getByText('Yesterday Theatre')).toBeInTheDocument();

    const bookButtons = screen.getAllByRole('button', { name: /^book$/i });
    expect(bookButtons[0]).toBeEnabled();
    expect(bookButtons[1]).toBeDisabled();
    expect(bookButtons[2]).toBeDisabled();
  });

  it('filters events via CategoryBrowser and search inputs using GET /events/search', async () => {
    const user = userEvent.setup();
    let capturedCategory = '';
    let capturedName = '';

    server.use(
      http.get(`${API_BASE_URL}/events`, () =>
        HttpResponse.json({ events: sampleEvents }),
      ),
      http.get(`${API_BASE_URL}/events/search`, ({ request }) => {
        const url = new URL(request.url);
        capturedCategory = url.searchParams.get('category') ?? '';
        capturedName = url.searchParams.get('name') ?? '';
        const filtered = sampleEvents.filter((e) =>
          capturedCategory ? e.category === capturedCategory : true,
        );
        return HttpResponse.json({ events: filtered });
      }),
    );

    renderWithProviders(<App />, { initialEntries: ['/events'] });

    await screen.findByText('Golden Hour Festival');
    await user.click(screen.getByRole('button', { name: /concerts/i }));

    await waitFor(() => expect(capturedCategory).toBe('concert'));
    expect(screen.queryByText('Sold Out Tech Expo')).not.toBeInTheDocument();

    await user.type(screen.getByLabelText(/event name/i), 'Golden');
    await waitFor(() => expect(capturedName).toBe('Golden'));

    await user.click(screen.getByRole('button', { name: /reset filters/i }));
    expect(await screen.findByText('Sold Out Tech Expo')).toBeInTheDocument();
  });

  it('opens booking modal, submits POST /events/:id/book, shows confirmation, and refreshes events', async () => {
    const user = userEvent.setup();
    let available = 14;
    let bookedTickets = 0;

    server.use(
      http.get(`${API_BASE_URL}/events`, () =>
        HttpResponse.json({
          events: [{ ...sampleEvents[0], seatsAvailable: available }],
        }),
      ),
      http.post(
        `${API_BASE_URL}/events/${sampleEvents[0].id}/book`,
        async ({ request }) => {
          const body = (await request.json()) as { tickets: number };
          bookedTickets = body.tickets;
          available -= body.tickets;
          return HttpResponse.json(
            {
              booking: {
                ...mockBookings[0],
                tickets: body.tickets,
                totalPrice: '48.00',
              },
            },
            { status: 201 },
          );
        },
      ),
    );

    renderWithProviders(<App />, { initialEntries: ['/events'] });

    await screen.findByText('Golden Hour Festival');
    await user.click(screen.getByRole('button', { name: /^book$/i }));

    expect(screen.getByRole('dialog')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: /increase tickets/i }));
    await user.click(screen.getByRole('button', { name: /book now/i }));

    expect(bookedTickets).toBe(2);
    await waitFor(() => {
      expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    });
    expect(
      await screen.findByText(/booked 2 ticket\(s\) for golden hour festival/i),
    ).toBeInTheDocument();
    expect(await screen.findByText('12 seats left')).toBeInTheDocument();
  });

  it('keeps booking modal open and renders server 409 error inline on failure', async () => {
    const user = userEvent.setup();

    server.use(
      http.get(`${API_BASE_URL}/events`, () =>
        HttpResponse.json({ events: [sampleEvents[0]] }),
      ),
      http.post(`${API_BASE_URL}/events/${sampleEvents[0].id}/book`, () =>
        HttpResponse.json(
          { error: 'Not enough seats available' },
          { status: 409 },
        ),
      ),
    );

    renderWithProviders(<App />, { initialEntries: ['/events'] });

    await screen.findByText('Golden Hour Festival');
    await user.click(screen.getByRole('button', { name: /^book$/i }));
    await user.click(screen.getByRole('button', { name: /book now/i }));

    expect(await screen.findByRole('alert')).toHaveTextContent(
      'Not enough seats available',
    );
    expect(screen.getByRole('dialog')).toBeInTheDocument();
  });
});
