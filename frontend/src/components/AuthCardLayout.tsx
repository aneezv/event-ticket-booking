import type { ReactNode } from 'react';

interface AuthCardLayoutProps {
  title: string;
  subtitle: string;
  footer: ReactNode;
  children: ReactNode;
}

/**
 * Centered EventPass editorial card shell shared by authentication pages.
 */
export function AuthCardLayout({
  title,
  subtitle,
  footer,
  children,
}: AuthCardLayoutProps) {
  return (
    <main className="min-h-screen bg-canvas bg-prestiva-canvas flex items-center justify-center p-4 sm:p-6">
      <div className="w-full max-w-md rounded-3xl border border-border bg-prestiva-card p-6 sm:p-8 shadow-sm space-y-6">
        <div className="space-y-3">
          <div className="flex justify-center">
            <img
              src="/images/eventpass-logo.png"
              alt="EventPass"
              className="h-16 w-auto object-contain"
            />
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
