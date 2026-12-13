import {
  Calendar,
  ChevronDown,
  LogOut,
  Search,
  ShieldCheck,
  Sparkles,
  Ticket,
} from 'lucide-react';
import {
  type ChangeEvent,
  type FormEvent,
  useEffect,
  useRef,
  useState,
} from 'react';
import {
  Link,
  NavLink,
  Outlet,
  useLocation,
  useNavigate,
  useSearchParams,
} from 'react-router-dom';
import { useAuth } from '../hooks/use-auth';

function navLinkClassName({ isActive }: { isActive: boolean }): string {
  const base =
    'flex items-center gap-3 rounded-full px-3.5 py-2 text-sm font-medium transition';
  return isActive
    ? `${base} bg-prestiva-card text-ink border border-border shadow-xs`
    : `${base} text-muted hover:text-ink hover:bg-card/60`;
}

function getUserInitials(name: string | undefined): string {
  const parts = (name ?? '').trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) {
    return 'U';
  }
  if (parts.length === 1) {
    return parts[0][0].toUpperCase();
  }
  return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
}

/**
 * Two-zone Prestiva application shell with left navigation sidebar,
 * top header search bar synced to `/events?name=`, and user profile menu.
 */
export function AppLayout() {
  const { user, isAdmin, logout } = useAuth();
  const location = useLocation();
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();

  const isEventsRoute = location.pathname === '/events';
  const urlNameQuery = isEventsRoute ? (searchParams.get('name') ?? '') : '';

  const [searchInput, setSearchInput] = useState(urlNameQuery);
  const [prevSyncKey, setPrevSyncKey] = useState(
    `${location.pathname}|${urlNameQuery}`,
  );
  const [isUserMenuOpen, setIsUserMenuOpen] = useState(false);
  const [prevPathname, setPrevPathname] = useState(location.pathname);

  const menuContainerRef = useRef<HTMLDivElement>(null);

  const currentSyncKey = `${location.pathname}|${urlNameQuery}`;
  if (currentSyncKey !== prevSyncKey) {
    setPrevSyncKey(currentSyncKey);
    if (isEventsRoute) {
      if (searchInput.trim() !== urlNameQuery) {
        setSearchInput(urlNameQuery);
      }
    } else {
      setSearchInput('');
    }
  }

  if (location.pathname !== prevPathname) {
    setPrevPathname(location.pathname);
    if (isUserMenuOpen) {
      setIsUserMenuOpen(false);
    }
  }

  useEffect(() => {
    if (!isUserMenuOpen) {
      return;
    }

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setIsUserMenuOpen(false);
      }
    };

    const handlePointerDown = (event: MouseEvent) => {
      if (
        menuContainerRef.current &&
        !menuContainerRef.current.contains(event.target as Node)
      ) {
        setIsUserMenuOpen(false);
      }
    };

    document.addEventListener('keydown', handleKeyDown);
    document.addEventListener('mousedown', handlePointerDown);

    return () => {
      document.removeEventListener('keydown', handleKeyDown);
      document.removeEventListener('mousedown', handlePointerDown);
    };
  }, [isUserMenuOpen]);

  const updateEventsNameParam = (rawQuery: string) => {
    const trimmed = rawQuery.trim();
    const nextParams = new URLSearchParams(searchParams);
    if (trimmed) {
      nextParams.set('name', trimmed);
    } else {
      nextParams.delete('name');
    }
    setSearchParams(nextParams, { replace: true });
  };

  const handleSearchChange = (event: ChangeEvent<HTMLInputElement>) => {
    const nextValue = event.target.value;
    setSearchInput(nextValue);

    if (isEventsRoute) {
      updateEventsNameParam(nextValue);
    }
  };

  const handleSearchSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const trimmed = searchInput.trim();
    setSearchInput(trimmed);

    if (isEventsRoute) {
      updateEventsNameParam(trimmed);
      return;
    }

    if (trimmed) {
      const params = new URLSearchParams({ name: trimmed });
      navigate(`/events?${params.toString()}`);
    } else {
      navigate('/events');
    }
  };

  const handleSignOut = () => {
    setIsUserMenuOpen(false);
    logout();
  };

  const roleSubtitle = isAdmin ? 'Admin account' : 'Member account';

  return (
    <div className="min-h-screen md:h-screen md:overflow-hidden bg-surface bg-prestiva-shell text-ink flex flex-col">
      <header className="shrink-0 sticky top-0 z-20 bg-surface/90 backdrop-blur-xs md:bg-transparent md:backdrop-blur-none flex flex-wrap md:flex-nowrap items-center justify-between gap-3 px-4 py-2.5 md:px-0 md:py-2.5">
        <div className="md:w-64 shrink-0 md:px-5 flex items-center">
          <Link
            to="/events"
            className="flex items-center gap-2.5 px-2 rounded-full focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent"
          >
            <span
              aria-hidden="true"
              className="inline-flex h-8 w-8 items-center justify-center rounded-full bg-accent bg-prestiva-accent text-white shadow-xs"
            >
              <Sparkles className="h-4 w-4" />
            </span>
            <span className="text-lg font-semibold tracking-tight text-ink">
              Prestiva
            </span>
          </Link>
        </div>

        <div className="flex-1 min-w-0 px-2 md:px-6 md:mr-4 flex items-center justify-between gap-3">
          <div className="w-full flex flex-wrap items-center justify-between gap-3">
            <form
              role="search"
              onSubmit={handleSearchSubmit}
              className="relative flex-1 min-w-[200px] max-w-md"
            >
              <Search
                aria-hidden="true"
                className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-muted"
              />
              <input
                type="search"
                aria-label="Search events"
                value={searchInput}
                onChange={handleSearchChange}
                placeholder="Search events..."
                className="w-full rounded-full border border-border bg-card py-2 pl-10 pr-4 text-sm text-ink placeholder:text-muted focus:border-accent focus:outline-none focus:ring-2 focus:ring-accent/20"
              />
            </form>

            <div ref={menuContainerRef} className="relative shrink-0">
              <button
                type="button"
                aria-expanded={isUserMenuOpen}
                onClick={() => setIsUserMenuOpen((prev) => !prev)}
                className="flex items-center gap-2.5 rounded-full border border-border bg-card px-2.5 py-1.5 pr-3 hover:bg-canvas transition cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent"
              >
                <span
                  aria-hidden="true"
                  className="inline-flex h-8 w-8 items-center justify-center rounded-full bg-accent/15 text-xs font-semibold text-accent"
                >
                  {getUserInitials(user?.name)}
                </span>
                <span className="text-left leading-tight">
                  <span className="block text-sm font-semibold text-ink max-w-[140px] truncate">
                    {user?.name}
                  </span>{' '}
                  <span className="block text-[11px] text-muted">
                    {roleSubtitle}
                  </span>
                </span>
                <ChevronDown
                  aria-hidden="true"
                  className={`h-4 w-4 text-muted transition-transform ${isUserMenuOpen ? 'rotate-180' : ''}`}
                />
              </button>

              {isUserMenuOpen && (
                <div className="absolute right-0 mt-2 w-56 rounded-2xl border border-border bg-card p-2 shadow-lg z-30">
                  {user?.email && (
                    <div className="px-3 py-2 border-b border-border mb-1">
                      <p className="text-xs text-muted truncate">
                        {user.email}
                      </p>
                    </div>
                  )}
                  <button
                    type="button"
                    onClick={handleSignOut}
                    className="w-full flex items-center gap-2.5 rounded-xl px-3 py-2 text-sm font-medium text-ink hover:bg-canvas transition cursor-pointer"
                  >
                    <LogOut aria-hidden="true" className="h-4 w-4 text-muted" />
                    Sign Out
                  </button>
                </div>
              )}
            </div>
          </div>
        </div>
      </header>

      <div className="flex-1 flex flex-col md:flex-row min-h-0">
        <aside className="w-full md:w-64 shrink-0 md:overflow-y-auto px-5 pb-5 pt-2 flex flex-col gap-6">
          <div className="space-y-4">
            <div>
              <p className="px-3 mb-2 text-[11px] font-semibold uppercase tracking-wider text-muted">
                Discover
              </p>
              <nav aria-label="Discover" className="space-y-1">
                <NavLink to="/events" className={navLinkClassName}>
                  <Calendar className="h-4 w-4" aria-hidden="true" />
                  Events
                </NavLink>
                <NavLink to="/bookings" className={navLinkClassName}>
                  <Ticket className="h-4 w-4" aria-hidden="true" />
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
                    <ShieldCheck className="h-4 w-4" aria-hidden="true" />
                    Admin Panel
                  </NavLink>
                </nav>
              </div>
            )}
          </div>
        </aside>

        <main className="flex-1 min-h-0 mx-2 md:mx-0 md:mr-4 bg-canvas bg-prestiva-canvas rounded-tl-3xl rounded-tr-3xl border-t border-x border-border/70 px-4 pt-3 pb-5 sm:px-6 sm:pt-4 sm:pb-6 overflow-y-auto">
          <div className="w-full">
            <Outlet />
          </div>
        </main>
      </div>
    </div>
  );
}
