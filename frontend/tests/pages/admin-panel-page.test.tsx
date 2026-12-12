import { fireEvent, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { http, HttpResponse } from 'msw';
import { beforeEach, describe, expect, it } from 'vitest';
import App from '../../src/App';
import { setStoredAuth } from '../../src/services/auth-storage';
import type { PublicEvent } from '../../src/types/event.types';
import { API_BASE_URL } from '../mocks/handlers';
import { server } from '../mocks/server';
import { renderWithProviders } from '../test-utils';

const initialEvents: PublicEvent[] = [
  {
    id: '11111111-1111-4111-8111-111111111111',
    eventCode: 'EVT-2027-001',
    name: 'Golden Hour Festival',
    description: null,
    imageUrl: null,
    venue: 'Rooftop, New York',
    category: 'concert',
    dateTime: '2027-05-16T21:00:00.000Z',
    ticketPrice: '24.00',
    seatsAvailable: 14,
  },
];

describe('AdminPanelPage', () => {
  beforeEach(() => {
    setStoredAuth({
      token: 'admin-jwt',
      user: {
        id: 'admin-1',
        name: 'Ada Admin',
        email: 'ada@example.com',
        role: 'admin',
      },
    });
  });

  it('lists events and creates a new event with duplicate eventCode 409 handling', async () => {
    const user = userEvent.setup();
    let eventsState = [...initialEvents];

    server.use(
      http.get(`${API_BASE_URL}/events`, () =>
        HttpResponse.json({ events: eventsState }),
      ),
      http.post(`${API_BASE_URL}/events`, async ({ request }) => {
        const body = (await request.json()) as {
          eventCode: string;
          name: string;
          venue: string;
          category: string;
          dateTime: string;
          ticketPrice: number;
          seatsAvailable: number;
        };
        if (eventsState.some((e) => e.eventCode === body.eventCode)) {
          return HttpResponse.json(
            { error: 'Event code already exists' },
            { status: 409 },
          );
        }
        const created: PublicEvent = {
          id: '22222222-2222-4222-8222-222222222222',
          eventCode: body.eventCode,
          name: body.name,
          description: null,
          imageUrl: null,
          venue: body.venue,
          category: body.category,
          dateTime: body.dateTime,
          ticketPrice: body.ticketPrice.toFixed(2),
          seatsAvailable: body.seatsAvailable,
        };
        eventsState = [...eventsState, created];
        return HttpResponse.json({ event: created }, { status: 201 });
      }),
    );

    renderWithProviders(<App />, { initialEntries: ['/admin'] });

    expect(
      screen.getByRole('heading', { name: /admin panel/i }),
    ).toBeInTheDocument();
    expect(await screen.findByText('Golden Hour Festival')).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: /new event/i }));

    await user.type(screen.getByLabelText(/event code/i), 'EVT-2027-001');
    await user.type(screen.getByLabelText(/event name/i), 'Design Summit');
    await user.type(screen.getByLabelText(/venue/i), 'Hall A');
    await user.type(screen.getByLabelText(/category/i), 'conference');
    fireEvent.change(screen.getByLabelText(/date & time/i), {
      target: { value: '2027-09-01T15:00' },
    });
    await user.clear(screen.getByLabelText(/ticket price/i));
    await user.type(screen.getByLabelText(/ticket price/i), '60');
    await user.clear(screen.getByLabelText(/seats available/i));
    await user.type(screen.getByLabelText(/seats available/i), '100');

    await user.click(screen.getByRole('button', { name: /^create event$/i }));
    expect(await screen.findByRole('alert')).toHaveTextContent(
      'Event code already exists',
    );
    expect(screen.getByRole('dialog')).toBeInTheDocument();

    await user.clear(screen.getByLabelText(/event code/i));
    await user.type(screen.getByLabelText(/event code/i), 'EVT-2027-002');
    await user.click(screen.getByRole('button', { name: /^create event$/i }));

    await waitFor(() => {
      expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    });
    expect(await screen.findByText('Design Summit')).toBeInTheDocument();
    expect(screen.getByRole('status')).toHaveTextContent(/design summit/i);
  });

  it('edits an event and adds seats via dedicated modals', async () => {
    const user = userEvent.setup();
    let eventsState = [...initialEvents];

    server.use(
      http.get(`${API_BASE_URL}/events`, () =>
        HttpResponse.json({ events: eventsState }),
      ),
      http.put(
        `${API_BASE_URL}/events/${initialEvents[0].id}`,
        async ({ request }) => {
          const body = (await request.json()) as { name: string };
          eventsState = eventsState.map((e) =>
            e.id === initialEvents[0].id ? { ...e, name: body.name } : e,
          );
          return HttpResponse.json({ event: eventsState[0] });
        },
      ),
      http.post(
        `${API_BASE_URL}/events/${initialEvents[0].id}/add-seats`,
        async ({ request }) => {
          const body = (await request.json()) as { seats: number };
          eventsState = eventsState.map((e) =>
            e.id === initialEvents[0].id
              ? { ...e, seatsAvailable: e.seatsAvailable + body.seats }
              : e,
          );
          return HttpResponse.json({ event: eventsState[0] });
        },
      ),
    );

    renderWithProviders(<App />, { initialEntries: ['/admin'] });
    await screen.findByText('Golden Hour Festival');

    await user.click(
      screen.getByRole('button', { name: /edit golden hour festival/i }),
    );
    const nameInput = screen.getByLabelText(/event name/i);
    await user.clear(nameInput);
    await user.type(nameInput, 'Golden Hour Encore');
    await user.click(screen.getByRole('button', { name: /save changes/i }));

    await waitFor(() => {
      expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    });
    expect(await screen.findByText('Golden Hour Encore')).toBeInTheDocument();

    await user.click(
      screen.getByRole('button', { name: /add seats to golden hour encore/i }),
    );
    const seatsInput = screen.getByLabelText(/seats to add/i);
    fireEvent.change(seatsInput, { target: { value: '6' } });
    await user.click(screen.getByRole('button', { name: /^add seats$/i }));

    await waitFor(() => {
      expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    });
    expect(await screen.findByText('20 seats')).toBeInTheDocument();
  });

  it('deletes an unbooked event and shows 409 error banner if event has bookings', async () => {
    const user = userEvent.setup();
    let eventsState = [...initialEvents];
    let rejectDelete = true;

    server.use(
      http.get(`${API_BASE_URL}/events`, () =>
        HttpResponse.json({ events: eventsState }),
      ),
      http.delete(`${API_BASE_URL}/events/${initialEvents[0].id}`, () => {
        if (rejectDelete) {
          return HttpResponse.json(
            { error: 'Cannot delete event with existing bookings' },
            { status: 409 },
          );
        }
        eventsState = [];
        return HttpResponse.json({ message: 'Event deleted' });
      }),
    );

    renderWithProviders(<App />, { initialEntries: ['/admin'] });
    await screen.findByText('Golden Hour Festival');

    await user.click(
      screen.getByRole('button', { name: /delete golden hour festival/i }),
    );
    expect(await screen.findByRole('alert')).toHaveTextContent(
      'Cannot delete event with existing bookings',
    );

    rejectDelete = false;
    await user.click(
      screen.getByRole('button', { name: /delete golden hour festival/i }),
    );

    await waitFor(() => {
      expect(
        screen.queryByText('Golden Hour Festival'),
      ).not.toBeInTheDocument();
    });
    expect(screen.getByText(/no events configured yet/i)).toBeInTheDocument();
  });

  it('hides empty state when events query fails', async () => {
    server.use(
      http.get(`${API_BASE_URL}/events`, () =>
        HttpResponse.json({ error: 'Database unavailable' }, { status: 500 }),
      ),
    );

    renderWithProviders(<App />, { initialEntries: ['/admin'] });

    expect(await screen.findByRole('alert')).toHaveTextContent(
      'Database unavailable',
    );
    expect(
      screen.queryByText(/no events configured yet/i),
    ).not.toBeInTheDocument();
  });

  it('disables New Event, Add Seats, Edit, and Delete buttons while delete is in flight', async () => {
    const user = userEvent.setup();
    let eventsState = [...initialEvents];
    let resolveDelete: () => void = () => {};
    const deletePromise = new Promise<Response>((resolve) => {
      resolveDelete = () => {
        eventsState = [];
        resolve(HttpResponse.json({ message: 'Event deleted' }));
      };
    });

    server.use(
      http.get(`${API_BASE_URL}/events`, () =>
        HttpResponse.json({ events: eventsState }),
      ),
      http.delete(
        `${API_BASE_URL}/events/${initialEvents[0].id}`,
        () => deletePromise,
      ),
    );

    renderWithProviders(<App />, { initialEntries: ['/admin'] });
    await screen.findByText('Golden Hour Festival');

    await user.click(
      screen.getByRole('button', { name: /delete golden hour festival/i }),
    );

    expect(
      await screen.findByRole('button', {
        name: /delete golden hour festival/i,
      }),
    ).toHaveTextContent('Deleting...');
    expect(screen.getByRole('button', { name: /new event/i })).toBeDisabled();
    expect(
      screen.getByRole('button', {
        name: /add seats to golden hour festival/i,
      }),
    ).toBeDisabled();
    expect(
      screen.getByRole('button', { name: /edit golden hour festival/i }),
    ).toBeDisabled();
    expect(
      screen.getByRole('button', { name: /delete golden hour festival/i }),
    ).toBeDisabled();

    resolveDelete();

    await waitFor(() => {
      expect(
        screen.queryByText('Golden Hour Festival'),
      ).not.toBeInTheDocument();
    });
    expect(screen.getByRole('button', { name: /new event/i })).toBeEnabled();
  });
});
