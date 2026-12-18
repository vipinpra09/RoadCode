import { ExternalLink, Menu, Moon, Sun, X } from 'lucide-react';
import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { useAuth } from '../../hooks/useAuth';
import { useTheme } from '../../hooks/useTheme';
import { cn } from '../../lib/utils';
import { RoadcodeLogo } from '../layout/RoadcodeLogo';
import { Button } from '../ui/button';

const NAV_LINKS = [
  { href: '#features', label: 'Features' },
  { href: '#how-it-works', label: 'How It Works' },
  { href: '#zuno-ai', label: 'Zuno AI' },
  { href: '#plans', label: 'Plans' },
  { href: '#faq', label: 'FAQ' },
] as const;

export function LandingNavbar() {
  const { user } = useAuth();
  const { isDark, toggleTheme } = useTheme();
  const [scrolled, setScrolled] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);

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
        'sticky top-0 z-40 transition-all duration-200',
        scrolled
          ? 'border-b border-[var(--rc-border)] bg-[var(--rc-surface)]/85 backdrop-blur-xl shadow-2xs'
          : 'border-b border-transparent bg-[var(--rc-bg)]/80 backdrop-blur-md',
      )}
    >
      <div className="mx-auto flex h-16 max-w-7xl items-center justify-between px-4 sm:px-6 lg:px-8">
        <Link
          to="/"
          className="rounded-xl focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--rc-primary)]"
        >
          <RoadcodeLogo />
        </Link>

        <nav
          aria-label="Primary"
          className="hidden items-center gap-7 text-[14px] font-medium text-[var(--rc-text-secondary)] md:flex"
        >
          {NAV_LINKS.map((item) => (
            <a
              key={item.href}
              href={item.href}
              className="rounded-md px-1 py-1 transition-colors hover:text-[var(--rc-text)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--rc-primary)]"
            >
              {item.label}
            </a>
          ))}
          <a
            href="/docs"
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-1 rounded-md px-1 py-1 transition-colors hover:text-[var(--rc-text)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--rc-primary)]"
          >
            <span>Docs</span>
            <ExternalLink className="h-3 w-3 opacity-70" aria-hidden="true" />
          </a>
        </nav>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={toggleTheme}
            aria-label={isDark ? 'Switch to Light Mode' : 'Switch to Dark Mode'}
            title={isDark ? 'Switch to Light Mode' : 'Switch to Dark Mode'}
            className="inline-flex h-9 items-center gap-1.5 rounded-[6px] border border-[var(--rc-border)] bg-[var(--rc-surface)] px-2.5 text-xs font-semibold text-[var(--rc-text-secondary)] transition-colors hover:bg-[var(--rc-bg-secondary)] hover:text-[var(--rc-text)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--rc-primary)]"
          >
            {isDark ? (
              <>
                <Sun className="h-3.5 w-3.5 text-amber-400" aria-hidden="true" />
                <span className="hidden sm:inline">Light</span>
              </>
            ) : (
              <>
                <Moon className="h-3.5 w-3.5 text-[var(--rc-primary)]" aria-hidden="true" />
                <span className="hidden sm:inline">Dark</span>
              </>
            )}
          </button>

          <div className="hidden items-center gap-2 md:flex">
            {user ? (
              <Link to="/dashboard">
                <Button className="rounded-[6px] bg-[var(--rc-text)] text-[var(--rc-bg)] shadow-none hover:opacity-90">
                  Go to Dashboard
                </Button>
              </Link>
            ) : (
              <>
                <Link to="/login">
                  <Button
                    variant="ghost"
                    className="rounded-[6px] text-[var(--rc-text-secondary)] hover:text-[var(--rc-text)]"
                  >
                    Login
                  </Button>
                </Link>
                <Link to="/register">
                  <Button className="rounded-[6px] bg-[var(--rc-text)] text-[var(--rc-bg)] shadow-none hover:opacity-90">
                    Get Started
                  </Button>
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
            className="inline-flex h-9 w-9 items-center justify-center rounded-[6px] border border-[var(--rc-border)] bg-[var(--rc-surface)] text-[var(--rc-text)] transition-colors hover:bg-[var(--rc-bg-secondary)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--rc-primary)] md:hidden"
          >
            {mobileOpen ? (
              <X className="h-4 w-4" aria-hidden="true" />
            ) : (
              <Menu className="h-4 w-4" aria-hidden="true" />
            )}
          </button>
        </div>
      </div>

      {/* Mobile Drawer */}
      {mobileOpen && (
        <div
          id="landing-mobile-menu"
          className="border-t border-[var(--rc-border)] bg-[var(--rc-surface)] px-4 pb-5 pt-3 shadow-elevated md:hidden"
        >
          <nav aria-label="Mobile Navigation" className="flex flex-col space-y-1">
            {NAV_LINKS.map((item) => (
              <a
                key={item.href}
                href={item.href}
                onClick={() => setMobileOpen(false)}
                className="flex min-h-[44px] items-center rounded-xl px-3 text-sm font-medium text-[var(--rc-text-secondary)] transition-colors hover:bg-[var(--rc-bg-secondary)] hover:text-[var(--rc-text)]"
              >
                {item.label}
              </a>
            ))}
            <a
              href="/docs"
              target="_blank"
              rel="noopener noreferrer"
              onClick={() => setMobileOpen(false)}
              className="flex min-h-[44px] items-center justify-between rounded-xl px-3 text-sm font-medium text-[var(--rc-text-secondary)] transition-colors hover:bg-[var(--rc-bg-secondary)] hover:text-[var(--rc-text)]"
            >
              <span>Docs</span>
              <ExternalLink className="h-3.5 w-3.5 opacity-70" aria-hidden="true" />
            </a>
          </nav>

          <div className="mt-4 flex flex-col gap-2.5 border-t border-[var(--rc-border)] pt-4">
            {user ? (
              <Link to="/dashboard" onClick={() => setMobileOpen(false)}>
                <Button className="w-full rounded-[6px] bg-[var(--rc-text)] text-[var(--rc-bg)] shadow-none hover:opacity-90">
                  Go to Dashboard
                </Button>
              </Link>
            ) : (
              <>
                <Link to="/login" onClick={() => setMobileOpen(false)}>
                  <Button variant="outline" className="w-full rounded-[6px]">
                    Login
                  </Button>
                </Link>
                <Link to="/register" onClick={() => setMobileOpen(false)}>
                  <Button className="w-full rounded-[6px] bg-[var(--rc-text)] text-[var(--rc-bg)] shadow-none hover:opacity-90">
                    Get Started
                  </Button>
                </Link>
              </>
            )}
          </div>
        </div>
      )}
    </header>
  );
}
