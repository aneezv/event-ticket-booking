import { fireEvent, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { AddSeatsModal } from '../../src/components/AddSeatsModal';
import { AdminEventFormModal } from '../../src/components/AdminEventFormModal';
import type { PublicEvent } from '../../src/types/event.types';

const existingEvent: PublicEvent = {
  id: 'evt-1',
  eventCode: 'EVT-100',
  name: 'Golden Hour Festival',
  description: null,
  imageUrl: null,
  venue: 'Rooftop, New York',
  category: 'concert',
  dateTime: '2027-05-16T21:00:00.000Z',
  ticketPrice: '24.50',
  seatsAvailable: 14,
};

describe('Admin Modals', () => {
  describe('AdminEventFormModal', () => {
    it('validates fields and submits CreateEventInput in Create mode', async () => {
      const user = userEvent.setup();
      const onSubmit = vi.fn();

      render(
        <AdminEventFormModal
          event={null}
          isOpen
          isSubmitting={false}
          errorMessage={null}
          onClose={vi.fn()}
          onSubmit={onSubmit}
        />,
      );

      expect(
        screen.getByRole('heading', { name: /create event/i }),
      ).toBeInTheDocument();

      await user.click(screen.getByRole('button', { name: /^create event$/i }));
      expect(
        await screen.findByText('Event code is required'),
      ).toBeInTheDocument();
      expect(onSubmit).not.toHaveBeenCalled();

      await user.type(screen.getByLabelText(/event code/i), 'EVT-200');
      await user.type(screen.getByLabelText(/event name/i), 'Tech Summit');
      await user.type(screen.getByLabelText(/venue/i), 'Main Hall');
      await user.type(screen.getByLabelText(/category/i), 'conference');
      fireEvent.change(screen.getByLabelText(/date & time/i), {
        target: { value: '2027-08-10T18:30' },
      });
      await user.clear(screen.getByLabelText(/ticket price/i));
      await user.type(screen.getByLabelText(/ticket price/i), '75.50');
      await user.clear(screen.getByLabelText(/seats available/i));
      await user.type(screen.getByLabelText(/seats available/i), '200');

      await user.click(screen.getByRole('button', { name: /^create event$/i }));

      expect(onSubmit).toHaveBeenCalledTimes(1);
      expect(onSubmit).toHaveBeenCalledWith({
        eventCode: 'EVT-200',
        name: 'Tech Summit',
        venue: 'Main Hall',
        category: 'conference',
        dateTime: expect.stringMatching(/^\d{4}-\d{2}-\d{2}T.*Z$/),
        ticketPrice: 75.5,
        seatsAvailable: 200,
      });
    });

    it('pre-fills existing event data in Edit mode and locks controls while submitting', () => {
      const onClose = vi.fn();
      render(
        <AdminEventFormModal
          event={existingEvent}
          isOpen
          isSubmitting
          errorMessage="Event code already exists"
          onClose={onClose}
          onSubmit={vi.fn()}
        />,
      );

      expect(
        screen.getByRole('heading', { name: /edit event/i }),
      ).toBeInTheDocument();
      expect(screen.getByLabelText(/event code/i)).toHaveValue('EVT-100');
      expect(screen.getByLabelText(/event name/i)).toHaveValue(
        'Golden Hour Festival',
      );
      expect(screen.getByRole('alert')).toHaveTextContent(
        'Event code already exists',
      );
      expect(
        screen.getByRole('button', { name: /saving\.\.\./i }),
      ).toBeDisabled();
      expect(
        screen.getByRole('button', { name: /close modal/i }),
      ).toBeDisabled();

      fireEvent.keyDown(document, { key: 'Escape' });
      expect(onClose).not.toHaveBeenCalled();
    });

    it('focuses eventCode input on open and closes via Cancel, Close modal, and Escape when idle', async () => {
      const user = userEvent.setup();
      const onClose = vi.fn();

      render(
        <AdminEventFormModal
          event={null}
          isOpen
          isSubmitting={false}
          errorMessage={null}
          onClose={onClose}
          onSubmit={vi.fn()}
        />,
      );

      expect(screen.getByLabelText(/event code/i)).toHaveFocus();

      await user.click(screen.getByRole('button', { name: /^cancel$/i }));
      await user.click(screen.getByRole('button', { name: /close modal/i }));
      await user.keyboard('{Escape}');

      expect(onClose).toHaveBeenCalledTimes(3);
    });
  });

  describe('AddSeatsModal', () => {
    it('validates positive integer seats, focuses input on open, and handles close actions when idle', async () => {
      const user = userEvent.setup();
      const onConfirm = vi.fn();
      const onClose = vi.fn();

      render(
        <AddSeatsModal
          event={existingEvent}
          isOpen
          isSubmitting={false}
          errorMessage={null}
          onClose={onClose}
          onConfirm={onConfirm}
        />,
      );

      expect(screen.getByText(/current seats: 14/i)).toBeInTheDocument();

      const seatsInput = screen.getByLabelText(/seats to add/i);
      expect(seatsInput).toHaveFocus();

      fireEvent.change(seatsInput, { target: { value: '0' } });
      await user.click(screen.getByRole('button', { name: /^add seats$/i }));
      expect(
        await screen.findByText('Add at least 1 seat'),
      ).toBeInTheDocument();
      expect(onConfirm).not.toHaveBeenCalled();

      fireEvent.change(seatsInput, { target: { value: '15' } });
      await user.click(screen.getByRole('button', { name: /^add seats$/i }));
      expect(onConfirm).toHaveBeenCalledWith(15);

      await user.click(screen.getByRole('button', { name: /^cancel$/i }));
      await user.click(screen.getByRole('button', { name: /close modal/i }));
      fireEvent.keyDown(document, { key: 'Escape' });
      expect(onClose).toHaveBeenCalledTimes(3);
    });

    it('renders errorMessage alert and disables controls while submitting', () => {
      const onClose = vi.fn();

      render(
        <AddSeatsModal
          event={existingEvent}
          isOpen
          isSubmitting
          errorMessage="Failed to add seats"
          onClose={onClose}
          onConfirm={vi.fn()}
        />,
      );

      expect(screen.getByRole('alert')).toHaveTextContent(
        'Failed to add seats',
      );
      expect(screen.getByLabelText(/seats to add/i)).toBeDisabled();
      expect(
        screen.getByRole('button', { name: /close modal/i }),
      ).toBeDisabled();
      expect(screen.getByRole('button', { name: /^cancel$/i })).toBeDisabled();
      expect(
        screen.getByRole('button', { name: /adding\.\.\./i }),
      ).toBeDisabled();

      fireEvent.keyDown(document, { key: 'Escape' });
      expect(onClose).not.toHaveBeenCalled();
    });
  });
});
