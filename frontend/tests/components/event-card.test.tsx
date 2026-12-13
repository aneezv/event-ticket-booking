import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, Route, Routes, useParams } from 'react-router-dom';
import { describe, expect, it } from 'vitest';
import { EventCard } from '../../src/components/EventCard';
import type { PublicEvent } from '../../src/types/event.types';
import { formatEventDateTime } from '../../src/utils/event-helpers';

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

function renderEventCard(event: PublicEvent) {
  return render(
    <MemoryRouter>
      <EventCard event={event} />
    </MemoryRouter>,
  );
}

describe('EventCard', () => {
  it('renders photo header, category pill, price, seats left, clear date & venue rows, gradient card finish, and opens detail page when clicking anywhere on card', async () => {
    const user = userEvent.setup();

    function DetailStub() {
      const { id } = useParams<{ id: string }>();
      return <div data-testid="card-nav-detail">{id}</div>;
    }

    render(
      <MemoryRouter initialEntries={['/events']}>
        <Routes>
          <Route path="/events" element={<EventCard event={upcomingEvent} />} />
          <Route path="/events/:id" element={<DetailStub />} />
        </Routes>
      </MemoryRouter>,
    );

    const image = screen.getByRole('img', { name: 'Golden Hour Festival' });
    expect(image).toHaveAttribute('src', '/images/categories/concert.svg');
    expect(image.parentElement?.parentElement?.className ?? '').toContain(
      'h-28',
    );
    expect(image.parentElement?.parentElement?.className ?? '').toContain(
      'sm:h-48',
    );

    expect(screen.getByText('concert')).toBeInTheDocument();
    expect(screen.getByText('₹24.00')).toBeInTheDocument();
    expect(image.parentElement?.textContent ?? '').not.toContain('₹24.00');
    expect(screen.getByText('14 seats left')).toBeInTheDocument();
    const formattedDate = formatEventDateTime(upcomingEvent.dateTime);
    const dateEl = screen.getByText(formattedDate);
    expect(dateEl).toBeInTheDocument();
    const dateContainer = dateEl.closest('p, div');
    expect(dateContainer?.className ?? '').toContain('text-sm');
    expect(dateContainer?.className ?? '').not.toContain('rounded-xl');
    expect(dateContainer?.className ?? '').not.toContain('border-border');

    const venueEl = screen.getByText(upcomingEvent.venue);
    expect(venueEl).toBeInTheDocument();
    expect(venueEl.parentElement?.className ?? '').toContain('text-sm');

    expect(
      screen.queryByRole('img', { name: /sold out stamp/i }),
    ).not.toBeInTheDocument();

    const cardLinks = screen.getAllByRole('link');
    expect(cardLinks).toHaveLength(1);
    expect(cardLinks[0]).toHaveAttribute('href', '/events/evt-1');
    expect(cardLinks[0]).toHaveAccessibleName(
      /view details for golden hour festival/i,
    );

    const article = screen.getByRole('article');
    expect(article.className).toContain('bg-prestiva-card');
    expect(article.className).not.toContain('hover:-translate-y-0.5');
    expect(image.className).not.toContain('group-hover:scale-[1.03]');
    expect(article.querySelector('.bg-prestiva-card-hover')).not.toBeNull();

    expect(
      screen.queryByRole('button', { name: /book/i }),
    ).not.toBeInTheDocument();

    await user.click(image);
    expect(await screen.findByTestId('card-nav-detail')).toHaveTextContent(
      'evt-1',
    );
  });

  it('resolves uploaded imageUrl to API origin', () => {
    renderEventCard({
      ...upcomingEvent,
      imageUrl: '/uploads/events/golden-hour.png',
    });

    const image = screen.getByRole('img', { name: 'Golden Hour Festival' });
    expect(image).toHaveAttribute(
      'src',
      'http://localhost:3000/uploads/events/golden-hour.png',
    );
  });

  it('shows Sold Out stamp without Sold Out pill when seatsAvailable is 0 or negative', () => {
    const { rerender } = render(
      <MemoryRouter>
        <EventCard event={{ ...upcomingEvent, seatsAvailable: 0 }} />
      </MemoryRouter>,
    );

    expect(screen.queryByText('Sold Out')).not.toBeInTheDocument();
    const stamp = screen.getByRole('img', { name: /sold out stamp/i });
    expect(stamp).toHaveAttribute('src', '/images/sold-out-stamp.webp');
    expect(stamp.className).toContain('h-20');
    expect(stamp.className).toContain('sm:h-36');
    const stampContainerClass = stamp.parentElement?.className ?? '';
    expect(stampContainerClass).toContain('bottom-0');
    expect(stampContainerClass).toContain('translate-y-1/3');
    expect(stampContainerClass).toContain('right-3');
    expect(
      screen.getByRole('link', {
        name: /view details for golden hour festival/i,
      }),
    ).toHaveAttribute('href', '/events/evt-1');

    rerender(
      <MemoryRouter>
        <EventCard event={{ ...upcomingEvent, seatsAvailable: -1 }} />
      </MemoryRouter>,
    );

    expect(screen.queryByText('Sold Out')).not.toBeInTheDocument();
    expect(
      screen.getByRole('img', { name: /sold out stamp/i }),
    ).toHaveAttribute('src', '/images/sold-out-stamp.webp');
  });

  it('shows Event Started badge without Sold Out stamp when dateTime is in the past', () => {
    renderEventCard({
      ...upcomingEvent,
      dateTime: '2020-01-01T10:00:00.000Z',
      seatsAvailable: 0,
    });

    const startedLabel = screen.getByText('Event Started');
    expect(startedLabel).toBeInTheDocument();
    expect(startedLabel.className).toContain('text-lg');
    expect(startedLabel.className).toContain('sm:text-xl');
    expect(startedLabel.className).not.toContain('right-3.5');
    expect(startedLabel.className).not.toContain('rounded-full');
    expect(startedLabel.parentElement?.className ?? '').toContain('inset-0');
    expect(startedLabel.parentElement?.className ?? '').toContain(
      'items-center',
    );
    expect(startedLabel.parentElement?.className ?? '').toContain(
      'justify-center',
    );
    expect(
      screen.queryByRole('img', { name: /sold out stamp/i }),
    ).not.toBeInTheDocument();
  });

  it('renders singular "1 seat left" when seatsAvailable is 1', () => {
    renderEventCard({ ...upcomingEvent, seatsAvailable: 1 });

    expect(screen.getByText('1 seat left')).toBeInTheDocument();
  });
});
