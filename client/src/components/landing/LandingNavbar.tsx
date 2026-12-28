import { ExternalLink, Menu, Moon, Sun, X } from 'lucide-react';
import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { useAuth } from '../../hooks/useAuth';
import { useTheme } from '../../hooks/useTheme';
import { cn } from '../../lib/utils';
import { BambooJungle, useBambooJungleMode } from '../bamboo-jungle';
import { RoadcodeLogo } from '../layout/RoadcodeLogo';
import { buttonVariants } from '../ui/button';

const NAV_LINKS = [
  { href: '#whats-new', label: "What's New" },
  { href: '#features', label: 'Features' },
  { href: '#zuno-ai', label: 'Zuno AI' },
  { href: '#faq', label: 'FAQ' },
] as const;

export function LandingNavbar() {
  const { user } = useAuth();
  const { isDark, toggleTheme } = useTheme();
  const [scrolled, setScrolled] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);
  const [bambooMode] = useBambooJungleMode();
  const showHeaderBamboo = bambooMode === 'header' || bambooMode === 'auto';

  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 12);
    onScroll();
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => window.removeEventListener('scroll', onScroll);
  }, []);

  useEffect(() => {
    if (!mobileOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setMobileOpen(false);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [mobileOpen]);

  return (
    <header
      className={cn(
        'sticky top-0 z-40 border-b border-[var(--rc-border)] bg-[var(--rc-surface)] transition-colors duration-200',
        scrolled && 'shadow-sm',
      )}
    >
      {showHeaderBamboo && (
        <BambooJungle
          orientation="horizontal"
          className="!absolute !inset-0 !h-full !w-full !rounded-none !border-0 !bg-transparent z-0"
        />
      )}
      <div className="relative z-10 mx-auto flex h-16 max-w-7xl items-center justify-between gap-4 px-4 sm:px-6 lg:px-8">
        <Link
          to="/"
          className="rounded-lg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--rc-primary)]"
        >
          <RoadcodeLogo />
        </Link>

        <nav
          aria-label="Primary"
          className="hidden items-center gap-6 text-sm font-medium text-[var(--rc-text-secondary)] lg:flex"
        >
          {NAV_LINKS.map((item) => (
            <Link
              key={item.href}
              to={`/${item.href}`}
              className="rounded-md px-1 py-1 transition-colors hover:text-[var(--rc-text)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--rc-primary)]"
            >
              {item.label}
            </Link>
          ))}
          <Link
            to="/explore"
            className="rounded-md px-1 py-1 transition-colors hover:text-[var(--rc-text)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--rc-primary)]"
          >
            Explore
          </Link>
          <Link
            to="/dsa-visualizer"
            className="rounded-md px-1 py-1 transition-colors hover:text-[var(--rc-text)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--rc-primary)]"
          >
            Visualizer
          </Link>
          <Link
            to="/study-material"
            className="rounded-md px-1 py-1 transition-colors hover:text-[var(--rc-text)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--rc-primary)]"
          >
            Study Material
          </Link>
          <Link
            to="/company-packs"
            className="rounded-md px-1 py-1 transition-colors hover:text-[var(--rc-text)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--rc-primary)]"
          >
            Company Packs
          </Link>
          <Link
            to="/jobs"
            className="rounded-md px-1 py-1 transition-colors hover:text-[var(--rc-text)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--rc-primary)]"
          >
            Jobs
          </Link>
        </nav>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={toggleTheme}
            aria-label={isDark ? 'Switch to light mode' : 'Switch to dark mode'}
            title={isDark ? 'Switch to light mode' : 'Switch to dark mode'}
            className="inline-flex size-9 items-center justify-center rounded-lg border border-[var(--rc-border)] bg-[var(--rc-surface)] text-[var(--rc-text-secondary)] transition-colors hover:bg-[var(--rc-wash)] hover:text-[var(--rc-text)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--rc-primary)]"
          >
            {isDark ? (
              <Sun className="size-4 text-[var(--rc-warning)]" aria-hidden="true" />
            ) : (
              <Moon className="size-4 text-[var(--rc-text)]" aria-hidden="true" />
            )}
          </button>

          <div className="hidden items-center gap-2 md:flex">
            {user ? (
              <Link to="/dashboard" className={cn(buttonVariants({ size: 'sm', variant: 'primary' }), 'h-9 px-4')}>
Dashboard
</Link>
            ) : (
              <>
                <Link to="/login" className={cn(buttonVariants({ size: 'sm', variant: 'ghost' }), 'h-9 px-3')}>
Sign In
</Link>
                <Link to="/register" className={cn(buttonVariants({ size: 'sm', variant: 'primary' }), 'h-9 px-4')}>
Get Started
</Link>
              </>
            )}
          </div>

          <button
            type="button"
            aria-expanded={mobileOpen}
            aria-controls="landing-mobile-menu"
            aria-label={mobileOpen ? 'Close navigation menu' : 'Open navigation menu'}
            onClick={() => setMobileOpen((prev) => !prev)}
            className="inline-flex size-9 items-center justify-center rounded-lg border border-[var(--rc-border)] bg-[var(--rc-surface)] text-[var(--rc-text)] transition-colors hover:bg-[var(--rc-wash)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--rc-primary)] lg:hidden"
          >
            {mobileOpen ? (
              <X className="size-4" aria-hidden="true" />
            ) : (
              <Menu className="size-4" aria-hidden="true" />
            )}
          </button>
        </div>
      </div>

      {/* Mobile Drawer */}
      {mobileOpen && (
        <div
          id="landing-mobile-menu"
          className="border-t border-[var(--rc-border)] bg-[var(--rc-surface)] px-4 pb-5 pt-3 shadow-elevated lg:hidden"
        >
          <nav aria-label="Mobile Navigation" className="flex flex-col space-y-1">
            {NAV_LINKS.map((item) => (
              <Link
                key={item.href}
                to={`/${item.href}`}
                onClick={() => setMobileOpen(false)}
                className="flex min-h-[44px] items-center rounded-lg px-3 text-sm font-medium text-[var(--rc-text-secondary)] transition-colors hover:bg-[var(--rc-wash)] hover:text-[var(--rc-text)]"
              >
                {item.label}
              </Link>
            ))}
            <Link
              to="/explore"
              onClick={() => setMobileOpen(false)}
              className="flex min-h-[44px] items-center rounded-lg px-3 text-sm font-medium text-[var(--rc-text-secondary)] transition-colors hover:bg-[var(--rc-wash)] hover:text-[var(--rc-text)]"
            >
              Explore Roadmaps
            </Link>
            <Link
              to="/dsa-visualizer"
              onClick={() => setMobileOpen(false)}
              className="flex min-h-[44px] items-center rounded-lg px-3 text-sm font-medium text-[var(--rc-text-secondary)] transition-colors hover:bg-[var(--rc-wash)] hover:text-[var(--rc-text)]"
            >
              DSA Pattern Visualizer
            </Link>
            <Link
              to="/study-material"
              onClick={() => setMobileOpen(false)}
              className="flex min-h-[44px] items-center rounded-lg px-3 text-sm font-medium text-[var(--rc-text-secondary)] transition-colors hover:bg-[var(--rc-wash)] hover:text-[var(--rc-text)]"
            >
              Study Material
            </Link>
            <Link
              to="/company-packs"
              onClick={() => setMobileOpen(false)}
              className="flex min-h-[44px] items-center rounded-lg px-3 text-sm font-medium text-[var(--rc-text-secondary)] transition-colors hover:bg-[var(--rc-wash)] hover:text-[var(--rc-text)]"
            >
              Company Packs
            </Link>
            <Link
              to="/jobs"
              onClick={() => setMobileOpen(false)}
              className="flex min-h-[44px] items-center rounded-lg px-3 text-sm font-medium text-[var(--rc-text-secondary)] transition-colors hover:bg-[var(--rc-wash)] hover:text-[var(--rc-text)]"
            >
              Latest Tech Jobs
            </Link>
            <Link
              to="/garden"
              onClick={() => setMobileOpen(false)}
              className="flex min-h-[44px] items-center rounded-lg px-3 text-sm font-medium text-[var(--rc-text-secondary)] transition-colors hover:bg-[var(--rc-wash)] hover:text-[var(--rc-text)]"
            >
              Roadcode Garden 2.0
            </Link>
            <Link
              to="/bamboo-run"
              onClick={() => setMobileOpen(false)}
              className="flex min-h-[44px] items-center rounded-lg px-3 text-sm font-medium text-[var(--rc-text-secondary)] transition-colors hover:bg-[var(--rc-wash)] hover:text-[var(--rc-text)]"
            >
              Bamboo Run 3D
            </Link>
            <a
              href="/docs"
              target="_blank"
              rel="noopener noreferrer"
              onClick={() => setMobileOpen(false)}
              className="flex min-h-[44px] items-center justify-between rounded-lg px-3 text-sm font-medium text-[var(--rc-text-secondary)] transition-colors hover:bg-[var(--rc-wash)] hover:text-[var(--rc-text)]"
            >
              <span>Docs</span>
              <ExternalLink className="size-3.5 opacity-70" aria-hidden="true" />
            </a>
          </nav>

          <div className="mt-4 flex flex-col gap-2 border-t border-[var(--rc-border)] pt-4">
            {user ? (
              <Link to="/dashboard" onClick={() => setMobileOpen(false)} className={cn(buttonVariants({ variant: 'primary' }), 'w-full')}>
Go to Dashboard
</Link>
            ) : (
              <>
                <Link to="/login" onClick={() => setMobileOpen(false)} className={cn(buttonVariants({ variant: 'outline' }), 'w-full')}>
Sign In
</Link>
                <Link to="/register" onClick={() => setMobileOpen(false)} className={cn(buttonVariants({ variant: 'primary' }), 'w-full')}>
Get Started
</Link>
              </>
            )}
          </div>
        </div>
      )}
    </header>
  );
}
