import { useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { CategoryBrowser } from '../components/CategoryBrowser';
import { ErrorAlert } from '../components/ErrorAlert';
import { EventCard } from '../components/EventCard';
import { EventFiltersBar } from '../components/EventFiltersBar';
import { useEventsQuery } from '../hooks/use-events';
import type { EventSearchFilters } from '../types/event.types';

/**
 * Interactive events discovery dashboard supporting category browsing,
 * URL-synced search queries, and multi-criteria filtering.
 */
export function EventsDashboardPage() {
  const [searchParams, setSearchParams] = useSearchParams();
  const [localFilters, setLocalFilters] = useState<
    Omit<EventSearchFilters, 'name'>
  >({});

  const nameFilter = searchParams.get('name') ?? '';

  const filters: EventSearchFilters = {
    ...localFilters,
    ...(nameFilter ? { name: nameFilter } : {}),
  };

  const eventsQuery = useEventsQuery(filters);

  const handleFiltersChange = (next: EventSearchFilters) => {
    const { name, ...rest } = next;
    setLocalFilters(rest);

    const nextName = name ?? '';
    const currentName = searchParams.get('name') ?? '';
    if (nextName !== currentName) {
      const nextParams = new URLSearchParams(searchParams);
      if (nextName.trim()) {
        nextParams.set('name', nextName);
      } else {
        nextParams.delete('name');
      }
      setSearchParams(nextParams, { replace: true });
    }
  };

  const handleResetFilters = () => {
    setLocalFilters({});
    if (searchParams.has('name')) {
      const nextParams = new URLSearchParams(searchParams);
      nextParams.delete('name');
      setSearchParams(nextParams, { replace: true });
    }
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

      <CategoryBrowser
        selectedCategory={localFilters.category ?? ''}
        onSelectCategory={(category) =>
          setLocalFilters((prev) => ({ ...prev, category }))
        }
      />

      <EventFiltersBar
        filters={filters}
        onChange={handleFiltersChange}
        onReset={handleResetFilters}
      />

      <ErrorAlert message={eventsQuery.error?.message} />

      {eventsQuery.isLoading ? (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {[1, 2, 3].map((slot) => (
            <div
              key={slot}
              className="h-80 rounded-3xl border border-border bg-surface animate-pulse"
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
              <EventCard key={event.id} event={event} />
            ))}
          </div>
        </section>
      )}
    </div>
  );
}
