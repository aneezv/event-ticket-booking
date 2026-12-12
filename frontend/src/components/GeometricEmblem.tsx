import type { ReactNode } from 'react';

export type PastelEmblemVariant = 'teal' | 'lilac' | 'sage' | 'rose';

interface EmblemConfig {
  badgeClass: string;
  svg: ReactNode;
}

const EMBLEM_MAP: Record<PastelEmblemVariant, EmblemConfig> = {
  teal: {
    badgeClass: 'bg-pastel-teal/25 text-[#2d8a81]',
    svg: (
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
  lilac: {
    badgeClass: 'bg-pastel-lilac/30 text-[#5f508c]',
    svg: (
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
  sage: {
    badgeClass: 'bg-pastel-sage/30 text-[#4c7031]',
    svg: (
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
  rose: {
    badgeClass: 'bg-pastel-rose/30 text-[#9c4c57]',
    svg: (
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
};

interface GeometricEmblemProps {
  variant: PastelEmblemVariant;
}

/**
 * Renders one of the four Prestiva pastel geometric badge icons used in category and metadata bento tiles.
 */
export function GeometricEmblem({ variant }: GeometricEmblemProps) {
  const { badgeClass, svg } = EMBLEM_MAP[variant];
  return (
    <span
      className={`inline-flex h-10 w-10 items-center justify-center rounded-2xl ${badgeClass}`}
    >
      {svg}
    </span>
  );
}
