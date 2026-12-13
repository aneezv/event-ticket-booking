import { useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { CategoryBrowser } from '../components/CategoryBrowser';
import { ErrorAlert } from '../components/ErrorAlert';
import { EventCard } from '../components/EventCard';
import { useEventsQuery } from '../hooks/use-events';
import type { EventSearchFilters } from '../types/event.types';

/**
 * Prestiva events discovery canvas featuring category browsing,
 * URL-synced topbar search, and the photo-first events grid.
 */
export function EventsDashboardPage() {
  const [searchParams] = useSearchParams();
  const [selectedCategory, setSelectedCategory] = useState('');

  const nameFilter = searchParams.get('name') ?? '';

  const filters: EventSearchFilters = {
    ...(selectedCategory ? { category: selectedCategory } : {}),
    ...(nameFilter ? { name: nameFilter } : {}),
  };

  const eventsQuery = useEventsQuery(filters);
  const events = eventsQuery.data ?? [];

  return (
    <div className="space-y-6">
      <CategoryBrowser
        selectedCategory={selectedCategory}
        onSelectCategory={setSelectedCategory}
      />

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
        <div className="rounded-3xl border border-border bg-surface p-10 text-center text-sm text-muted">
          No events match your current filters.
        </div>
      ) : (
        <section aria-label="All Events" className="space-y-3">
          <h2 className="text-xl sm:text-2xl font-semibold tracking-tight text-ink">
            All Events
          </h2>
          <div className="grid grid-cols-2 lg:grid-cols-3 gap-2.5 sm:gap-4">
            {events.map((event) => (
              <EventCard key={event.id} event={event} />
            ))}
          </div>
        </section>
      )}
    </div>
  );
}
