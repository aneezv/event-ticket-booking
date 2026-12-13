import {
  Calendar,
  CheckCircle2,
  MapPin,
  Pencil,
  Plus,
  TicketPlus,
  Trash2,
} from 'lucide-react';
import { useState } from 'react';
import { AddSeatsModal } from '../components/AddSeatsModal';
import { AdminEventFormModal } from '../components/AdminEventFormModal';
import { ConfirmModal } from '../components/ConfirmModal';
import { ErrorAlert } from '../components/ErrorAlert';
import {
  useAddSeatsMutation,
  useCreateEventMutation,
  useDeleteEventMutation,
  useUpdateEventMutation,
} from '../hooks/use-admin-events';
import { useEventsQuery } from '../hooks/use-events';
import type { CreateEventInput, PublicEvent } from '../types/event.types';
import {
  formatCurrency,
  formatEventDateTime,
  resolveEventImageUrl,
} from '../utils/event-helpers';

/**
 * Admin event management page supporting event creation, editing, deletion, and seat additions.
 */
export function AdminPanelPage() {
  const eventsQuery = useEventsQuery({});
  const createMutation = useCreateEventMutation();
  const updateMutation = useUpdateEventMutation();
  const deleteMutation = useDeleteEventMutation();
  const addSeatsMutation = useAddSeatsMutation();

  const [formTarget, setFormTarget] = useState<PublicEvent | null | undefined>(
    undefined,
  );
  const [seatsTarget, setSeatsTarget] = useState<PublicEvent | null>(null);
  const [pendingSeats, setPendingSeats] = useState<number | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<PublicEvent | null>(null);
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const [categoryFilter, setCategoryFilter] = useState('');
  const [statusMessage, setStatusMessage] = useState<string | null>(null);

  const resetActionFeedback = () => {
    setStatusMessage(null);
    createMutation.reset();
    updateMutation.reset();
    if (!deleteMutation.isPending) {
      deleteMutation.reset();
    }
    addSeatsMutation.reset();
  };

  const handleOpenCreate = () => {
    if (deleteMutation.isPending) {
      return;
    }
    resetActionFeedback();
    setFormTarget(null);
  };

  const handleOpenEdit = (event: PublicEvent) => {
    if (deleteMutation.isPending) {
      return;
    }
    resetActionFeedback();
    setFormTarget(event);
  };

  const handleOpenAddSeats = (event: PublicEvent) => {
    if (deleteMutation.isPending) {
      return;
    }
    resetActionFeedback();
    setPendingSeats(null);
    setSeatsTarget(event);
  };

  const handleCloseForm = () => {
    createMutation.reset();
    updateMutation.reset();
    setFormTarget(undefined);
  };

  const handleCloseSeats = () => {
    addSeatsMutation.reset();
    setPendingSeats(null);
    setSeatsTarget(null);
  };

  const handleFormSubmit = (payload: CreateEventInput) => {
    if (formTarget) {
      updateMutation.mutate(
        { eventId: formTarget.id, input: payload },
        {
          onSuccess: (updated) => {
            setFormTarget(undefined);
            setStatusMessage(`Updated "${updated.name}".`);
          },
        },
      );
      return;
    }

    createMutation.mutate(payload, {
      onSuccess: (created) => {
        setFormTarget(undefined);
        setStatusMessage(`Created "${created.name}".`);
      },
    });
  };

  const handleAddSeatsSubmit = (seats: number) => {
    if (!seatsTarget) {
      return;
    }
    addSeatsMutation.reset();
    setPendingSeats(seats);
  };

  const handleConfirmAddSeats = () => {
    if (!seatsTarget || pendingSeats === null || addSeatsMutation.isPending) {
      return;
    }

    const seats = pendingSeats;
    addSeatsMutation.mutate(
      { eventId: seatsTarget.id, input: { seats } },
      {
        onSuccess: (updated) => {
          setPendingSeats(null);
          setSeatsTarget(null);
          setStatusMessage(
            `Added ${seats} seat(s) to "${updated.name}" (${updated.seatsAvailable} available).`,
          );
        },
      },
    );
  };

  const handleRequestDelete = (event: PublicEvent) => {
    if (deleteMutation.isPending) {
      return;
    }
    resetActionFeedback();
    setDeleteTarget(event);
  };

  const handleConfirmDelete = () => {
    if (!deleteTarget || deleteMutation.isPending) {
      return;
    }

    const event = deleteTarget;
    setDeletingId(event.id);
    deleteMutation.mutate(event.id, {
      onSuccess: () => {
        setDeleteTarget(null);
        setStatusMessage(`Deleted "${event.name}".`);
      },
      onSettled: () => {
        setDeletingId((current) => (current === event.id ? null : current));
      },
    });
  };

  const allEvents = eventsQuery.data ?? [];
  const categoryOptions = [
    ...new Set(allEvents.map((event) => event.category)),
  ].sort();
  const events = categoryFilter
    ? allEvents.filter((event) => event.category === categoryFilter)
    : allEvents;
  const formErrorMessage = formTarget
    ? updateMutation.error?.message
    : createMutation.error?.message;
  const isFormSubmitting = formTarget
    ? updateMutation.isPending
    : createMutation.isPending;

  return (
    <div className="space-y-6">
      <div className="flex items-start sm:items-center justify-between gap-3 sm:gap-4">
        <div className="min-w-0">
          <h1 className="text-2xl font-semibold tracking-tight text-ink">
            Admin Panel
          </h1>
          <p className="mt-1 text-sm text-muted">
            Create, update, remove events, and adjust ticket seat inventory.
          </p>
        </div>

        <button
          type="button"
          disabled={deleteMutation.isPending}
          onClick={handleOpenCreate}
          className="inline-flex items-center justify-center gap-2 rounded-full bg-prestiva-cta px-4 py-2 sm:px-5 sm:py-2.5 text-sm font-medium text-white disabled:opacity-50 transition cursor-pointer shrink-0 whitespace-nowrap"
        >
          <Plus className="h-4 w-4" aria-hidden="true" />
          New Event
        </button>
      </div>

      <div className="flex items-center gap-2.5">
        <label
          htmlFor="admin-category-filter"
          className="text-sm font-medium text-ink shrink-0"
        >
          Event Type
        </label>
        <select
          id="admin-category-filter"
          value={categoryFilter}
          onChange={(changeEvent) =>
            setCategoryFilter(changeEvent.target.value)
          }
          className="rounded-full border border-border bg-card px-3.5 py-1.5 text-sm text-ink capitalize shadow-xs cursor-pointer"
        >
          <option value="">All types</option>
          {categoryOptions.map((category) => (
            <option key={category} value={category} className="capitalize">
              {category}
            </option>
          ))}
        </select>
      </div>

      {statusMessage && (
        <div
          role="status"
          className="flex items-center gap-2.5 rounded-2xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-900"
        >
          <CheckCircle2
            className="h-4 w-4 shrink-0 text-emerald-600"
            aria-hidden="true"
          />
          <span>{statusMessage}</span>
        </div>
      )}

      <ErrorAlert message={eventsQuery.error?.message} />

      {eventsQuery.isLoading ? (
        <div className="grid grid-cols-2 lg:grid-cols-3 gap-2.5 sm:gap-4">
          {[1, 2, 3].map((slot) => (
            <div
              key={slot}
              className="h-64 sm:h-80 rounded-2xl sm:rounded-3xl border border-border bg-surface animate-pulse"
            />
          ))}
        </div>
      ) : eventsQuery.isError ? null : events.length === 0 ? (
        <div className="rounded-3xl border border-border bg-prestiva-card p-10 text-center text-sm text-muted shadow-xs">
          {categoryFilter
            ? `No ${categoryFilter} events found.`
            : 'No events configured yet. Create your first event to get started.'}
        </div>
      ) : (
        <div className="grid grid-cols-2 lg:grid-cols-3 gap-2.5 sm:gap-4">
          {events.map((event) => {
            const isDeletingThis =
              deleteMutation.isPending && deletingId === event.id;
            return (
              <article
                key={event.id}
                className="rounded-2xl sm:rounded-3xl border border-border bg-prestiva-card overflow-hidden flex flex-col justify-between shadow-xs"
              >
                <div className="relative h-28 sm:h-40 w-full overflow-hidden bg-surface">
                  <img
                    src={resolveEventImageUrl(event.imageUrl, event.category)}
                    alt={event.name}
                    className="h-full w-full object-cover"
                  />
                  <span className="absolute left-2 top-2 sm:left-3.5 sm:top-3.5 rounded-full border border-border bg-card px-2 py-0.5 sm:px-2.5 text-[10px] sm:text-xs font-medium capitalize text-ink shadow-xs">
                    {event.category}
                  </span>
                  <span className="absolute right-2 top-2 sm:right-3.5 sm:top-3.5 rounded-full border border-border bg-card px-2 py-0.5 sm:px-2.5 text-[10px] sm:text-[11px] font-mono text-ink shadow-xs">
                    {event.eventCode}
                  </span>
                </div>

                <div className="p-3 sm:p-5 flex-1 flex flex-col justify-between gap-2.5 sm:gap-4">
                  <div className="space-y-1.5 sm:space-y-2.5 min-w-0">
                    <h2 className="text-sm sm:text-lg font-bold text-ink leading-snug line-clamp-2">
                      {event.name}
                    </h2>
                    <div className="space-y-1 sm:space-y-1.5">
                      <p className="flex items-center gap-1.5 sm:gap-2 text-xs sm:text-sm font-semibold text-ink">
                        <Calendar
                          className="h-3.5 w-3.5 sm:h-4 sm:w-4 shrink-0 text-accent"
                          aria-hidden="true"
                        />
                        <span className="truncate">
                          {formatEventDateTime(event.dateTime)}
                        </span>
                      </p>
                      <p className="flex items-center gap-1.5 sm:gap-2 text-xs sm:text-sm font-medium text-ink/85">
                        <MapPin
                          className="h-3.5 w-3.5 sm:h-4 sm:w-4 shrink-0 text-muted"
                          aria-hidden="true"
                        />
                        <span className="truncate">{event.venue}</span>
                      </p>
                    </div>
                    <p className="text-xs sm:text-sm text-muted">
                      <span className="font-bold text-ink">
                        {formatCurrency(event.ticketPrice)}
                      </span>{' '}
                      ·{' '}
                      <span className="font-semibold text-ink">
                        {event.seatsAvailable} seats
                      </span>
                    </p>
                  </div>

                  <div className="mt-auto border-t border-border pt-2.5 sm:pt-3.5 flex flex-wrap items-center justify-between gap-1.5 sm:gap-2">
                    <button
                      type="button"
                      aria-label={`Delete ${event.name}`}
                      disabled={deleteMutation.isPending}
                      onClick={() => handleRequestDelete(event)}
                      className="inline-flex items-center gap-1 sm:gap-1.5 rounded-full border border-rose-200 bg-rose-50 px-2 py-1 sm:px-3 sm:py-1.5 text-[11px] sm:text-xs font-medium text-rose-800 hover:bg-rose-100 disabled:opacity-50 transition cursor-pointer"
                    >
                      <Trash2
                        className="h-3 w-3 sm:h-3.5 sm:w-3.5"
                        aria-hidden="true"
                      />
                      {isDeletingThis ? 'Deleting...' : 'Delete'}
                    </button>

                    <div className="flex flex-wrap items-center gap-1.5 sm:gap-2">
                      <button
                        type="button"
                        aria-label={`Add seats to ${event.name}`}
                        disabled={deleteMutation.isPending}
                        onClick={() => handleOpenAddSeats(event)}
                        className="inline-flex items-center gap-1 sm:gap-1.5 rounded-full border border-border bg-surface px-2 py-1 sm:px-3 sm:py-1.5 text-[11px] sm:text-xs font-medium text-ink hover:bg-canvas disabled:opacity-50 transition cursor-pointer"
                      >
                        <TicketPlus
                          className="h-3 w-3 sm:h-3.5 sm:w-3.5"
                          aria-hidden="true"
                        />
                        Add Seats
                      </button>
                      <button
                        type="button"
                        aria-label={`Edit ${event.name}`}
                        disabled={deleteMutation.isPending}
                        onClick={() => handleOpenEdit(event)}
                        className="inline-flex items-center gap-1 sm:gap-1.5 rounded-full border border-border bg-surface px-2 py-1 sm:px-3 sm:py-1.5 text-[11px] sm:text-xs font-medium text-ink hover:bg-canvas disabled:opacity-50 transition cursor-pointer"
                      >
                        <Pencil
                          className="h-3 w-3 sm:h-3.5 sm:w-3.5"
                          aria-hidden="true"
                        />
                        Edit
                      </button>
                    </div>
                  </div>
                </div>
              </article>
            );
          })}
        </div>
      )}

      <AdminEventFormModal
        event={formTarget ?? null}
        isOpen={formTarget !== undefined}
        isSubmitting={isFormSubmitting}
        errorMessage={formErrorMessage}
        availableCategories={categoryOptions}
        onClose={handleCloseForm}
        onSubmit={handleFormSubmit}
      />

      <AddSeatsModal
        event={seatsTarget}
        isOpen={seatsTarget !== null && pendingSeats === null}
        isSubmitting={addSeatsMutation.isPending}
        errorMessage={addSeatsMutation.error?.message}
        defaultSeats={pendingSeats ?? 10}
        onClose={handleCloseSeats}
        onConfirm={handleAddSeatsSubmit}
      />

      <ConfirmModal
        isOpen={seatsTarget !== null && pendingSeats !== null}
        title="Add seats to this event?"
        message={`This adds ${pendingSeats ?? 0} seat(s) to "${seatsTarget?.name ?? ''}", raising availability from ${seatsTarget?.seatsAvailable ?? 0}.`}
        confirmLabel="Add Seats"
        pendingLabel="Adding..."
        tone="neutral"
        isPending={addSeatsMutation.isPending}
        errorMessage={addSeatsMutation.error?.message}
        onConfirm={handleConfirmAddSeats}
        onClose={() => setPendingSeats(null)}
      />

      <ConfirmModal
        isOpen={deleteTarget !== null}
        title="Delete this event?"
        message={`"${deleteTarget?.name ?? ''}" will be permanently removed. This cannot be undone.`}
        confirmLabel="Delete Event"
        pendingLabel="Deleting..."
        isPending={deleteMutation.isPending}
        errorMessage={deleteMutation.error?.message}
        onConfirm={handleConfirmDelete}
        onClose={() => setDeleteTarget(null)}
      />
    </div>
  );
}
