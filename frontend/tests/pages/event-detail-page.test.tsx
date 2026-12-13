import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { http, HttpResponse } from 'msw';
import { Link, Route, Routes } from 'react-router-dom';
import { beforeEach, describe, expect, it } from 'vitest';
import App from '../../src/App';
import { EventDetailPage } from '../../src/pages/EventDetailPage';
import { setStoredAuth } from '../../src/services/auth-storage';
import type { PublicEvent } from '../../src/types/event.types';
import { API_BASE_URL } from '../mocks/handlers';
import { server } from '../mocks/server';
import { renderWithProviders } from '../test-utils';

const upcomingEvent: PublicEvent = {
  id: '11111111-1111-4111-8111-111111111111',
  eventCode: 'EVT-2026-001',
  name: 'Golden Hour Festival',
  description:
    'An open-air sunset concert featuring live indie and acoustic sets overlooking the skyline.',
  imageUrl: '/uploads/events/golden-hour.png',
  venue: 'Rooftop, New York',
  category: 'concert',
  dateTime: '2027-05-16T21:00:00.000Z',
  ticketPrice: '24.00',
  seatsAvailable: 14,
};

function renderEventDetailRoute(eventId = upcomingEvent.id) {
  return renderWithProviders(
    <Routes>
      <Route path="/events/:id" element={<EventDetailPage />} />
      <Route path="/events" element={<div>Events Dashboard</div>} />
      <Route path="/bookings" element={<div>My Bookings</div>} />
    </Routes>,
    { initialEntries: [`/events/${eventId}`] },
  );
}

describe('EventDetailPage', () => {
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

  it('fetches and renders hero image, back link, pills, title, description, and 4 metadata bento tiles', async () => {
    server.use(
      http.get(`${API_BASE_URL}/events/${upcomingEvent.id}`, () =>
        HttpResponse.json({ event: upcomingEvent }),
      ),
    );

    renderWithProviders(<App />, {
      initialEntries: [`/events/${upcomingEvent.id}`],
    });

    expect(
      await screen.findByRole('heading', {
        level: 1,
        name: 'Golden Hour Festival',
      }),
    ).toBeInTheDocument();

    const heroImg = screen.getByRole('img', { name: 'Golden Hour Festival' });
    expect(heroImg).toHaveAttribute(
      'src',
      'http://localhost:3000/uploads/events/golden-hour.png',
    );
    expect(heroImg.className).not.toContain('rounded-');
    expect(heroImg.parentElement?.className ?? '').toContain('rounded-none');
    expect(heroImg.parentElement?.className ?? '').not.toContain('rounded-3xl');
    expect(heroImg.parentElement?.className ?? '').toContain('-mx-4');

    expect(
      screen.getByRole('link', { name: /back to events/i }),
    ).toHaveAttribute('href', '/events');

    expect(screen.getByText('concert')).toBeInTheDocument();
    expect(screen.getByText('EVT-2026-001')).toBeInTheDocument();
    expect(
      screen.getAllByText('Rooftop, New York').length,
    ).toBeGreaterThanOrEqual(1);

    expect(
      screen.getByText(
        'An open-air sunset concert featuring live indie and acoustic sets overlooking the skyline.',
      ),
    ).toBeInTheDocument();

    expect(screen.getByText('Date')).toBeInTheDocument();
    expect(screen.getByText('Time')).toBeInTheDocument();
    expect(screen.getByText('Venue')).toBeInTheDocument();
    expect(screen.getByText('Seats Left')).toBeInTheDocument();
    expect(screen.getByText('14')).toBeInTheDocument();

    const bookCta = screen.getByRole('button', { name: /book now/i });
    expect(bookCta.className).toContain('bg-prestiva-cta');
    const asideClasses = (bookCta.closest('aside')?.className ?? '').split(
      /\s+/,
    );
    expect(asideClasses).toContain('bg-card');
    expect(asideClasses).toContain('bg-prestiva-card');
    expect(asideClasses).not.toContain('bg-prestiva-card/95');
    expect(asideClasses).not.toContain('backdrop-blur');
  });

  it('renders fallback description copy and category artwork when description and imageUrl are null', async () => {
    const nullFieldsEvent: PublicEvent = {
      ...upcomingEvent,
      description: null,
      imageUrl: null,
    };

    server.use(
      http.get(`${API_BASE_URL}/events/${nullFieldsEvent.id}`, () =>
        HttpResponse.json({ event: nullFieldsEvent }),
      ),
    );

    renderEventDetailRoute(nullFieldsEvent.id);

    await screen.findByRole('heading', {
      level: 1,
      name: 'Golden Hour Festival',
    });

    expect(
      screen.getByRole('img', { name: 'Golden Hour Festival' }),
    ).toHaveAttribute('src', '/images/categories/concert.svg');

    expect(
      screen.getByText(
        'Join us at Rooftop, New York for Golden Hour Festival, a curated concert experience.',
      ),
    ).toBeInTheDocument();
  });

  it('updates stepper count (01 -> 02), enforces 1 <= tickets <= seatsAvailable, and updates live totals', async () => {
    const user = userEvent.setup();
    const limitedEvent: PublicEvent = {
      ...upcomingEvent,
      seatsAvailable: 2,
    };

    server.use(
      http.get(`${API_BASE_URL}/events/${limitedEvent.id}`, () =>
        HttpResponse.json({ event: limitedEvent }),
      ),
    );

    renderEventDetailRoute(limitedEvent.id);

    await screen.findByRole('heading', {
      level: 1,
      name: 'Golden Hour Festival',
    });

    const decreaseBtn = screen.getByRole('button', {
      name: /decrease tickets/i,
    });
    const increaseBtn = screen.getByRole('button', {
      name: /increase tickets/i,
    });

    expect(screen.getByTestId('ticket-count')).toHaveTextContent('01');
    expect(decreaseBtn).toBeDisabled();
    expect(increaseBtn).toBeEnabled();
    expect(screen.getByText('Ticket x 1')).toBeInTheDocument();
    expect(
      screen.getByRole('button', { name: 'Book Now - ₹24.00' }),
    ).toBeEnabled();

    await user.click(increaseBtn);

    expect(screen.getByTestId('ticket-count')).toHaveTextContent('02');
    expect(decreaseBtn).toBeEnabled();
    expect(increaseBtn).toBeDisabled();
    expect(screen.getByText('Ticket x 2')).toBeInTheDocument();
    expect(screen.getByTestId('booking-total-amount')).toHaveTextContent(
      '₹48.00',
    );
    expect(
      screen.getByRole('button', { name: 'Book Now - ₹48.00' }),
    ).toBeEnabled();

    await user.click(decreaseBtn);

    expect(screen.getByTestId('ticket-count')).toHaveTextContent('01');
    expect(decreaseBtn).toBeDisabled();
    expect(increaseBtn).toBeEnabled();
    expect(
      screen.getByRole('button', { name: 'Book Now - ₹24.00' }),
    ).toBeEnabled();
  });

  it('submits POST /api/events/:id/book, disables CTA while submitting, shows confirmation modal with ticket link, and refreshes seat count', async () => {
    const user = userEvent.setup();
    let currentSeats = 14;
    let postedTickets: number | undefined;
    let releaseBooking!: () => void;
    const bookingGate = new Promise<void>((resolve) => {
      releaseBooking = resolve;
    });

    server.use(
      http.get(`${API_BASE_URL}/events/${upcomingEvent.id}`, () =>
        HttpResponse.json({
          event: { ...upcomingEvent, seatsAvailable: currentSeats },
        }),
      ),
      http.post(
        `${API_BASE_URL}/events/${upcomingEvent.id}/book`,
        async ({ request }) => {
          const body = (await request.json()) as { tickets: number };
          postedTickets = body.tickets;
          await bookingGate;
          currentSeats -= body.tickets;
          return HttpResponse.json(
            {
              booking: {
                id: 'b-new-1',
                userId: 'u1',
                eventId: upcomingEvent.id,
                tickets: body.tickets,
                totalPrice: '48.00',
                bookedAt: '2026-12-12T18:00:00.000Z',
                status: 'confirmed',
              },
            },
            { status: 201 },
          );
        },
      ),
    );

    renderEventDetailRoute(upcomingEvent.id);

    await screen.findByRole('heading', {
      level: 1,
      name: 'Golden Hour Festival',
    });

    await user.click(screen.getByRole('button', { name: /increase tickets/i }));

    const bookBtn = screen.getByRole('button', { name: 'Book Now - ₹48.00' });
    await user.click(bookBtn);

    await waitFor(() => expect(bookBtn).toBeDisabled());
    expect(postedTickets).toBe(2);

    releaseBooking();

    const confirmedDialog = await screen.findByRole('dialog');
    expect(
      within(confirmedDialog).getByRole('heading', {
        name: /booking confirmed!/i,
      }),
    ).toBeInTheDocument();
    expect(
      within(confirmedDialog).getByTestId('booking-confetti'),
    ).toBeInTheDocument();
    expect(
      within(confirmedDialog).getByRole('link', { name: /view ticket/i }),
    ).toHaveAttribute('href', '/bookings?booking=b-new-1');

    await waitFor(() => {
      expect(screen.getByText('12')).toBeInTheDocument();
    });
  });

  it('disables CTA as Sold Out and disables stepper buttons when seatsAvailable is 0', async () => {
    const soldOutEvent: PublicEvent = {
      ...upcomingEvent,
      seatsAvailable: 0,
    };

    server.use(
      http.get(`${API_BASE_URL}/events/${soldOutEvent.id}`, () =>
        HttpResponse.json({ event: soldOutEvent }),
      ),
    );

    renderEventDetailRoute(soldOutEvent.id);

    await screen.findByRole('heading', {
      level: 1,
      name: 'Golden Hour Festival',
    });

    expect(screen.getByRole('button', { name: /sold out/i })).toBeDisabled();
    const soldOutStamps = screen.getAllByRole('img', {
      name: /sold out stamp/i,
    });
    expect(soldOutStamps).toHaveLength(2);
    const [mobileHeroStamp, desktopAsideStamp] = soldOutStamps;
    expect(mobileHeroStamp).toHaveAttribute(
      'src',
      '/images/sold-out-stamp.webp',
    );
    expect(mobileHeroStamp.parentElement?.className ?? '').toContain(
      'lg:hidden',
    );
    expect(mobileHeroStamp.parentElement?.className ?? '').toContain(
      'bottom-0',
    );
    expect(mobileHeroStamp.parentElement?.className ?? '').toContain(
      'translate-y-[20%]',
    );
    expect(mobileHeroStamp.closest('aside')).toBeNull();

    expect(desktopAsideStamp).toHaveAttribute(
      'src',
      '/images/sold-out-stamp.webp',
    );
    expect(desktopAsideStamp.className).toContain('lg:h-56');
    const detailStampWrapperClass =
      desktopAsideStamp.parentElement?.className ?? '';
    expect(detailStampWrapperClass).toContain('hidden');
    expect(detailStampWrapperClass).toContain('lg:block');
    expect(detailStampWrapperClass).toContain('top-0');
    expect(detailStampWrapperClass).toContain('-translate-y-2/3');
    expect(detailStampWrapperClass).toContain('right-3');
    expect(desktopAsideStamp.closest('aside')).not.toBeNull();
    expect(
      screen.getByRole('button', { name: /decrease tickets/i }),
    ).toBeDisabled();
    expect(
      screen.getByRole('button', { name: /increase tickets/i }),
    ).toBeDisabled();
  });

  it('shows Sold Out CTA when seatsAvailable is negative', async () => {
    const negativeSeatsEvent: PublicEvent = {
      ...upcomingEvent,
      seatsAvailable: -1,
    };

    server.use(
      http.get(`${API_BASE_URL}/events/${negativeSeatsEvent.id}`, () =>
        HttpResponse.json({ event: negativeSeatsEvent }),
      ),
    );

    renderEventDetailRoute(negativeSeatsEvent.id);

    await screen.findByRole('heading', {
      level: 1,
      name: 'Golden Hour Festival',
    });

    expect(screen.getByRole('button', { name: /sold out/i })).toBeDisabled();
    const negativeStamps = screen.getAllByRole('img', {
      name: /sold out stamp/i,
    });
    expect(negativeStamps).toHaveLength(2);
    negativeStamps.forEach((stamp) => {
      expect(stamp).toHaveAttribute('src', '/images/sold-out-stamp.webp');
    });
  });

  it('disables CTA as Event Started and disables stepper buttons for past events', async () => {
    const pastEvent: PublicEvent = {
      ...upcomingEvent,
      dateTime: '2020-01-01T19:00:00.000Z',
      seatsAvailable: 10,
    };

    server.use(
      http.get(`${API_BASE_URL}/events/${pastEvent.id}`, () =>
        HttpResponse.json({ event: pastEvent }),
      ),
    );

    renderEventDetailRoute(pastEvent.id);

    await screen.findByRole('heading', {
      level: 1,
      name: 'Golden Hour Festival',
    });

    expect(
      screen.getByRole('button', { name: /event started/i }),
    ).toBeDisabled();
    const startedStamps = screen.getAllByText('Event Started', {
      selector: 'span',
    });
    expect(startedStamps).toHaveLength(2);
    expect(startedStamps[0].parentElement?.className ?? '').toContain(
      'lg:hidden',
    );
    expect(startedStamps[0].parentElement?.className ?? '').toContain(
      'translate-y-[20%]',
    );
    expect(startedStamps[1].closest('aside')).not.toBeNull();
    expect(startedStamps[1].parentElement?.className ?? '').toContain(
      '-translate-y-2/3',
    );
    expect(
      screen.getByRole('button', { name: /decrease tickets/i }),
    ).toBeDisabled();
    expect(
      screen.getByRole('button', { name: /increase tickets/i }),
    ).toBeDisabled();
  });

  it('renders ErrorAlert on 404 fetch failure without crashing', async () => {
    server.use(
      http.get(`${API_BASE_URL}/events/missing-id`, () =>
        HttpResponse.json({ error: 'Event not found' }, { status: 404 }),
      ),
    );

    renderEventDetailRoute('missing-id');

    expect(await screen.findByRole('alert')).toHaveTextContent(
      'Event not found',
    );
    expect(
      screen.getByRole('link', { name: /back to events/i }),
    ).toHaveAttribute('href', '/events');
  });

  it('renders ErrorAlert on 409 booking conflict without crashing', async () => {
    const user = userEvent.setup();

    server.use(
      http.get(`${API_BASE_URL}/events/${upcomingEvent.id}`, () =>
        HttpResponse.json({ event: upcomingEvent }),
      ),
      http.post(`${API_BASE_URL}/events/${upcomingEvent.id}/book`, () =>
        HttpResponse.json(
          { error: 'Not enough seats available' },
          { status: 409 },
        ),
      ),
    );

    renderEventDetailRoute(upcomingEvent.id);

    await screen.findByRole('heading', {
      level: 1,
      name: 'Golden Hour Festival',
    });

    await user.click(screen.getByRole('button', { name: 'Book Now - ₹24.00' }));

    expect(await screen.findByRole('alert')).toHaveTextContent(
      'Not enough seats available',
    );
    expect(
      screen.getByRole('button', { name: 'Book Now - ₹24.00' }),
    ).toBeEnabled();
  });

  it('clears prior booking error when navigating to a different eventId', async () => {
    const user = userEvent.setup();
    const secondEvent: PublicEvent = {
      ...upcomingEvent,
      id: '22222222-2222-4222-8222-222222222222',
      eventCode: 'EVT-2026-002',
      name: 'Midnight Jazz Session',
    };

    server.use(
      http.get(`${API_BASE_URL}/events/${upcomingEvent.id}`, () =>
        HttpResponse.json({ event: upcomingEvent }),
      ),
      http.get(`${API_BASE_URL}/events/${secondEvent.id}`, () =>
        HttpResponse.json({ event: secondEvent }),
      ),
      http.post(`${API_BASE_URL}/events/${upcomingEvent.id}/book`, () =>
        HttpResponse.json(
          { error: 'Not enough seats available' },
          { status: 409 },
        ),
      ),
    );

    renderWithProviders(
      <>
        <Link to={`/events/${secondEvent.id}`}>Go to second event</Link>
        <Routes>
          <Route path="/events/:id" element={<EventDetailPage />} />
        </Routes>
      </>,
      { initialEntries: [`/events/${upcomingEvent.id}`] },
    );

    await screen.findByRole('heading', {
      level: 1,
      name: 'Golden Hour Festival',
    });

    await user.click(screen.getByRole('button', { name: 'Book Now - ₹24.00' }));
    expect(await screen.findByRole('alert')).toHaveTextContent(
      'Not enough seats available',
    );

    await user.click(screen.getByRole('link', { name: 'Go to second event' }));

    await screen.findByRole('heading', {
      level: 1,
      name: 'Midnight Jazz Session',
    });
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
  });
});
