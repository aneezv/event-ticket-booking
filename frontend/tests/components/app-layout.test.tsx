import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, Route, Routes, useLocation } from 'react-router-dom';
import { describe, expect, it, vi } from 'vitest';
import { AppLayout } from '../../src/components/AppLayout';
import { AuthContext, AuthContextValue } from '../../src/context/AuthContext';
import type { PublicUser } from '../../src/types/auth.types';

const memberUser: PublicUser = {
  id: 'user-1',
  name: 'Alex Harry',
  email: 'alex@example.com',
  role: 'user',
};

const adminUser: PublicUser = {
  id: 'admin-1',
  name: 'Ada Admin',
  email: 'ada@example.com',
  role: 'admin',
};

function LocationProbe() {
  const location = useLocation();
  return (
    <div data-testid="location-display">
      {`${location.pathname}${location.search}`}
    </div>
  );
}

interface RenderAppLayoutOptions {
  user?: PublicUser;
  initialEntries?: string[];
  logout?: () => void;
}

function renderAppLayout({
  user = memberUser,
  initialEntries = ['/events'],
  logout = vi.fn(),
}: RenderAppLayoutOptions = {}) {
  const authValue: AuthContextValue = {
    user,
    token: 'test-token',
    isAuthenticated: true,
    isAdmin: user.role === 'admin',
    setSession: vi.fn(),
    logout,
  };

  return {
    logout,
    ...render(
      <MemoryRouter initialEntries={initialEntries}>
        <AuthContext.Provider value={authValue}>
          <Routes>
            <Route element={<AppLayout />}>
              <Route path="/events" element={<LocationProbe />} />
              <Route path="/bookings" element={<LocationProbe />} />
              <Route path="/admin" element={<LocationProbe />} />
            </Route>
          </Routes>
        </AuthContext.Provider>
      </MemoryRouter>,
    ),
  };
}

describe('AppLayout', () => {
  it('renders EventPass brand logo link to /events, Discover links, and hides Admin Panel for non-admin users', () => {
    renderAppLayout({ user: memberUser });

    const brandLink = screen.getByRole('link', { name: /eventpass/i });
    expect(brandLink).toHaveAttribute('href', '/events');
    const logoImg = screen.getByRole('img', { name: 'EventPass' });
    expect(logoImg).toHaveAttribute('src', '/images/eventpass-logo.png');
    expect(logoImg.className).toContain('md:h-14');
    expect(screen.queryByText(/prestiva/i)).not.toBeInTheDocument();

    expect(
      screen.getByRole('navigation', { name: 'Discover' }),
    ).toBeInTheDocument();
    expect(screen.getByRole('link', { name: /^events$/i })).toHaveAttribute(
      'href',
      '/events',
    );
    expect(screen.getByRole('link', { name: /my bookings/i })).toHaveAttribute(
      'href',
      '/bookings',
    );

    expect(
      screen.queryByRole('navigation', { name: 'Management' }),
    ).not.toBeInTheDocument();
    expect(
      screen.queryByRole('link', { name: /admin panel/i }),
    ).not.toBeInTheDocument();
  });

  it('omits sidebar and search bar when user is admin, links logo to /admin, and uses full-width margins', () => {
    renderAppLayout({ user: adminUser, initialEntries: ['/admin'] });

    expect(document.querySelector('aside')).toBeNull();
    expect(screen.queryByRole('navigation')).not.toBeInTheDocument();
    expect(screen.queryByRole('search')).not.toBeInTheDocument();

    const brandLink = screen.getByRole('link', { name: /eventpass/i });
    expect(brandLink).toHaveAttribute('href', '/admin');
    expect(screen.getByRole('main').className).toContain('md:mx-4');
    expect(screen.getByText('Admin account')).toBeInTheDocument();
  });

  it('syncs top search input with ?name= on /events while preserving other query params', async () => {
    const user = userEvent.setup();
    renderAppLayout({
      initialEntries: ['/events?category=concert&name=Symphony'],
    });

    const searchInput = screen.getByRole('searchbox', {
      name: /search events/i,
    });
    expect(searchInput).toHaveValue('Symphony');

    await user.clear(searchInput);
    expect(screen.getByTestId('location-display')).toHaveTextContent(
      '/events?category=concert',
    );

    await user.type(searchInput, 'Jazz Night');
    expect(searchInput).toHaveValue('Jazz Night');
    expect(screen.getByTestId('location-display')).toHaveTextContent(
      '/events?category=concert&name=Jazz+Night',
    );
  });

  it('submits top search from /bookings and navigates to /events?name=Jazz (or /events when blank)', async () => {
    const user = userEvent.setup();
    renderAppLayout({ initialEntries: ['/bookings'] });

    const searchInput = screen.getByRole('searchbox', {
      name: /search events/i,
    });
    expect(searchInput).toHaveValue('');

    await user.type(searchInput, '  Jazz  {Enter}');
    expect(screen.getByTestId('location-display')).toHaveTextContent(
      '/events?name=Jazz',
    );
    expect(searchInput).toHaveValue('Jazz');
  });

  it('navigates to /events without ?name= when submitting blank search from /bookings', async () => {
    const user = userEvent.setup();
    renderAppLayout({ initialEntries: ['/bookings'] });

    const searchInput = screen.getByRole('searchbox', {
      name: /search events/i,
    });
    await user.type(searchInput, '   {Enter}');

    expect(screen.getByTestId('location-display')).toHaveTextContent('/events');
    expect(screen.getByTestId('location-display').textContent).not.toContain(
      '?name=',
    );
  });

  it('renders user pill, toggles menu on click, closes on Escape or outside click, and calls logout on Sign Out', async () => {
    const user = userEvent.setup();
    const logout = vi.fn();
    renderAppLayout({ user: memberUser, logout });

    expect(screen.getByText('AH')).toBeInTheDocument();
    expect(screen.getByText('Alex Harry')).toBeInTheDocument();
    expect(screen.getByText('Member account')).toBeInTheDocument();
    expect(
      screen.queryByRole('button', { name: /sign out/i }),
    ).not.toBeInTheDocument();

    const trigger = screen.getByRole('button', { name: /alex harry/i });
    const triggerTextWrapper = screen.getByText('Member account').parentElement;
    expect(triggerTextWrapper?.className ?? '').toContain('hidden');
    expect(triggerTextWrapper?.className ?? '').toContain('sm:block');
    expect(trigger).toHaveAttribute('aria-expanded', 'false');
    expect(trigger).not.toHaveAttribute('aria-haspopup');
    expect(screen.queryByText(memberUser.email)).not.toBeInTheDocument();

    await user.click(trigger);
    expect(trigger).toHaveAttribute('aria-expanded', 'true');
    const emailNode = screen.getByText(memberUser.email);
    expect(emailNode).toBeInTheDocument();
    expect(emailNode.parentElement).toHaveTextContent(memberUser.name);
    expect(emailNode.parentElement).toHaveTextContent('Member account');
    expect(emailNode.previousElementSibling?.className ?? '').toContain(
      'sm:hidden',
    );
    expect(
      screen.getByRole('button', { name: /sign out/i }),
    ).toBeInTheDocument();

    await user.keyboard('{Escape}');
    expect(trigger).toHaveAttribute('aria-expanded', 'false');
    expect(
      screen.queryByRole('button', { name: /sign out/i }),
    ).not.toBeInTheDocument();

    await user.click(trigger);
    expect(
      screen.getByRole('button', { name: /sign out/i }),
    ).toBeInTheDocument();
    await user.click(document.body);
    expect(
      screen.queryByRole('button', { name: /sign out/i }),
    ).not.toBeInTheDocument();

    await user.click(trigger);
    await user.click(screen.getByRole('button', { name: /sign out/i }));
    expect(logout).toHaveBeenCalledTimes(1);
  });

  it('renders unified sidebar + topbar shell with curved top-left content intersection and no outer page card', () => {
    renderAppLayout({ user: memberUser });

    const header = screen.getByRole('banner');
    const topBarContentWrapper =
      screen.getByRole('search').parentElement?.parentElement;
    const aside = document.querySelector('aside');
    const main = screen.getByRole('main');
    const outletProbe = screen.getByTestId('location-display');

    expect(aside).not.toBeNull();
    expect(aside?.className).not.toContain('border-r');
    expect(aside?.className).not.toContain('border-b');
    expect(header.className).not.toContain('border-b');
    expect(topBarContentWrapper?.className ?? '').toContain('md:mr-4');
    expect(topBarContentWrapper?.className ?? '').toContain('md:px-6');
    expect(main.className).toContain('rounded-tl-3xl');
    expect(main.className).toContain('rounded-tr-3xl');
    expect(main.className).toContain('md:mr-4');
    expect(main.className).toContain('border-x');
    expect(main.className).toContain('bg-canvas');
    expect(main.className).toContain('bg-prestiva-canvas');
    expect(header.parentElement?.className ?? '').toContain(
      'bg-prestiva-shell',
    );
    const brandLink = screen.getByRole('link', { name: /eventpass/i });
    expect(brandLink).toHaveAttribute('href', '/events');
    expect(screen.getByRole('img', { name: 'EventPass' })).toHaveAttribute(
      'src',
      '/images/eventpass-logo.png',
    );
    expect(outletProbe.parentElement?.className ?? '').not.toContain(
      'rounded-3xl',
    );
    expect(outletProbe.parentElement?.className ?? '').not.toContain(
      'border-border',
    );
    expect(outletProbe.parentElement?.className ?? '').toContain('w-full');
    expect(outletProbe.parentElement?.className ?? '').not.toContain(
      'max-w-6xl',
    );
    expect(outletProbe.parentElement?.className ?? '').not.toContain('mx-auto');
  });

  it('pins sidebar and topbar in a viewport shell so scrolling only affects main content', () => {
    renderAppLayout({ user: memberUser });

    const header = screen.getByRole('banner');
    const shellRoot = header.parentElement;
    const aside = document.querySelector('aside');
    const main = screen.getByRole('main');
    const bodyRow = main.parentElement;

    expect(shellRoot?.className ?? '').toContain('h-dvh');
    expect(shellRoot?.className ?? '').toMatch(
      /(?:^|\s)overflow-hidden(?:\s|$)/,
    );
    expect(shellRoot?.className ?? '').toContain('md:h-screen');
    expect(shellRoot?.className ?? '').toContain('md:overflow-hidden');
    expect(header.className).toContain('shrink-0');
    expect(header.className).toContain('sticky');
    expect(header.className).toContain('top-0');
    expect(header.className).toContain('z-40');
    expect(header.className).not.toContain('bg-surface/90');
    expect(header.className).not.toContain('backdrop-blur-xs');
    expect(aside?.className ?? '').toContain('shrink-0');
    expect(aside?.className ?? '').toContain('fixed');
    expect(aside?.className ?? '').toContain('bottom-0');
    expect(aside?.className ?? '').toContain('lg:static');
    expect(aside?.className ?? '').toContain('lg:order-1');
    expect(aside?.className ?? '').toContain('md:overflow-y-auto');
    expect(bodyRow?.className ?? '').toContain('min-h-0');
    expect(main.className).toContain('min-h-0');
    expect(main.className).toContain('overflow-y-auto');
    expect(main.className).toContain('lg:order-2');
    expect(main.className).toContain('pb-24');
    expect(main.className).toContain('lg:pb-6');
  });
});
