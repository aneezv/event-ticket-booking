import { useState } from 'react';
import { Link } from 'react-router-dom';
import { BookingCard } from '../components/BookingCard';
import { ErrorAlert } from '../components/ErrorAlert';
import {
  useCancelBookingMutation,
  useMyBookingsQuery,
} from '../hooks/use-bookings';

/**
 * Displays the authenticated user's bookings in a card grid and allows cancelling confirmed upcoming reservations.
 */
export function MyBookingsPage() {
  const [cancellingId, setCancellingId] = useState<string | null>(null);
  const bookingsQuery = useMyBookingsQuery();
  const cancelMutation = useCancelBookingMutation();

  const handleCancel = (bookingId: string) => {
    if (cancelMutation.isPending) {
      return;
    }
    setCancellingId(bookingId);
    cancelMutation.mutate(bookingId, {
      onSettled: () => {
        setCancellingId(null);
      },
    });
  };

  const bookings = bookingsQuery.data ?? [];

  return (
    <div className="space-y-6">
      <div className="sticky top-0 z-10 bg-canvas/95 backdrop-blur-xs -mx-4 px-4 pt-3 pb-3 sm:-mx-6 sm:px-6 -mt-3 sm:-mt-4 border-b border-border/50">
        <h1 className="text-2xl font-semibold tracking-tight text-ink">
          My Bookings
        </h1>
        <p className="mt-1 text-sm text-muted">
          Review your confirmed tickets and manage upcoming reservations.
        </p>
      </div>

      <ErrorAlert
        message={bookingsQuery.error?.message ?? cancelMutation.error?.message}
      />

      {bookingsQuery.isLoading ? (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {[1, 2, 3].map((slot) => (
            <div
              key={slot}
              className="h-72 rounded-3xl border border-border bg-surface animate-pulse"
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
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {bookings.map((booking) => (
            <BookingCard
              key={booking.id}
              booking={booking}
              isCancelling={
                cancelMutation.isPending && cancellingId === booking.id
              }
              isCancelDisabled={cancelMutation.isPending}
              onCancel={handleCancel}
            />
          ))}
        </div>
      )}
    </div>
  );
}
