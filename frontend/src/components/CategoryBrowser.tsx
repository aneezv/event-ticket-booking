import {
  type LucideIcon,
  Music,
  Presentation,
  Theater,
  Trophy,
} from 'lucide-react';

interface CategoryTile {
  key: string;
  label: string;
  subtitle: string;
  badgeClass: string;
  Icon: LucideIcon;
}

const CATEGORY_TILES: CategoryTile[] = [
  {
    key: 'concert',
    label: 'Concerts',
    subtitle: 'Live music & festivals',
    badgeClass: 'bg-pastel-teal/30 text-teal-900',
    Icon: Music,
  },
  {
    key: 'conference',
    label: 'Conferences',
    subtitle: 'Tech summits & expos',
    badgeClass: 'bg-pastel-lilac/35 text-indigo-950',
    Icon: Presentation,
  },
  {
    key: 'sports',
    label: 'Sports',
    subtitle: 'Matches & tournaments',
    badgeClass: 'bg-pastel-sage/35 text-lime-950',
    Icon: Trophy,
  },
  {
    key: 'theatre',
    label: 'Theatre',
    subtitle: 'Stage shows & arts',
    badgeClass: 'bg-pastel-rose/35 text-rose-950',
    Icon: Theater,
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
  return (
    <section aria-label="Browse Categories" className="space-y-3">
      <div className="flex items-center justify-between">
        <h2 className="text-base font-semibold text-ink">Browse Categories</h2>
        {selectedCategory && (
          <button
            type="button"
            onClick={() => onSelectCategory('')}
            className="rounded-full border border-border bg-surface px-3 py-1 text-xs font-medium text-ink hover:bg-canvas transition cursor-pointer"
          >
            Browse All
          </button>
        )}
      </div>
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
        {CATEGORY_TILES.map(({ key, label, subtitle, badgeClass, Icon }) => {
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
                className={`inline-flex h-9 w-9 items-center justify-center rounded-xl ${badgeClass}`}
              >
                <Icon className="h-4 w-4" aria-hidden="true" />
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
