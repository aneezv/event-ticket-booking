import { fireEvent, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { http, HttpResponse } from 'msw';
import { Route, Routes, useParams } from 'react-router-dom';
import { beforeEach, describe, expect, it } from 'vitest';
import App from '../../src/App';
import { EventsDashboardPage } from '../../src/pages/EventsDashboardPage';
import { setStoredAuth } from '../../src/services/auth-storage';
import type { PublicEvent } from '../../src/types/event.types';
import { API_BASE_URL } from '../mocks/handlers';
import { server } from '../mocks/server';
import { renderWithProviders } from '../test-utils';

const sampleEvents: PublicEvent[] = [
  {
    id: '11111111-1111-4111-8111-111111111111',
    eventCode: 'EVT-UP-1',
    name: 'Golden Hour Festival',
    description: null,
    imageUrl: null,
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
    description: null,
    imageUrl: null,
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
    description: null,
    imageUrl: null,
    venue: 'Grand Hall',
    category: 'theatre',
    dateTime: '2020-01-01T19:00:00.000Z',
    ticketPrice: '35.00',
    seatsAvailable: 10,
  },
];

function EventDetailStub() {
  const { id } = useParams<{ id: string }>();
  return <div data-testid="event-detail-route">{`Event Detail: ${id}`}</div>;
}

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

  it('renders All Events photo-first grid with status indicators and detail links to /events/:id', async () => {
    server.use(
      http.get(`${API_BASE_URL}/events`, () =>
        HttpResponse.json({ events: sampleEvents }),
      ),
    );

    renderWithProviders(<App />, { initialEntries: ['/events'] });

    expect(
      screen.getByRole('heading', { name: /events dashboard/i }),
    ).toBeInTheDocument();

    expect(await screen.findByText('Golden Hour Festival')).toBeInTheDocument();
    expect(screen.getByText('Sold Out Tech Expo')).toBeInTheDocument();
    expect(screen.getByText('Yesterday Theatre')).toBeInTheDocument();

    expect(
      screen.getByRole('heading', { level: 2, name: /all events/i }),
    ).toBeInTheDocument();
    expect(screen.getByText('14 seats left')).toBeInTheDocument();
    expect(screen.getByText('Sold Out')).toBeInTheDocument();
    expect(screen.getByText('Event Started')).toBeInTheDocument();

    expect(
      screen.getByRole('img', { name: 'Golden Hour Festival' }),
    ).toHaveAttribute('src', '/images/categories/concert.svg');
    expect(
      screen.getByRole('link', {
        name: /view details for golden hour festival/i,
      }),
    ).toHaveAttribute('href', `/events/${sampleEvents[0].id}`);
    expect(
      screen.queryByRole('button', { name: /^book$/i }),
    ).not.toBeInTheDocument();
  });

  it('syncs CategoryBrowser, EventFiltersBar, and ?name= search param into GET /events/search', async () => {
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
        const filtered = sampleEvents.filter((e) => {
          const matchesCategory = capturedCategory
            ? e.category === capturedCategory
            : true;
          const matchesName = capturedName
            ? e.name.toLowerCase().includes(capturedName.toLowerCase())
            : true;
          return matchesCategory && matchesName;
        });
        return HttpResponse.json({ events: filtered });
      }),
    );

    renderWithProviders(<App />, { initialEntries: ['/events'] });

    await screen.findByText('Golden Hour Festival');

    const browseAllBtn = screen.getByRole('button', { name: /browse all/i });
    expect(browseAllBtn).toBeInTheDocument();
    expect(browseAllBtn).toHaveAttribute('aria-pressed', 'true');

    await user.click(screen.getByRole('button', { name: /concerts/i }));
    await waitFor(() => expect(capturedCategory).toBe('concert'));
    expect(browseAllBtn).toHaveAttribute('aria-pressed', 'false');
    expect(screen.queryByText('Sold Out Tech Expo')).not.toBeInTheDocument();

    await user.type(screen.getByLabelText(/event name/i), 'Golden');
    await waitFor(() => expect(capturedName).toBe('Golden'));
    expect(
      screen.getByRole('searchbox', { name: /search events/i }),
    ).toHaveValue('Golden');

    await user.click(screen.getByRole('button', { name: /reset filters/i }));
    expect(await screen.findByText('Sold Out Tech Expo')).toBeInTheDocument();
    expect(screen.getByLabelText(/event name/i)).toHaveValue('');
    expect(
      screen.getByRole('searchbox', { name: /search events/i }),
    ).toHaveValue('');
  });

  it('initializes name filter from ?name= URL query param and stays synced with top search bar', async () => {
    const user = userEvent.setup();
    let capturedName = '';

    server.use(
      http.get(`${API_BASE_URL}/events`, () =>
        HttpResponse.json({ events: sampleEvents }),
      ),
      http.get(`${API_BASE_URL}/events/search`, ({ request }) => {
        const url = new URL(request.url);
        capturedName = url.searchParams.get('name') ?? '';
        return HttpResponse.json({
          events: sampleEvents.filter((e) =>
            e.name.toLowerCase().includes(capturedName.toLowerCase()),
          ),
        });
      }),
    );

    renderWithProviders(<App />, {
      initialEntries: ['/events?name=Golden'],
    });

    await waitFor(() => expect(capturedName).toBe('Golden'));
    expect(screen.getByLabelText(/event name/i)).toHaveValue('Golden');
    expect(await screen.findByText('Golden Hour Festival')).toBeInTheDocument();
    expect(screen.queryByText('Sold Out Tech Expo')).not.toBeInTheDocument();

    const topSearch = screen.getByRole('searchbox', { name: /search events/i });
    await user.clear(topSearch);
    await user.type(topSearch, 'Theatre');

    await waitFor(() => expect(capturedName).toBe('Theatre'));
    expect(screen.getByLabelText(/event name/i)).toHaveValue('Theatre');
    expect(await screen.findByText('Yesterday Theatre')).toBeInTheDocument();
  });

  it('navigates cleanly to /events/:id when clicking an event card detail arrow link', async () => {
    const user = userEvent.setup();

    server.use(
      http.get(`${API_BASE_URL}/events`, () =>
        HttpResponse.json({ events: [sampleEvents[0]] }),
      ),
    );

    renderWithProviders(
      <Routes>
        <Route path="/events" element={<EventsDashboardPage />} />
        <Route path="/events/:id" element={<EventDetailStub />} />
      </Routes>,
      { initialEntries: ['/events'] },
    );

    await screen.findByText('Golden Hour Festival');

    await user.click(
      screen.getByRole('link', {
        name: /view details for golden hour festival/i,
      }),
    );

    expect(await screen.findByTestId('event-detail-route')).toHaveTextContent(
      `Event Detail: ${sampleEvents[0].id}`,
    );
  });

  it('renders ErrorAlert without empty state text when events query returns 500', async () => {
    server.use(
      http.get(`${API_BASE_URL}/events`, () =>
        HttpResponse.json({ error: 'Failed to load events' }, { status: 500 }),
      ),
    );

    renderWithProviders(<App />, { initialEntries: ['/events'] });

    expect(await screen.findByRole('alert')).toHaveTextContent(
      'Failed to load events',
    );
    expect(
      screen.queryByText(/no events match your current filters/i),
    ).not.toBeInTheDocument();
  });

  it('sends end-of-day UTC endDate along with venue and price filters to GET /events/search', async () => {
    const user = userEvent.setup();
    let capturedEndDate = '';
    let capturedVenue = '';
    let capturedMinPrice = '';
    let capturedMaxPrice = '';

    server.use(
      http.get(`${API_BASE_URL}/events`, () =>
        HttpResponse.json({ events: sampleEvents }),
      ),
      http.get(`${API_BASE_URL}/events/search`, ({ request }) => {
        const url = new URL(request.url);
        capturedEndDate = url.searchParams.get('endDate') ?? '';
        capturedVenue = url.searchParams.get('venue') ?? '';
        capturedMinPrice = url.searchParams.get('minPrice') ?? '';
        capturedMaxPrice = url.searchParams.get('maxPrice') ?? '';
        return HttpResponse.json({ events: [sampleEvents[0]] });
      }),
    );

    renderWithProviders(<App />, { initialEntries: ['/events'] });

    await screen.findByText('Golden Hour Festival');

    await user.type(screen.getByLabelText(/venue/i), 'New York');
    await user.type(screen.getByLabelText(/min price/i), '10');
    await user.type(screen.getByLabelText(/max price/i), '60');
    fireEvent.change(screen.getByLabelText(/to date/i), {
      target: { value: '2027-05-16' },
    });

    await waitFor(() => {
      expect(capturedEndDate).toBe('2027-05-16T23:59:59.999Z');
      expect(capturedVenue).toBe('New York');
      expect(capturedMinPrice).toBe('10');
      expect(capturedMaxPrice).toBe('60');
    });
  });
});
