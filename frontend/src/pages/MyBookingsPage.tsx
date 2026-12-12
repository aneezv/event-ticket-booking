import { useState } from 'react';
import { Link } from 'react-router-dom';
import { BookingCard } from '../components/BookingCard';
import { ErrorAlert } from '../components/ErrorAlert';
import {
  useCancelBookingMutation,
  useMyBookingsQuery,
} from '../hooks/use-bookings';

/**
 * Displays the authenticated user's bookings and allows cancelling confirmed upcoming reservations.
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
      <div>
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
        <div className="space-y-3">
          {[1, 2].map((slot) => (
            <div
              key={slot}
              className="h-32 rounded-3xl border border-border bg-surface animate-pulse"
            />
          ))}
        </div>
      ) : bookingsQuery.isError ? null : bookings.length === 0 ? (
        <div className="rounded-3xl border border-border bg-surface p-10 text-center space-y-3">
          <p className="text-sm text-muted">You have no bookings yet.</p>
          <Link
            to="/events"
            className="inline-flex items-center justify-center rounded-full bg-charcoal px-5 py-2 text-sm font-medium text-white hover:bg-charcoal-hover transition"
          >
            Browse Events
          </Link>
        </div>
      ) : (
        <div className="space-y-3">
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
