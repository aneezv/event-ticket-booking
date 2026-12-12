import { fireEvent, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { BookTicketModal } from '../../src/components/BookTicketModal';
import type { PublicEvent } from '../../src/types/event.types';

const sampleEvent: PublicEvent = {
  id: 'evt-1',
  eventCode: 'EVT-2027-001',
  name: 'Golden Hour Festival',
  venue: 'Rooftop, New York',
  category: 'concert',
  dateTime: '2027-05-16T21:00:00.000Z',
  ticketPrice: '24.00',
  seatsAvailable: 3,
};

describe('BookTicketModal', () => {
  it('increments/decrements ticket stepper and computes total price', async () => {
    const user = userEvent.setup();
    const onConfirm = vi.fn();

    render(
      <BookTicketModal
        event={sampleEvent}
        isOpen
        isSubmitting={false}
        errorMessage={null}
        onClose={vi.fn()}
        onConfirm={onConfirm}
      />,
    );

    expect(screen.getByRole('dialog')).toBeInTheDocument();
    expect(
      screen.getByRole('button', { name: /book now - \$24\.00/i }),
    ).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: /increase tickets/i }));
    expect(
      screen.getByRole('button', { name: /book now - \$48\.00/i }),
    ).toBeInTheDocument();

    await user.click(
      screen.getByRole('button', { name: /book now - \$48\.00/i }),
    );
    expect(onConfirm).toHaveBeenCalledWith(2);
  });

  it('validates whole integers <= seatsAvailable via Zod before calling onConfirm', async () => {
    const user = userEvent.setup();
    const onConfirm = vi.fn();

    render(
      <BookTicketModal
        event={sampleEvent}
        isOpen
        isSubmitting={false}
        errorMessage={null}
        onClose={vi.fn()}
        onConfirm={onConfirm}
      />,
    );

    const input = screen.getByLabelText(/ticket count/i);
    fireEvent.change(input, { target: { value: '5' } });
    await user.click(screen.getByRole('button', { name: /book now/i }));

    expect(
      await screen.findByText('Cannot exceed 3 available seats'),
    ).toBeInTheDocument();
    expect(onConfirm).not.toHaveBeenCalled();
  });

  it('displays server error banner and disables button while submitting', () => {
    render(
      <BookTicketModal
        event={sampleEvent}
        isOpen
        isSubmitting
        errorMessage="Not enough seats available"
        onClose={vi.fn()}
        onConfirm={vi.fn()}
      />,
    );

    expect(screen.getByRole('alert')).toHaveTextContent(
      'Not enough seats available',
    );
    expect(
      screen.getByRole('button', { name: /booking\.\.\./i }),
    ).toBeDisabled();
  });
});
