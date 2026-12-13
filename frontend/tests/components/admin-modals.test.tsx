import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { http, HttpResponse } from 'msw';
import { describe, expect, it, vi } from 'vitest';
import { AddSeatsModal } from '../../src/components/AddSeatsModal';
import { AdminEventFormModal } from '../../src/components/AdminEventFormModal';
import type { PublicEvent } from '../../src/types/event.types';
import { API_BASE_URL } from '../mocks/handlers';
import { server } from '../mocks/server';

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

      const dialog = screen.getByRole('dialog');
      expect(dialog.className).toContain('max-w-2xl');
      expect(dialog.className).toContain('flex-col');
      expect(dialog.className).toContain('overflow-hidden');

      expect(screen.getByText(/no image selected/i)).toBeInTheDocument();
      expect(
        screen.queryByAltText(/event image preview/i),
      ).not.toBeInTheDocument();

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
      await user.selectOptions(
        screen.getByLabelText(/^category$/i),
        'conference',
      );
      expect(screen.getByText(/no image selected/i)).toBeInTheDocument();
      expect(
        screen.queryByAltText(/event image preview/i),
      ).not.toBeInTheDocument();
      expect(screen.queryByLabelText(/image url/i)).not.toBeInTheDocument();

      const modalFooter = screen
        .getByRole('button', { name: /^cancel$/i })
        .closest('div');
      expect(modalFooter?.className ?? '').toContain('shrink-0');
      expect(modalFooter?.className ?? '').not.toContain('-mx-6');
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
        description: null,
        imageUrl: null,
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

    it('prefills description and imageUrl in Edit mode and submits null when cleared via Remove image or empty text', async () => {
      const user = userEvent.setup();
      const onSubmit = vi.fn();

      render(
        <AdminEventFormModal
          event={{
            ...existingEvent,
            description: 'Sunset acoustic sets on the rooftop.',
            imageUrl: 'https://cdn.example.com/sunset.jpg',
          }}
          isOpen
          isSubmitting={false}
          errorMessage={null}
          onClose={vi.fn()}
          onSubmit={onSubmit}
        />,
      );

      const descriptionInput = screen.getByLabelText(/description/i);
      const previewImg = screen.getByAltText(/event image preview/i);

      expect(screen.queryByLabelText(/image url/i)).not.toBeInTheDocument();
      expect(descriptionInput).toHaveValue(
        'Sunset acoustic sets on the rooftop.',
      );
      expect(previewImg).toHaveAttribute(
        'src',
        'https://cdn.example.com/sunset.jpg',
      );

      await user.clear(descriptionInput);
      await user.click(screen.getByRole('button', { name: /remove image/i }));

      expect(screen.getByText(/no image selected/i)).toBeInTheDocument();
      expect(
        screen.queryByAltText(/event image preview/i),
      ).not.toBeInTheDocument();

      await user.click(screen.getByRole('button', { name: /save changes/i }));

      expect(onSubmit).toHaveBeenCalledTimes(1);
      expect(onSubmit).toHaveBeenCalledWith(
        expect.objectContaining({
          eventCode: 'EVT-100',
          description: null,
          imageUrl: null,
        }),
      );
    });

    it('cancels an in-flight upload when the modal session changes so a stale result cannot land in the next form', async () => {
      const user = userEvent.setup();
      let resolveUpload: () => void = () => {};
      const uploadPromise = new Promise<Response>((resolve) => {
        resolveUpload = () => {
          resolve(
            HttpResponse.json(
              { imageUrl: '/uploads/events/stale-banner.png' },
              { status: 201 },
            ),
          );
        };
      });

      server.use(
        http.post(`${API_BASE_URL}/uploads/events`, () => uploadPromise),
      );

      const { rerender } = render(
        <AdminEventFormModal
          event={null}
          isOpen
          isSubmitting={false}
          errorMessage={null}
          onClose={vi.fn()}
          onSubmit={vi.fn()}
        />,
      );

      await user.upload(
        screen.getByLabelText(/event image/i),
        new File(
          [new Uint8Array([137, 80, 78, 71, 13, 10, 26, 10])],
          'banner.png',
          { type: 'image/png' },
        ),
      );
      expect(screen.getByText(/uploading image/i)).toBeInTheDocument();

      rerender(
        <AdminEventFormModal
          event={null}
          isOpen={false}
          isSubmitting={false}
          errorMessage={null}
          onClose={vi.fn()}
          onSubmit={vi.fn()}
        />,
      );
      resolveUpload();

      rerender(
        <AdminEventFormModal
          event={null}
          isOpen
          isSubmitting={false}
          errorMessage={null}
          onClose={vi.fn()}
          onSubmit={vi.fn()}
        />,
      );

      await waitFor(() => {
        expect(screen.queryByText(/uploading image/i)).not.toBeInTheDocument();
      });
      expect(
        screen.queryByAltText(/event image preview/i),
      ).not.toBeInTheDocument();
      expect(screen.queryByRole('alert')).not.toBeInTheDocument();
    });

    it('uploads a valid PNG via file input, populates imageUrl, renders preview, and disables submit while uploading', async () => {
      const user = userEvent.setup();
      let resolveUpload: () => void = () => {};
      const uploadPromise = new Promise<Response>((resolve) => {
        resolveUpload = () => {
          resolve(
            HttpResponse.json(
              { imageUrl: '/uploads/events/uploaded-banner.png' },
              { status: 201 },
            ),
          );
        };
      });

      server.use(
        http.post(`${API_BASE_URL}/uploads/events`, () => uploadPromise),
      );

      render(
        <AdminEventFormModal
          event={null}
          isOpen
          isSubmitting={false}
          errorMessage={null}
          onClose={vi.fn()}
          onSubmit={vi.fn()}
        />,
      );

      const fileInput = screen.getByLabelText(/event image/i);
      const file = new File(
        [new Uint8Array([137, 80, 78, 71, 13, 10, 26, 10])],
        'banner.png',
        { type: 'image/png' },
      );

      await user.upload(fileInput, file);

      expect(
        screen.getByRole('button', { name: /^create event$/i }),
      ).toBeDisabled();

      resolveUpload();

      await waitFor(() => {
        expect(screen.getByAltText(/event image preview/i)).toHaveAttribute(
          'src',
          'http://localhost:3000/uploads/events/uploaded-banner.png',
        );
      });
      expect(
        screen.getByRole('button', { name: /^create event$/i }),
      ).toBeEnabled();
    });

    it('lists existing categories in Category select and supports writing a custom category', async () => {
      const user = userEvent.setup();
      const onSubmit = vi.fn();

      render(
        <AdminEventFormModal
          event={null}
          isOpen
          isSubmitting={false}
          errorMessage={null}
          availableCategories={['concert', 'jazz night']}
          onClose={vi.fn()}
          onSubmit={onSubmit}
        />,
      );

      const categorySelect = screen.getByLabelText(/^category$/i);
      expect(
        screen.getByRole('option', { name: /jazz night/i }),
      ).toBeInTheDocument();

      await user.type(screen.getByLabelText(/event code/i), 'EVT-CUST-1');
      await user.type(screen.getByLabelText(/event name/i), 'Ceramics Studio');
      await user.type(screen.getByLabelText(/venue/i), 'Art Loft');
      await user.selectOptions(categorySelect, '__custom__');

      const customInput = screen.getByLabelText(/custom category/i);
      await user.type(customInput, 'workshop');
      fireEvent.change(screen.getByLabelText(/date & time/i), {
        target: { value: '2027-08-10T18:30' },
      });

      await user.click(screen.getByRole('button', { name: /^create event$/i }));

      expect(onSubmit).toHaveBeenCalledWith(
        expect.objectContaining({
          category: 'workshop',
        }),
      );
    });

    it('shows inline upload error if uploadEventImage rejects', async () => {
      const user = userEvent.setup();
      server.use(
        http.post(`${API_BASE_URL}/uploads/events`, () =>
          HttpResponse.json(
            { error: 'Unsupported or corrupted image file' },
            { status: 400 },
          ),
        ),
      );

      render(
        <AdminEventFormModal
          event={null}
          isOpen
          isSubmitting={false}
          errorMessage={null}
          onClose={vi.fn()}
          onSubmit={vi.fn()}
        />,
      );

      const fileInput = screen.getByLabelText(/event image/i);
      const file = new File(
        [new Uint8Array([137, 80, 78, 71])],
        'corrupt.png',
        { type: 'image/png' },
      );

      await user.upload(fileInput, file);

      expect(await screen.findByRole('alert')).toHaveTextContent(
        'Unsupported or corrupted image file',
      );
      expect(
        screen.getByRole('button', { name: /^create event$/i }),
      ).toBeEnabled();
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
