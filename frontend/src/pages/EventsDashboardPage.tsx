import { CheckCircle2 } from 'lucide-react';
import { useState } from 'react';
import { BookTicketModal } from '../components/BookTicketModal';
import { CategoryBrowser } from '../components/CategoryBrowser';
import { ErrorAlert } from '../components/ErrorAlert';
import { EventCard } from '../components/EventCard';
import { EventFiltersBar } from '../components/EventFiltersBar';
import { useBookTicketsMutation } from '../hooks/use-bookings';
import { useEventsQuery } from '../hooks/use-events';
import type { EventSearchFilters, PublicEvent } from '../types/event.types';
import { formatCurrency } from '../utils/event-helpers';

/**
 * Interactive events discovery dashboard supporting category browsing,
 * multi-criteria filtering, and atomic ticket booking.
 */
export function EventsDashboardPage() {
  const [filters, setFilters] = useState<EventSearchFilters>({});
  const [selectedEvent, setSelectedEvent] = useState<PublicEvent | null>(null);
  const [confirmationMessage, setConfirmationMessage] = useState<string | null>(
    null,
  );

  const eventsQuery = useEventsQuery(filters);
  const bookMutation = useBookTicketsMutation();

  const handleOpenBooking = (event: PublicEvent) => {
    bookMutation.reset();
    setConfirmationMessage(null);
    setSelectedEvent(event);
  };

  const handleCloseModal = () => {
    bookMutation.reset();
    setSelectedEvent(null);
  };

  const handleConfirmBooking = (tickets: number) => {
    if (!selectedEvent) {
      return;
    }
    const targetName = selectedEvent.name;
    bookMutation.mutate(
      { eventId: selectedEvent.id, input: { tickets } },
      {
        onSuccess: (booking) => {
          setSelectedEvent(null);
          setConfirmationMessage(
            `Booked ${booking.tickets} ticket(s) for ${targetName} (Total: ${formatCurrency(booking.totalPrice)}).`,
          );
        },
      },
    );
  };

  const events = eventsQuery.data ?? [];

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight text-ink">
          Events Dashboard
        </h1>
        <p className="mt-1 text-sm text-muted">
          Discover upcoming concerts, conferences, sports, and theatre shows.
        </p>
      </div>

      {confirmationMessage && (
        <div
          role="status"
          className="flex items-center gap-2.5 rounded-2xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-900"
        >
          <CheckCircle2
            className="h-4 w-4 shrink-0 text-emerald-600"
            aria-hidden="true"
          />
          <span>{confirmationMessage}</span>
        </div>
      )}

      <CategoryBrowser
        selectedCategory={filters.category ?? ''}
        onSelectCategory={(category) =>
          setFilters((prev) => ({ ...prev, category }))
        }
      />

      <EventFiltersBar
        filters={filters}
        onChange={setFilters}
        onReset={() => setFilters({})}
      />

      <ErrorAlert message={eventsQuery.error?.message} />

      {eventsQuery.isLoading ? (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {[1, 2, 3].map((slot) => (
            <div
              key={slot}
              className="h-48 rounded-3xl border border-border bg-surface animate-pulse"
            />
          ))}
        </div>
      ) : eventsQuery.isError ? null : events.length === 0 ? (
        <div className="rounded-3xl border border-border bg-surface p-10 text-center text-sm text-muted">
          No events match your current filters.
        </div>
      ) : (
        <section aria-label="All Events" className="space-y-3">
          <h2 className="text-base font-semibold text-ink">All Events</h2>
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
            {events.map((event) => (
              <EventCard
                key={event.id}
                event={event}
                onBook={handleOpenBooking}
              />
            ))}
          </div>
        </section>
      )}

      <BookTicketModal
        event={selectedEvent}
        isOpen={selectedEvent !== null}
        isSubmitting={bookMutation.isPending}
        errorMessage={bookMutation.error?.message}
        onClose={handleCloseModal}
        onConfirm={handleConfirmBooking}
      />
    </div>
  );
}
