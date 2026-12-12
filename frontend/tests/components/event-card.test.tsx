import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { EventCard } from '../../src/components/EventCard';
import type { PublicEvent } from '../../src/types/event.types';

const upcomingEvent: PublicEvent = {
  id: 'evt-1',
  eventCode: 'EVT-2027-001',
  name: 'Golden Hour Festival',
  description: null,
  imageUrl: null,
  venue: 'Rooftop, New York',
  category: 'concert',
  dateTime: '2027-05-16T21:00:00.000Z',
  ticketPrice: '24.00',
  seatsAvailable: 14,
};

describe('EventCard', () => {
  it('renders event metadata and enables Book button for upcoming available events', async () => {
    const user = userEvent.setup();
    const onBook = vi.fn();

    render(<EventCard event={upcomingEvent} onBook={onBook} />);

    expect(screen.getByText('Golden Hour Festival')).toBeInTheDocument();
    expect(screen.getByText('EVT-2027-001')).toBeInTheDocument();
    expect(screen.getByText('Rooftop, New York')).toBeInTheDocument();
    expect(screen.getByText('$24.00')).toBeInTheDocument();
    expect(screen.getByText('14 seats left')).toBeInTheDocument();

    const bookBtn = screen.getByRole('button', { name: /^book$/i });
    expect(bookBtn).toBeEnabled();
    await user.click(bookBtn);
    expect(onBook).toHaveBeenCalledWith(upcomingEvent);
  });

  it('disables Book button and shows Sold Out badge when seatsAvailable is 0', () => {
    render(
      <EventCard
        event={{ ...upcomingEvent, seatsAvailable: 0 }}
        onBook={vi.fn()}
      />,
    );

    expect(screen.getByText('Sold Out')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /book/i })).toBeDisabled();
  });

  it('disables Book button and shows Event Started badge when dateTime is in the past', () => {
    render(
      <EventCard
        event={{ ...upcomingEvent, dateTime: '2020-01-01T10:00:00.000Z' }}
        onBook={vi.fn()}
      />,
    );

    expect(screen.getByText('Event Started')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /book/i })).toBeDisabled();
  });

  it('renders singular "1 seat left" when seatsAvailable is 1 and Sold Out when <= 0', () => {
    const { rerender } = render(
      <EventCard
        event={{ ...upcomingEvent, seatsAvailable: 1 }}
        onBook={vi.fn()}
      />,
    );

    expect(screen.getByText('1 seat left')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /^book$/i })).toBeEnabled();

    rerender(
      <EventCard
        event={{ ...upcomingEvent, seatsAvailable: -1 }}
        onBook={vi.fn()}
      />,
    );

    expect(screen.getByText('Sold Out')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /^book$/i })).toBeDisabled();
  });
});
