import { Sparkles } from 'lucide-react';
import type { ReactNode } from 'react';

interface AuthCardLayoutProps {
  title: string;
  subtitle: string;
  footer: ReactNode;
  children: ReactNode;
}

/**
 * Centered Prestiva editorial card shell shared by authentication pages.
 */
export function AuthCardLayout({
  title,
  subtitle,
  footer,
  children,
}: AuthCardLayoutProps) {
  return (
    <main className="min-h-screen bg-canvas bg-prestiva-canvas flex items-center justify-center p-6">
      <div className="w-full max-w-md rounded-3xl border border-border bg-prestiva-card p-8 shadow-sm space-y-6">
        <div className="space-y-3">
          <div className="flex items-center gap-2.5">
            <span className="inline-flex h-9 w-9 items-center justify-center rounded-full bg-accent bg-prestiva-accent text-white shadow-xs">
              <Sparkles className="h-4 w-4" aria-hidden="true" />
            </span>
            <span className="text-lg font-semibold tracking-tight text-ink">
              Prestiva
            </span>
          </div>
          <div>
            <h1 className="text-2xl font-semibold tracking-tight text-ink">
              {title}
            </h1>
            <p className="mt-1 text-sm text-muted">{subtitle}</p>
          </div>
        </div>

        {children}

        <div className="border-t border-border pt-4 text-center text-sm text-muted">
          {footer}
        </div>
      </div>
    </main>
  );
}
