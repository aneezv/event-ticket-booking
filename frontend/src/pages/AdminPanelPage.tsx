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
  const [deletingId, setDeletingId] = useState<string | null>(null);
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
    setSeatsTarget(event);
  };

  const handleCloseForm = () => {
    createMutation.reset();
    updateMutation.reset();
    setFormTarget(undefined);
  };

  const handleCloseSeats = () => {
    addSeatsMutation.reset();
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

  const handleAddSeatsConfirm = (seats: number) => {
    if (!seatsTarget) {
      return;
    }

    addSeatsMutation.mutate(
      { eventId: seatsTarget.id, input: { seats } },
      {
        onSuccess: (updated) => {
          setSeatsTarget(null);
          setStatusMessage(
            `Added ${seats} seat(s) to "${updated.name}" (${updated.seatsAvailable} available).`,
          );
        },
      },
    );
  };

  const handleDelete = (event: PublicEvent) => {
    if (deleteMutation.isPending) {
      return;
    }

    resetActionFeedback();
    setDeletingId(event.id);
    deleteMutation.mutate(event.id, {
      onSuccess: () => {
        setStatusMessage(`Deleted "${event.name}".`);
      },
      onSettled: () => {
        setDeletingId((current) => (current === event.id ? null : current));
      },
    });
  };

  const events = eventsQuery.data ?? [];
  const formErrorMessage = formTarget
    ? updateMutation.error?.message
    : createMutation.error?.message;
  const isFormSubmitting = formTarget
    ? updateMutation.isPending
    : createMutation.isPending;

  return (
    <div className="space-y-6">
      <div className="sticky top-0 z-10 bg-canvas/95 backdrop-blur-xs -mx-4 px-4 pt-3 pb-3 sm:-mx-6 sm:px-6 -mt-3 sm:-mt-4 border-b border-border/50 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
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
          className="inline-flex items-center justify-center gap-2 rounded-full bg-prestiva-cta px-5 py-2.5 text-sm font-medium text-white disabled:opacity-50 transition cursor-pointer self-start sm:self-auto"
        >
          <Plus className="h-4 w-4" aria-hidden="true" />
          New Event
        </button>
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

      <ErrorAlert
        message={eventsQuery.error?.message ?? deleteMutation.error?.message}
      />

      {eventsQuery.isLoading ? (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
          {[1, 2, 3].map((slot) => (
            <div
              key={slot}
              className="h-80 rounded-3xl border border-border bg-surface animate-pulse"
            />
          ))}
        </div>
      ) : eventsQuery.isError ? null : events.length === 0 ? (
        <div className="rounded-3xl border border-border bg-prestiva-card p-10 text-center text-sm text-muted shadow-xs">
          No events configured yet. Create your first event to get started.
        </div>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
          {events.map((event) => {
            const isDeletingThis =
              deleteMutation.isPending && deletingId === event.id;
            return (
              <article
                key={event.id}
                className="rounded-3xl border border-border bg-prestiva-card overflow-hidden flex flex-col justify-between shadow-xs"
              >
                <div className="relative h-40 w-full overflow-hidden bg-surface">
                  <img
                    src={resolveEventImageUrl(event.imageUrl, event.category)}
                    alt={event.name}
                    className="h-full w-full object-cover"
                  />
                  <span className="absolute left-3.5 top-3.5 rounded-full border border-border bg-card px-2.5 py-0.5 text-xs font-medium capitalize text-ink shadow-xs">
                    {event.category}
                  </span>
                  <span className="absolute right-3.5 top-3.5 rounded-full border border-border bg-card px-2.5 py-0.5 text-[11px] font-mono text-ink shadow-xs">
                    {event.eventCode}
                  </span>
                </div>

                <div className="p-5 flex-1 flex flex-col justify-between gap-4">
                  <div className="space-y-2.5 min-w-0">
                    <h2 className="text-lg font-bold text-ink leading-snug line-clamp-2">
                      {event.name}
                    </h2>
                    <div className="space-y-1.5">
                      <div className="inline-flex max-w-full items-center gap-2 rounded-xl border border-border bg-surface px-2.5 py-1.5 text-sm font-semibold text-ink">
                        <Calendar
                          className="h-4 w-4 shrink-0 text-accent"
                          aria-hidden="true"
                        />
                        <span className="truncate">
                          {formatEventDateTime(event.dateTime)}
                        </span>
                      </div>
                      <p className="flex items-center gap-2 text-sm font-medium text-ink/85">
                        <MapPin
                          className="h-4 w-4 shrink-0 text-muted"
                          aria-hidden="true"
                        />
                        <span className="truncate">{event.venue}</span>
                      </p>
                    </div>
                    <p className="text-sm text-muted">
                      <span className="font-bold text-ink">
                        {formatCurrency(event.ticketPrice)}
                      </span>{' '}
                      ·{' '}
                      <span className="font-semibold text-ink">
                        {event.seatsAvailable} seats
                      </span>
                    </p>
                  </div>

                  <div className="mt-auto border-t border-border pt-3.5 flex flex-wrap items-center justify-between gap-2">
                    <button
                      type="button"
                      aria-label={`Delete ${event.name}`}
                      disabled={deleteMutation.isPending}
                      onClick={() => handleDelete(event)}
                      className="inline-flex items-center gap-1.5 rounded-full border border-rose-200 bg-rose-50 px-3 py-1.5 text-xs font-medium text-rose-800 hover:bg-rose-100 disabled:opacity-50 transition cursor-pointer"
                    >
                      <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                      {isDeletingThis ? 'Deleting...' : 'Delete'}
                    </button>

                    <div className="flex flex-wrap items-center gap-2">
                      <button
                        type="button"
                        aria-label={`Add seats to ${event.name}`}
                        disabled={deleteMutation.isPending}
                        onClick={() => handleOpenAddSeats(event)}
                        className="inline-flex items-center gap-1.5 rounded-full border border-border bg-surface px-3 py-1.5 text-xs font-medium text-ink hover:bg-canvas disabled:opacity-50 transition cursor-pointer"
                      >
                        <TicketPlus
                          className="h-3.5 w-3.5"
                          aria-hidden="true"
                        />
                        Add Seats
                      </button>
                      <button
                        type="button"
                        aria-label={`Edit ${event.name}`}
                        disabled={deleteMutation.isPending}
                        onClick={() => handleOpenEdit(event)}
                        className="inline-flex items-center gap-1.5 rounded-full border border-border bg-surface px-3 py-1.5 text-xs font-medium text-ink hover:bg-canvas disabled:opacity-50 transition cursor-pointer"
                      >
                        <Pencil className="h-3.5 w-3.5" aria-hidden="true" />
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
        availableCategories={events.map((e) => e.category)}
        onClose={handleCloseForm}
        onSubmit={handleFormSubmit}
      />

      <AddSeatsModal
        event={seatsTarget}
        isOpen={seatsTarget !== null}
        isSubmitting={addSeatsMutation.isPending}
        errorMessage={addSeatsMutation.error?.message}
        onClose={handleCloseSeats}
        onConfirm={handleAddSeatsConfirm}
      />
    </div>
  );
}
