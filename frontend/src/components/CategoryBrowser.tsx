import { GeometricEmblem, type PastelEmblemVariant } from './GeometricEmblem';

interface CategoryTile {
  key: string;
  label: string;
  subtitle: string;
  emblemVariant: PastelEmblemVariant;
}

const CATEGORY_TILES: CategoryTile[] = [
  {
    key: 'concert',
    label: 'Concerts',
    subtitle: 'Live music & festivals',
    emblemVariant: 'teal',
  },
  {
    key: 'conference',
    label: 'Conferences',
    subtitle: 'Tech summits & expos',
    emblemVariant: 'lilac',
  },
  {
    key: 'sports',
    label: 'Sports',
    subtitle: 'Matches & tournaments',
    emblemVariant: 'sage',
  },
  {
    key: 'theatre',
    label: 'Theatre',
    subtitle: 'Stage shows & arts',
    emblemVariant: 'rose',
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
        <h2 className="text-xl sm:text-2xl font-semibold tracking-tight text-ink">
          Browse Categories
        </h2>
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
        {CATEGORY_TILES.map(({ key, label, subtitle, emblemVariant }) => {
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
                  ? 'border-ink bg-prestiva-card shadow-xs'
                  : 'border-border bg-prestiva-card hover:shadow-xs'
              }`}
            >
              <GeometricEmblem variant={emblemVariant} />
              <p className="mt-3 text-sm font-semibold text-ink">{label}</p>
              <p className="text-xs text-muted">{subtitle}</p>
            </button>
          );
        })}
      </div>
    </section>
  );
}
