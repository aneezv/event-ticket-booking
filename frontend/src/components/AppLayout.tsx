import { Calendar, LogOut, ShieldCheck, Sparkles, Ticket } from 'lucide-react';
import { NavLink, Outlet } from 'react-router-dom';
import { useAuth } from '../hooks/use-auth';

function navLinkClassName({ isActive }: { isActive: boolean }): string {
  const base =
    'flex items-center gap-3 rounded-full px-3.5 py-2 text-sm font-medium transition';
  return isActive
    ? `${base} bg-card text-ink border border-border shadow-xs`
    : `${base} text-muted hover:text-ink hover:bg-card/60`;
}

export function AppLayout() {
  const { user, isAdmin, logout } = useAuth();

  return (
    <div className="min-h-screen bg-canvas text-ink flex flex-col md:flex-row">
      <aside className="w-full md:w-64 shrink-0 border-b md:border-b-0 md:border-r border-border bg-surface p-5 flex flex-col justify-between gap-6">
        <div className="space-y-6">
          <div className="flex items-center gap-2.5 px-2">
            <span className="inline-flex h-8 w-8 items-center justify-center rounded-full bg-accent text-white">
              <Sparkles className="h-4 w-4" />
            </span>
            <span className="text-lg font-semibold tracking-tight">
              Prestiva
            </span>
          </div>

          <div className="space-y-4">
            <div>
              <p className="px-3 mb-2 text-[11px] font-semibold uppercase tracking-wider text-muted">
                Discover
              </p>
              <nav aria-label="Discover" className="space-y-1">
                <NavLink to="/events" className={navLinkClassName}>
                  <Calendar className="h-4 w-4" />
                  Events
                </NavLink>
                <NavLink to="/bookings" className={navLinkClassName}>
                  <Ticket className="h-4 w-4" />
                  My Bookings
                </NavLink>
              </nav>
            </div>

            {isAdmin && (
              <div>
                <p className="px-3 mb-2 text-[11px] font-semibold uppercase tracking-wider text-muted">
                  Management
                </p>
                <nav aria-label="Management" className="space-y-1">
                  <NavLink to="/admin" className={navLinkClassName}>
                    <ShieldCheck className="h-4 w-4" />
                    Admin Panel
                  </NavLink>
                </nav>
              </div>
            )}
          </div>
        </div>

        <div className="rounded-2xl border border-border bg-card p-3.5 space-y-3">
          <div>
            <p className="text-sm font-semibold text-ink truncate">
              {user?.name}
            </p>
            <p className="text-xs text-muted capitalize">
              {user?.role} account
            </p>
          </div>
          <button
            type="button"
            onClick={logout}
            className="w-full inline-flex items-center justify-center gap-2 rounded-full border border-border bg-surface px-3 py-1.5 text-xs font-medium text-ink hover:bg-canvas transition cursor-pointer"
          >
            <LogOut className="h-3.5 w-3.5" />
            Sign Out
          </button>
        </div>
      </aside>

      <main className="flex-1 p-6 md:p-8 overflow-y-auto">
        <div className="mx-auto max-w-6xl rounded-3xl border border-border bg-card/70 p-6 md:p-8 shadow-xs">
          <Outlet />
        </div>
      </main>
    </div>
  );
}
