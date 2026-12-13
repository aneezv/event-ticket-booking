import { Calendar, ChevronDown, LogOut, Search, Ticket } from 'lucide-react';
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
  const mainRef = useRef<HTMLElement>(null);

  // Scroll container is <main>, not the window, so route changes must reset it.
  useEffect(() => {
    if (mainRef.current) {
      mainRef.current.scrollTop = 0;
    }
  }, [location.pathname]);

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
  const homePath = isAdmin ? '/admin' : '/events';

  return (
    <div className="h-dvh md:h-screen overflow-hidden md:overflow-hidden bg-surface bg-prestiva-shell text-ink flex flex-col">
      <header
        className={
          isAdmin
            ? 'shrink-0 sticky top-0 z-40 bg-surface md:bg-transparent flex items-center justify-between gap-3 px-4 py-2.5 md:px-6 md:mx-4'
            : 'shrink-0 sticky top-0 z-40 bg-surface md:bg-transparent flex flex-wrap md:flex-nowrap items-center justify-between gap-x-3 gap-y-2.5 px-4 py-2.5 md:px-0 md:py-2.5'
        }
      >
        <div
          className={
            isAdmin
              ? 'shrink-0 flex items-center'
              : 'order-1 lg:w-64 shrink-0 md:pl-4 lg:px-5 flex items-center'
          }
        >
          <Link
            to={homePath}
            className="inline-flex items-center px-1 sm:px-2 rounded-xl focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent"
          >
            <img
              src="/images/eventpass-logo.png"
              alt="EventPass"
              className="h-11 sm:h-12 md:h-14 w-auto object-contain"
            />
          </Link>
        </div>

        <div
          className={
            isAdmin
              ? 'flex items-center justify-end gap-3'
              : 'contents md:flex md:order-2 md:flex-1 md:min-w-0 md:px-6 md:mr-4 md:items-center md:justify-between md:gap-3'
          }
        >
          <div
            className={
              isAdmin
                ? 'flex items-center justify-end gap-3'
                : 'contents md:flex md:w-full md:items-center md:justify-between md:gap-3'
            }
          >
            {!isAdmin && (
              <form
                role="search"
                onSubmit={handleSearchSubmit}
                className="relative order-3 md:order-none w-full md:flex-1 md:min-w-[200px] md:max-w-md"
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
            )}

            <div
              ref={menuContainerRef}
              className="order-2 md:order-none relative shrink-0 ml-auto"
            >
              <button
                type="button"
                aria-expanded={isUserMenuOpen}
                aria-label={`${user?.name ?? 'User'} menu`}
                onClick={() => setIsUserMenuOpen((prev) => !prev)}
                className="flex items-center gap-1.5 sm:gap-2.5 rounded-full border border-border bg-card px-1.5 py-1.5 sm:px-2.5 sm:pr-3 hover:bg-canvas transition cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent"
              >
                <span
                  aria-hidden="true"
                  className="inline-flex h-8 w-8 items-center justify-center rounded-full bg-accent/15 text-xs font-semibold text-accent"
                >
                  {getUserInitials(user?.name)}
                </span>
                <span className="hidden sm:block text-left leading-tight">
                  <span className="block text-sm font-semibold text-ink max-w-[110px] sm:max-w-[140px] truncate">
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
                <div className="absolute right-0 mt-2 w-56 rounded-2xl border border-border bg-card p-2 shadow-lg z-50">
                  {(user?.name || user?.email) && (
                    <div className="px-3 py-2 border-b border-border mb-1">
                      {user?.name && (
                        <div className="sm:hidden mb-0.5">
                          <p className="text-sm font-semibold text-ink truncate">
                            {user.name}
                          </p>
                          <p className="text-[11px] text-muted">
                            {roleSubtitle}
                          </p>
                        </div>
                      )}
                      {user?.email && (
                        <p className="text-xs text-muted truncate">
                          {user.email}
                        </p>
                      )}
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

      <div className="flex-1 flex flex-col lg:flex-row min-h-0">
        {!isAdmin && (
          <aside className="order-2 lg:order-1 fixed bottom-0 inset-x-0 z-30 lg:static w-full lg:w-64 shrink-0 md:overflow-y-auto bg-surface/95 backdrop-blur-md lg:bg-transparent lg:backdrop-blur-none border-t border-t-border lg:border-t-0 px-4 py-2 lg:px-5 lg:pb-5 lg:pt-2 flex flex-col justify-center lg:justify-start gap-3 lg:gap-6">
            <div className="space-y-4">
              <div>
                <p className="hidden lg:block px-3 mb-2 text-[11px] font-semibold uppercase tracking-wider text-muted">
                  Discover
                </p>
                <nav
                  aria-label="Discover"
                  className="flex items-center justify-around sm:justify-center gap-2 lg:block lg:space-y-1"
                >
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
            </div>
          </aside>
        )}

        <main
          ref={mainRef}
          className={`order-1 lg:order-2 flex-1 min-h-0 ${
            isAdmin
              ? 'mx-2 md:mx-4 pb-5 sm:pb-6'
              : 'mx-2 md:mx-4 lg:ml-0 md:mr-4 pb-24 lg:pb-6'
          } bg-canvas bg-prestiva-canvas rounded-tl-3xl rounded-tr-3xl border-t border-x border-border/70 px-4 pt-3 sm:px-6 sm:pt-4 overflow-y-auto`}
        >
          <div className="w-full">
            <Outlet />
          </div>
        </main>
      </div>
    </div>
  );
}
