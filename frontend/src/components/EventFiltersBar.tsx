import { RotateCcw, Search } from 'lucide-react';
import type { EventSearchFilters } from '../types/event.types';

interface EventFiltersBarProps {
  filters: EventSearchFilters;
  onChange: (next: EventSearchFilters) => void;
  onReset: () => void;
}

const inputClass =
  'w-full rounded-full border border-border bg-card px-4 py-2 text-sm text-ink placeholder:text-muted focus:border-accent focus:outline-none focus:ring-2 focus:ring-accent/20';

/**
 * Multi-criteria filter bar for narrowing events by name, venue, category, price, and date range.
 */
export function EventFiltersBar({
  filters,
  onChange,
  onReset,
}: EventFiltersBarProps) {
  const updateField = <K extends keyof EventSearchFilters>(
    key: K,
    value: EventSearchFilters[K],
  ) => {
    onChange({ ...filters, [key]: value });
  };

  return (
    <div className="rounded-3xl border border-border bg-surface p-4 md:p-5 space-y-3.5">
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
        <div>
          <label
            htmlFor="filter-name"
            className="block text-xs font-medium text-muted mb-1.5 pl-1"
          >
            Event Name
          </label>
          <div className="relative">
            <Search
              className="h-3.5 w-3.5 text-muted absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none"
              aria-hidden="true"
            />
            <input
              id="filter-name"
              type="text"
              placeholder="Search events..."
              value={filters.name ?? ''}
              onChange={(e) => updateField('name', e.target.value)}
              className={`${inputClass} pl-9`}
            />
          </div>
        </div>

        <div>
          <label
            htmlFor="filter-venue"
            className="block text-xs font-medium text-muted mb-1.5 pl-1"
          >
            Venue
          </label>
          <input
            id="filter-venue"
            type="text"
            placeholder="Any city or venue"
            value={filters.venue ?? ''}
            onChange={(e) => updateField('venue', e.target.value)}
            className={inputClass}
          />
        </div>

        <div>
          <label
            htmlFor="filter-category"
            className="block text-xs font-medium text-muted mb-1.5 pl-1"
          >
            Category
          </label>
          <input
            id="filter-category"
            type="text"
            placeholder="e.g. concert"
            value={filters.category ?? ''}
            onChange={(e) => updateField('category', e.target.value)}
            className={inputClass}
          />
        </div>

        <div className="grid grid-cols-2 gap-2">
          <div>
            <label
              htmlFor="filter-min-price"
              className="block text-xs font-medium text-muted mb-1.5 pl-1"
            >
              Min Price
            </label>
            <input
              id="filter-min-price"
              type="number"
              min="0"
              step="0.01"
              placeholder="0"
              value={
                typeof filters.minPrice === 'number' &&
                Number.isFinite(filters.minPrice)
                  ? filters.minPrice
                  : ''
              }
              onChange={(e) =>
                updateField(
                  'minPrice',
                  e.target.value === '' ? undefined : Number(e.target.value),
                )
              }
              className={inputClass}
            />
          </div>
          <div>
            <label
              htmlFor="filter-max-price"
              className="block text-xs font-medium text-muted mb-1.5 pl-1"
            >
              Max Price
            </label>
            <input
              id="filter-max-price"
              type="number"
              min="0"
              step="0.01"
              placeholder="Any"
              value={
                typeof filters.maxPrice === 'number' &&
                Number.isFinite(filters.maxPrice)
                  ? filters.maxPrice
                  : ''
              }
              onChange={(e) =>
                updateField(
                  'maxPrice',
                  e.target.value === '' ? undefined : Number(e.target.value),
                )
              }
              className={inputClass}
            />
          </div>
        </div>
      </div>

      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3">
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 flex-1 max-w-lg">
          <div>
            <label
              htmlFor="filter-start-date"
              className="block text-xs font-medium text-muted mb-1.5 pl-1"
            >
              From Date
            </label>
            <input
              id="filter-start-date"
              type="date"
              value={filters.startDate ?? ''}
              onChange={(e) => updateField('startDate', e.target.value)}
              className={inputClass}
            />
          </div>
          <div>
            <label
              htmlFor="filter-end-date"
              className="block text-xs font-medium text-muted mb-1.5 pl-1"
            >
              To Date
            </label>
            <input
              id="filter-end-date"
              type="date"
              value={filters.endDate ?? ''}
              onChange={(e) => updateField('endDate', e.target.value)}
              className={inputClass}
            />
          </div>
        </div>

        <button
          type="button"
          onClick={onReset}
          className="inline-flex items-center gap-1.5 rounded-full border border-border bg-card px-4 py-2 text-xs font-medium text-ink hover:bg-canvas transition cursor-pointer self-start sm:self-auto"
        >
          <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
          Reset Filters
        </button>
      </div>
    </div>
  );
}
