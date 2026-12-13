import { CheckCircle2 } from 'lucide-react';
import { useEffect } from 'react';
import { Link } from 'react-router-dom';
import type { PublicBooking } from '../types/booking.types';
import { Confetti } from './Confetti';

interface BookingConfirmedModalProps {
  booking: PublicBooking | null;
  eventName: string;
  onClose: () => void;
}

/**
 * Celebration dialog shown after a successful booking, linking straight to the new ticket.
 */
export function BookingConfirmedModal({
  booking,
  eventName,
  onClose,
}: BookingConfirmedModalProps) {
  useEffect(() => {
    if (!booking) {
      return;
    }

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        onClose();
      }
    };

    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [booking, onClose]);

  if (!booking) {
    return null;
  }

  const ticketLabel = `${booking.tickets} ${booking.tickets === 1 ? 'ticket' : 'tickets'}`;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-ink/40 p-4"
      onClick={(event) => {
        if (event.target === event.currentTarget) {
          onClose();
        }
      }}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="booking-confirmed-modal-title"
        className="relative w-full max-w-sm overflow-hidden rounded-3xl border border-border bg-prestiva-card text-center shadow-lg"
      >
        <Confetti key={booking.id} />

        <div className="px-6 pt-7 pb-6 space-y-3">
          <CheckCircle2
            className="mx-auto h-11 w-11 text-emerald-600"
            aria-hidden="true"
          />
          <h2
            id="booking-confirmed-modal-title"
            className="text-xl font-semibold text-ink"
          >
            Booking confirmed!
          </h2>
          <p className="text-sm text-muted">
            {ticketLabel} booked for &ldquo;{eventName}&rdquo;.
          </p>
        </div>

        <div className="bg-card border-t border-border px-6 py-3.5 flex items-center justify-center gap-3">
          <button
            type="button"
            onClick={onClose}
            className="rounded-full border border-border bg-surface px-4 py-2 text-sm font-medium text-ink hover:bg-canvas transition cursor-pointer"
          >
            Close
          </button>
          <Link
            to={`/bookings?booking=${booking.id}`}
            className="rounded-full bg-prestiva-cta px-5 py-2 text-sm font-semibold text-white transition"
          >
            View Ticket
          </Link>
        </div>
      </div>
    </div>
  );
}
