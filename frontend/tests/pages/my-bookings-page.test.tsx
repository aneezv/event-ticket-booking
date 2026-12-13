import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { http, HttpResponse } from 'msw';
import { beforeEach, describe, expect, it } from 'vitest';
import App from '../../src/App';
import { setStoredAuth } from '../../src/services/auth-storage';
import type { PublicBookingWithEvent } from '../../src/types/booking.types';
import { formatEventDateTime } from '../../src/utils/event-helpers';
import { API_BASE_URL } from '../mocks/handlers';
import { server } from '../mocks/server';
import { renderWithProviders } from '../test-utils';

const sampleBookings: PublicBookingWithEvent[] = [
  {
    id: 'b-upcoming',
    userId: 'u1',
    eventId: 'e1',
    tickets: 2,
    totalPrice: '48.00',
    bookedAt: '2026-12-12T10:00:00.000Z',
    status: 'confirmed',
    event: {
      id: 'e1',
      eventCode: 'EVT-UP-1',
      name: 'Golden Hour Festival',
      venue: 'Rooftop, New York',
      category: 'concert',
      dateTime: '2027-05-16T21:00:00.000Z',
      ticketPrice: '24.00',
      imageUrl: '/uploads/events/golden-hour.png',
    },
  },
  {
    id: 'b-cancelled',
    userId: 'u1',
    eventId: 'e2',
    tickets: 1,
    totalPrice: '30.00',
    bookedAt: '2026-12-11T10:00:00.000Z',
    status: 'cancelled',
    event: {
      id: 'e2',
      eventCode: 'EVT-CAN-2',
      name: 'Spring Design Summit',
      venue: 'Hall B',
      category: 'conference',
      dateTime: '2027-07-01T14:00:00.000Z',
      ticketPrice: '30.00',
      imageUrl: null,
    },
  },
  {
    id: 'b-past',
    userId: 'u1',
    eventId: 'e3',
    tickets: 3,
    totalPrice: '90.00',
    bookedAt: '2019-12-01T10:00:00.000Z',
    status: 'confirmed',
    event: {
      id: 'e3',
      eventCode: 'EVT-PAST-3',
      name: 'Past Symphony Night',
      venue: 'Civic Theatre',
      category: 'theatre',
      dateTime: '2020-01-01T19:00:00.000Z',
      ticketPrice: '30.00',
      imageUrl: null,
    },
  },
];

describe('MyBookingsPage', () => {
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

  it('shows empty state with link to Events when user has no bookings', async () => {
    server.use(
      http.get(`${API_BASE_URL}/bookings/me`, () =>
        HttpResponse.json({ bookings: [] }),
      ),
    );

    renderWithProviders(<App />, { initialEntries: ['/bookings'] });

    expect(
      screen.getByRole('heading', { name: /my bookings/i }),
    ).toBeInTheDocument();
    expect(
      await screen.findByText(/you have no bookings yet/i),
    ).toBeInTheDocument();
    expect(
      screen.getByRole('link', { name: /browse events/i }),
    ).toHaveAttribute('href', '/events');
  });

  it('renders booking cards with View buttons, stamps, and no Cancel or event ID pills on cards', async () => {
    server.use(
      http.get(`${API_BASE_URL}/bookings/me`, () =>
        HttpResponse.json({ bookings: sampleBookings }),
      ),
    );

    renderWithProviders(<App />, { initialEntries: ['/bookings'] });

    const heading = screen.getByRole('heading', { name: /my bookings/i });
    expect(heading.closest('div.sticky')).toBeNull();

    expect(await screen.findByText('Golden Hour Festival')).toBeInTheDocument();
    expect(screen.getByText('Spring Design Summit')).toBeInTheDocument();
    expect(screen.getByText('Past Symphony Night')).toBeInTheDocument();

    const upcomingDateNode = screen.getByText(
      formatEventDateTime(sampleBookings[0].event.dateTime),
    );
    const dateContainer = upcomingDateNode.closest('p, div');
    expect(dateContainer?.className ?? '').not.toContain('rounded-xl');
    expect(dateContainer?.className ?? '').not.toContain('border-border');

    const bookingCards = screen.getAllByRole('article');
    expect(bookingCards).toHaveLength(3);
    expect(bookingCards[0].parentElement?.className ?? '').toContain('grid');
    expect(bookingCards[0].parentElement?.className ?? '').toMatch(
      /(?:^|\s)grid-cols-2(?:\s|$)/,
    );
    expect(bookingCards[0].parentElement?.className ?? '').toContain(
      'lg:grid-cols-3',
    );
    expect(
      screen.getByRole('img', { name: 'Golden Hour Festival' }),
    ).toHaveAttribute(
      'src',
      'http://localhost:3000/uploads/events/golden-hour.png',
    );
    expect(
      screen.getByRole('img', { name: 'Spring Design Summit' }),
    ).toHaveAttribute('src', '/images/categories/conference.svg');

    expect(screen.queryByText('EVT-UP-1')).not.toBeInTheDocument();
    expect(screen.queryByText('EVT-CAN-2')).not.toBeInTheDocument();
    expect(screen.queryByText('EVT-PAST-3')).not.toBeInTheDocument();

    expect(
      screen.queryByRole('button', { name: /^cancel ticket$/i }),
    ).not.toBeInTheDocument();

    const viewButtons = screen.getAllByRole('button', { name: /^view/i });
    expect(viewButtons).toHaveLength(3);
    expect(viewButtons[0].className).toContain('w-full');
    expect(viewButtons[0].className).toContain('sm:w-auto');
    expect(viewButtons[0].className).toContain('justify-center');
    const cardFooterMeta = viewButtons[0].previousElementSibling;
    expect(cardFooterMeta?.className ?? '').toContain('hidden');
    expect(cardFooterMeta?.className ?? '').toContain('sm:block');

    expect(screen.queryByText(/^confirmed$/i)).not.toBeInTheDocument();
    expect(screen.queryByText(/^cancelled$/i)).not.toBeInTheDocument();

    const confirmedStamps = screen.getAllByRole('img', {
      name: /confirmed booking stamp/i,
    });
    expect(confirmedStamps).toHaveLength(2);
    confirmedStamps.forEach((stamp) => {
      expect(stamp).toHaveAttribute('src', '/images/confirmed-stamp.png');
      expect(stamp.className).toContain('sm:h-36');
      expect(stamp.parentElement?.className ?? '').toContain('bottom-0');
      expect(stamp.parentElement?.className ?? '').toContain('translate-y-1/3');
      expect(stamp.parentElement?.className ?? '').toContain('right-3');
    });

    const cancelledStamps = screen.getAllByRole('img', {
      name: /cancelled booking stamp/i,
    });
    expect(cancelledStamps).toHaveLength(1);
    expect(cancelledStamps[0]).toHaveAttribute(
      'src',
      '/images/cancelled-stamp.png',
    );
    expect(cancelledStamps[0].className).toContain('sm:h-36');
    expect(cancelledStamps[0].parentElement?.className ?? '').toContain(
      'bottom-0',
    );
    expect(cancelledStamps[0].parentElement?.className ?? '').toContain(
      'translate-y-1/3',
    );
    expect(cancelledStamps[0].parentElement?.className ?? '').toContain(
      'right-3',
    );
  });

  it('opens booking details modal with event info, ticket count, QR code, and conditional Cancel button on View click', async () => {
    const user = userEvent.setup();
    server.use(
      http.get(`${API_BASE_URL}/bookings/me`, () =>
        HttpResponse.json({ bookings: sampleBookings }),
      ),
    );

    renderWithProviders(<App />, { initialEntries: ['/bookings'] });
    await screen.findByText('Golden Hour Festival');

    await user.click(
      screen.getByRole('button', {
        name: /view booking for golden hour festival/i,
      }),
    );

    const dialog = screen.getByRole('dialog');
    expect(dialog).toBeInTheDocument();
    expect(dialog).toHaveTextContent('Golden Hour Festival');
    expect(dialog).toHaveTextContent('EVT-UP-1');
    expect(dialog).toHaveTextContent('Rooftop, New York');
    expect(dialog).toHaveTextContent('2 Tickets');
    expect(dialog).toHaveTextContent('₹48.00');
    const qrCode = screen.getByRole('img', {
      name: /ticket qr code for golden hour festival/i,
    });
    expect(qrCode).toBeInTheDocument();
    expect(qrCode.parentElement?.className ?? '').toContain('absolute');
    expect(qrCode.parentElement?.className ?? '').toContain('inset-0');
    expect(qrCode.parentElement?.className ?? '').toContain('items-center');
    expect(qrCode.parentElement?.className ?? '').toContain('justify-center');
    const modalPhoto = within(dialog).getByRole('img', {
      name: 'Golden Hour Festival',
    });
    expect(qrCode.parentElement?.parentElement).toContainElement(modalPhoto);
    const modalEventTitle = within(dialog).getByRole('heading', {
      level: 3,
      name: 'Golden Hour Festival',
    });
    expect(
      qrCode.compareDocumentPosition(modalEventTitle) &
        Node.DOCUMENT_POSITION_FOLLOWING,
    ).toBeTruthy();

    const cancelTicketBtn = screen.getByRole('button', {
      name: /^cancel ticket$/i,
    });
    expect(cancelTicketBtn).toBeEnabled();
    const footer = cancelTicketBtn.parentElement;
    expect(footer?.className ?? '').toContain('justify-between');
    const footerButtons = footer ? within(footer).getAllByRole('button') : [];
    expect(footerButtons[0]).toBe(cancelTicketBtn);
    expect(footerButtons[1]).toHaveTextContent(/^close$/i);

    await user.click(
      screen.getByRole('button', { name: /close booking details/i }),
    );
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();

    await user.click(
      screen.getByRole('button', {
        name: /view booking for spring design summit/i,
      }),
    );

    const cancelledDialog = screen.getByRole('dialog');
    expect(cancelledDialog).toHaveTextContent('Spring Design Summit');
    expect(cancelledDialog).toHaveTextContent('1 Ticket');
    expect(
      screen.queryByRole('button', { name: /^cancel ticket$/i }),
    ).not.toBeInTheDocument();
  });

  it('cancels a confirmed upcoming booking from modal via POST /bookings/:id/cancel and refreshes the list', async () => {
    const user = userEvent.setup();
    let currentBookings = [...sampleBookings];

    server.use(
      http.get(`${API_BASE_URL}/bookings/me`, () =>
        HttpResponse.json({ bookings: currentBookings }),
      ),
      http.post(`${API_BASE_URL}/bookings/b-upcoming/cancel`, () => {
        currentBookings = currentBookings.map((b) =>
          b.id === 'b-upcoming' ? { ...b, status: 'cancelled' } : b,
        );
        return HttpResponse.json({
          booking: currentBookings[0],
        });
      }),
    );

    renderWithProviders(<App />, { initialEntries: ['/bookings'] });

    await screen.findByText('Golden Hour Festival');
    await user.click(
      screen.getByRole('button', {
        name: /view booking for golden hour festival/i,
      }),
    );
    await user.click(screen.getByRole('button', { name: /^cancel ticket$/i }));
    expect(
      await screen.findByRole('heading', { name: /cancel this ticket\?/i }),
    ).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: /^cancel ticket$/i }));

    await waitFor(() => {
      expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    });
    expect(
      screen.getAllByRole('img', { name: /cancelled booking stamp/i }),
    ).toHaveLength(2);
  });

  it('displays server error banner inline inside modal if cancellation fails', async () => {
    const user = userEvent.setup();

    server.use(
      http.get(`${API_BASE_URL}/bookings/me`, () =>
        HttpResponse.json({ bookings: [sampleBookings[0]] }),
      ),
      http.post(`${API_BASE_URL}/bookings/b-upcoming/cancel`, () =>
        HttpResponse.json(
          { error: 'Cannot cancel past event' },
          { status: 400 },
        ),
      ),
    );

    renderWithProviders(<App />, { initialEntries: ['/bookings'] });

    await screen.findByText('Golden Hour Festival');
    await user.click(
      screen.getByRole('button', {
        name: /view booking for golden hour festival/i,
      }),
    );
    await user.click(screen.getByRole('button', { name: /^cancel ticket$/i }));
    expect(
      await screen.findByRole('heading', { name: /cancel this ticket\?/i }),
    ).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: /^cancel ticket$/i }));

    expect(await screen.findByRole('alert')).toHaveTextContent(
      'Cannot cancel past event',
    );
  });

  it('renders ErrorAlert without empty state text when bookings query returns 500', async () => {
    server.use(
      http.get(`${API_BASE_URL}/bookings/me`, () =>
        HttpResponse.json(
          { error: 'Failed to load bookings' },
          { status: 500 },
        ),
      ),
    );

    renderWithProviders(<App />, { initialEntries: ['/bookings'] });

    expect(await screen.findByRole('alert')).toHaveTextContent(
      'Failed to load bookings',
    );
    expect(
      screen.queryByText(/you have no bookings yet/i),
    ).not.toBeInTheDocument();
  });

  it('disables Cancel and Close buttons while cancellation is in flight and prevents duplicate requests', async () => {
    const user = userEvent.setup();
    let releaseCancel!: () => void;
    const cancelGate = new Promise<void>((resolve) => {
      releaseCancel = resolve;
    });
    let cancelCalls = 0;

    server.use(
      http.get(`${API_BASE_URL}/bookings/me`, () =>
        HttpResponse.json({ bookings: [sampleBookings[0]] }),
      ),
      http.post(`${API_BASE_URL}/bookings/:id/cancel`, async () => {
        cancelCalls += 1;
        await cancelGate;
        return HttpResponse.json({
          booking: { ...sampleBookings[0], status: 'cancelled' },
        });
      }),
    );

    renderWithProviders(<App />, { initialEntries: ['/bookings'] });

    await screen.findByText('Golden Hour Festival');
    await user.click(
      screen.getByRole('button', {
        name: /view booking for golden hour festival/i,
      }),
    );

    await user.click(screen.getByRole('button', { name: /^cancel ticket$/i }));
    expect(
      await screen.findByRole('heading', { name: /cancel this ticket\?/i }),
    ).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: /^cancel ticket$/i }));

    const cancellingButton = await screen.findByRole('button', {
      name: /cancelling\.\.\./i,
    });
    expect(cancellingButton).toBeDisabled();
    expect(screen.getByRole('button', { name: /^keep$/i })).toBeDisabled();

    await user.click(cancellingButton);
    expect(cancelCalls).toBe(1);

    releaseCancel();

    await waitFor(() => {
      expect(cancelCalls).toBe(1);
    });
  });
});
