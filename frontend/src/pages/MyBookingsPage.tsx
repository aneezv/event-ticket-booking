import { useState } from 'react';
import { Link } from 'react-router-dom';
import { BookingCard } from '../components/BookingCard';
import { BookingDetailsModal } from '../components/BookingDetailsModal';
import { ErrorAlert } from '../components/ErrorAlert';
import {
  useCancelBookingMutation,
  useMyBookingsQuery,
} from '../hooks/use-bookings';
import type { PublicBookingWithEvent } from '../types/booking.types';

/**
 * Displays the authenticated user's bookings in a card grid and opens ticket pass details in a modal.
 */
export function MyBookingsPage() {
  const [selectedBookingId, setSelectedBookingId] = useState<string | null>(
    null,
  );
  const [cancellingId, setCancellingId] = useState<string | null>(null);
  const bookingsQuery = useMyBookingsQuery();
  const cancelMutation = useCancelBookingMutation();

  const bookings = bookingsQuery.data ?? [];
  const selectedBooking: PublicBookingWithEvent | null =
    bookings.find((item) => item.id === selectedBookingId) ?? null;

  const handleViewBooking = (booking: PublicBookingWithEvent) => {
    cancelMutation.reset();
    setSelectedBookingId(booking.id);
  };

  const handleCloseModal = () => {
    if (cancelMutation.isPending) {
      return;
    }
    cancelMutation.reset();
    setSelectedBookingId(null);
  };

  const handleCancel = (bookingId: string) => {
    if (cancelMutation.isPending) {
      return;
    }
    setCancellingId(bookingId);
    cancelMutation.mutate(bookingId, {
      onSuccess: () => {
        setSelectedBookingId(null);
      },
      onSettled: () => {
        setCancellingId(null);
      },
    });
  };

  return (
    <div className="space-y-6">
      <div className="space-y-1">
        <h1 className="text-2xl font-semibold tracking-tight text-ink">
          My Bookings
        </h1>
        <p className="text-sm text-muted">
          Review your confirmed tickets and manage upcoming reservations.
        </p>
      </div>

      <ErrorAlert message={bookingsQuery.error?.message} />

      {bookingsQuery.isLoading ? (
        <div className="grid grid-cols-2 lg:grid-cols-3 gap-2.5 sm:gap-4">
          {[1, 2, 3].map((slot) => (
            <div
              key={slot}
              className="h-60 sm:h-72 rounded-2xl sm:rounded-3xl border border-border bg-surface animate-pulse"
            />
          ))}
        </div>
      ) : bookingsQuery.isError ? null : bookings.length === 0 ? (
        <div className="rounded-3xl border border-border bg-prestiva-card p-10 text-center space-y-3 shadow-xs">
          <p className="text-sm text-muted">You have no bookings yet.</p>
          <Link
            to="/events"
            className="inline-flex items-center justify-center rounded-full bg-prestiva-cta px-5 py-2 text-sm font-medium text-white transition"
          >
            Browse Events
          </Link>
        </div>
      ) : (
        <div className="grid grid-cols-2 lg:grid-cols-3 gap-2.5 sm:gap-4">
          {bookings.map((booking) => (
            <BookingCard
              key={booking.id}
              booking={booking}
              onView={handleViewBooking}
            />
          ))}
        </div>
      )}

      <BookingDetailsModal
        booking={selectedBooking}
        isOpen={selectedBooking !== null}
        isCancelling={
          cancelMutation.isPending && cancellingId === selectedBooking?.id
        }
        errorMessage={cancelMutation.error?.message}
        onClose={handleCloseModal}
        onCancel={handleCancel}
      />
    </div>
  );
}
