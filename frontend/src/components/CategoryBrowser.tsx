import type { ReactNode } from 'react';

interface CategoryTile {
  key: string;
  label: string;
  subtitle: string;
  badgeClass: string;
  emblem: ReactNode;
}

const CATEGORY_TILES: CategoryTile[] = [
  {
    key: 'concert',
    label: 'Concerts',
    subtitle: 'Live music & festivals',
    badgeClass: 'bg-pastel-teal/25 text-[#2d8a81]',
    emblem: (
      <svg
        viewBox="0 0 24 24"
        className="h-5 w-5"
        fill="currentColor"
        aria-hidden="true"
      >
        <rect x="5" y="5" width="14" height="14" rx="2.5" />
        <rect
          x="5"
          y="5"
          width="14"
          height="14"
          rx="2.5"
          transform="rotate(45 12 12)"
        />
      </svg>
    ),
  },
  {
    key: 'conference',
    label: 'Conferences',
    subtitle: 'Tech summits & expos',
    badgeClass: 'bg-pastel-lilac/30 text-[#5f508c]',
    emblem: (
      <svg
        viewBox="0 0 24 24"
        className="h-5 w-5"
        fill="currentColor"
        aria-hidden="true"
      >
        <path d="M5 4.5a1 1 0 0 1 .8-.4h12.4a1 1 0 0 1 .82 1.56L13.7 12l5.32 6.34a1 1 0 0 1-.82 1.56H5.8a1 1 0 0 1-.82-1.56L10.3 12 4.98 5.66A1 1 0 0 1 5 4.5z" />
      </svg>
    ),
  },
  {
    key: 'sports',
    label: 'Sports',
    subtitle: 'Matches & tournaments',
    badgeClass: 'bg-pastel-sage/30 text-[#4c7031]',
    emblem: (
      <svg
        viewBox="0 0 24 24"
        className="h-5 w-5"
        fill="currentColor"
        aria-hidden="true"
      >
        <circle cx="12" cy="7" r="4" />
        <circle cx="17" cy="12" r="4" />
        <circle cx="12" cy="17" r="4" />
        <circle cx="7" cy="12" r="4" />
      </svg>
    ),
  },
  {
    key: 'theatre',
    label: 'Theatre',
    subtitle: 'Stage shows & arts',
    badgeClass: 'bg-pastel-rose/30 text-[#9c4c57]',
    emblem: (
      <svg
        viewBox="0 0 24 24"
        className="h-5 w-5"
        fill="currentColor"
        aria-hidden="true"
      >
        <g transform="rotate(45 12 12)">
          <circle cx="12" cy="7.2" r="4.1" />
          <circle cx="16.8" cy="12" r="4.1" />
          <circle cx="12" cy="16.8" r="4.1" />
          <circle cx="7.2" cy="12" r="4.1" />
        </g>
      </svg>
    ),
  },
];

interface CategoryBrowserProps {
  selectedCategory: string;
  onSelectCategory: (category: string) => void;
}

/**
 * Displays quick-select category tiles for filtering events by category.
 */
export function CategoryBrowser({
  selectedCategory,
  onSelectCategory,
}: CategoryBrowserProps) {
  const isAllSelected = selectedCategory.trim() === '';

  return (
    <section aria-label="Browse Categories" className="space-y-3">
      <div className="flex items-center justify-between gap-3">
        <h2 className="text-base font-semibold text-ink">Browse Categories</h2>
        <button
          type="button"
          aria-pressed={isAllSelected}
          onClick={() => onSelectCategory('')}
          className={`rounded-full border px-3.5 py-1 text-xs font-medium transition cursor-pointer ${
            isAllSelected
              ? 'border-ink bg-card text-ink shadow-xs'
              : 'border-border bg-surface text-muted hover:text-ink hover:bg-canvas'
          }`}
        >
          Browse All
        </button>
      </div>
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
        {CATEGORY_TILES.map(({ key, label, subtitle, badgeClass, emblem }) => {
          const isSelected =
            selectedCategory.trim().toLowerCase() === key.toLowerCase();
          return (
            <button
              key={key}
              type="button"
              aria-pressed={isSelected}
              onClick={() => onSelectCategory(isSelected ? '' : key)}
              className={`rounded-2xl border p-4 text-left transition cursor-pointer ${
                isSelected
                  ? 'border-ink bg-card shadow-xs'
                  : 'border-border bg-surface hover:bg-card'
              }`}
            >
              <span
                className={`inline-flex h-10 w-10 items-center justify-center rounded-2xl ${badgeClass}`}
              >
                {emblem}
              </span>
              <p className="mt-3 text-sm font-semibold text-ink">{label}</p>
              <p className="text-xs text-muted">{subtitle}</p>
            </button>
          );
        })}
      </div>
    </section>
  );
}
