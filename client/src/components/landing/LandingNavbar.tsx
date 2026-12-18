import { ChevronDown, ExternalLink, Menu, Moon, Sun, X } from 'lucide-react';
import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { useAuth } from '../../hooks/useAuth';
import { useTheme } from '../../hooks/useTheme';
import { cn } from '../../lib/utils';
import { RoadcodeLogo } from '../layout/RoadcodeLogo';
import { Button } from '../ui/button';

const UTILITY_LINKS = [
  { to: '/roadmaps/explore', label: 'Explore' },
  { to: '/roadmaps', label: 'Roadmaps' },
  { to: '/study-planner', label: 'Study Planner' },
  { to: '/analytics', label: 'Analytics' },
  { to: '/ai', label: 'Zuno AI' },
  { to: '/plans', label: 'Plans' },
] as const;

const NAV_LINKS = [
  { href: '#features', label: 'Features' },
  { href: '#how-it-works', label: 'How It Works' },
  { href: '#zuno-ai', label: 'Zuno AI' },
  { href: '#plans', label: 'Plans', hasChevron: true },
  { href: '#faq', label: 'FAQ', hasChevron: true },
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
          ? 'bg-white/95 shadow-2xs backdrop-blur-xl dark:bg-[#080D1A]/95'
          : 'bg-white dark:bg-[#080D1A]',
      )}
    >
      {/* Top Utility Bar (MLH-inspired monospace strip) */}
      <div className="hidden border-b border-slate-200/80 bg-white dark:border-slate-800/80 dark:bg-[#080D1A] md:block">
        <div className="mx-auto flex h-10 max-w-7xl items-center justify-between px-4 font-mono text-[13px] text-[#334155] sm:px-6 lg:px-8 dark:text-slate-300">
          <nav aria-label="Workspace quick links" className="flex items-center gap-6">
            {UTILITY_LINKS.map((item) => (
              <Link
                key={item.to}
                to={item.to}
                className="transition-colors hover:text-[#081C3A] dark:hover:text-white"
              >
                {item.label}
              </Link>
            ))}
            <a
              href="/docs"
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1 transition-colors hover:text-[#081C3A] dark:hover:text-white"
            >
              <span>Docs</span>
              <ExternalLink className="h-3 w-3 opacity-60" aria-hidden="true" />
            </a>
          </nav>

          <div className="flex items-center gap-4">
            {user ? (
              <Link
                to="/dashboard"
                className="font-medium text-[#081C3A] transition-colors hover:text-[#2563EB] dark:text-white dark:hover:text-blue-400"
              >
                Dashboard
              </Link>
            ) : (
              <Link
                to="/login"
                className="font-medium text-[#081C3A] transition-colors hover:text-[#2563EB] dark:text-white dark:hover:text-blue-400"
              >
                Sign In
              </Link>
            )}
          </div>
        </div>
      </div>

      {/* Main Brand Navbar */}
      <div className="border-b border-slate-200/60 dark:border-slate-800/60">
        <div className="mx-auto flex h-16 max-w-7xl items-center justify-between px-4 sm:px-6 lg:px-8">
          <Link
            to="/"
            className="rounded-xl focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--rc-primary)]"
          >
            <RoadcodeLogo />
          </Link>

          <nav
            aria-label="Primary"
            className="hidden items-center gap-7 font-mono text-[13.5px] font-medium text-[#1E293B] md:flex dark:text-slate-200"
          >
            {NAV_LINKS.map((item) => (
              <a
                key={item.href}
                href={item.href}
                className="inline-flex items-center gap-1 rounded-md px-1 py-1 transition-colors hover:text-[#2563EB] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--rc-primary)] dark:hover:text-blue-400"
              >
                <span>{item.label}</span>
                {'hasChevron' in item && item.hasChevron && (
                  <ChevronDown className="h-3.5 w-3.5 opacity-60" aria-hidden="true" />
                )}
              </a>
            ))}
          </nav>

          <div className="flex items-center gap-2.5">
            <button
              type="button"
              onClick={toggleTheme}
              aria-label={isDark ? 'Switch to Light Mode' : 'Switch to Dark Mode'}
              title={isDark ? 'Switch to Light Mode' : 'Switch to Dark Mode'}
              className="inline-flex h-9 items-center gap-1.5 rounded-[6px] border border-slate-200 bg-white px-2.5 font-mono text-xs font-medium text-slate-600 transition-colors hover:bg-slate-50 hover:text-[#081C3A] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--rc-primary)] dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300 dark:hover:bg-slate-800 dark:hover:text-white"
            >
              {isDark ? (
                <>
                  <Sun className="h-3.5 w-3.5 text-amber-400" aria-hidden="true" />
                  <span className="hidden sm:inline">Light</span>
                </>
              ) : (
                <>
                  <Moon className="h-3.5 w-3.5 text-[#081C3A]" aria-hidden="true" />
                  <span className="hidden sm:inline">Dark</span>
                </>
              )}
            </button>

            <div className="hidden items-center gap-2 md:flex">
              {user ? (
                <Link to="/dashboard">
                  <Button className="rounded-[6px] bg-[#081C3A] font-mono text-xs font-semibold text-white shadow-none hover:bg-[#0F2D5C] dark:bg-blue-600 dark:hover:bg-blue-500">
                    Go to Dashboard
                  </Button>
                </Link>
              ) : (
                <Link to="/register">
                  <Button className="rounded-[6px] bg-[#081C3A] font-mono text-xs font-semibold text-white shadow-none hover:bg-[#0F2D5C] dark:bg-blue-600 dark:hover:bg-blue-500">
                    Get Started
                  </Button>
                </Link>
              )}
            </div>

            <button
              type="button"
              aria-expanded={mobileOpen}
              aria-controls="landing-mobile-menu"
              aria-label={mobileOpen ? 'Close navigation menu' : 'Open navigation menu'}
              onClick={() => setMobileOpen((prev) => !prev)}
              className="inline-flex h-9 w-9 items-center justify-center rounded-[6px] border border-slate-200 bg-white text-[#081C3A] transition-colors hover:bg-slate-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--rc-primary)] dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100 md:hidden"
            >
              {mobileOpen ? (
                <X className="h-4 w-4" aria-hidden="true" />
              ) : (
                <Menu className="h-4 w-4" aria-hidden="true" />
              )}
            </button>
          </div>
        </div>
      </div>

      {/* Mobile Drawer */}
      {mobileOpen && (
        <div
          id="landing-mobile-menu"
          className="border-b border-slate-200 bg-white px-4 pb-5 pt-3 shadow-elevated dark:border-slate-800 dark:bg-[#080D1A] md:hidden"
        >
          <nav aria-label="Mobile Navigation" className="flex flex-col space-y-1 font-mono">
            {NAV_LINKS.map((item) => (
              <a
                key={item.href}
                href={item.href}
                onClick={() => setMobileOpen(false)}
                className="flex min-h-[44px] items-center rounded-lg px-3 text-sm font-medium text-slate-700 transition-colors hover:bg-slate-100 hover:text-[#081C3A] dark:text-slate-300 dark:hover:bg-slate-800 dark:hover:text-white"
              >
                {item.label}
              </a>
            ))}
            <Link
              to="/roadmaps/explore"
              onClick={() => setMobileOpen(false)}
              className="flex min-h-[44px] items-center rounded-lg px-3 text-sm font-medium text-slate-700 transition-colors hover:bg-slate-100 hover:text-[#081C3A] dark:text-slate-300 dark:hover:bg-slate-800 dark:hover:text-white"
            >
              Explore Roadmaps
            </Link>
            <a
              href="/docs"
              target="_blank"
              rel="noopener noreferrer"
              onClick={() => setMobileOpen(false)}
              className="flex min-h-[44px] items-center justify-between rounded-lg px-3 text-sm font-medium text-slate-700 transition-colors hover:bg-slate-100 hover:text-[#081C3A] dark:text-slate-300 dark:hover:bg-slate-800 dark:hover:text-white"
            >
              <span>Docs</span>
              <ExternalLink className="h-3.5 w-3.5 opacity-70" aria-hidden="true" />
            </a>
          </nav>

          <div className="mt-4 flex flex-col gap-2.5 border-t border-slate-200 pt-4 dark:border-slate-800">
            {user ? (
              <Link to="/dashboard" onClick={() => setMobileOpen(false)}>
                <Button className="w-full rounded-[6px] bg-[#081C3A] font-mono text-white shadow-none hover:bg-[#0F2D5C] dark:bg-blue-600">
                  Go to Dashboard
                </Button>
              </Link>
            ) : (
              <>
                <Link to="/login" onClick={() => setMobileOpen(false)}>
                  <Button variant="outline" className="w-full rounded-[6px] font-mono">
                    Sign In
                  </Button>
                </Link>
                <Link to="/register" onClick={() => setMobileOpen(false)}>
                  <Button className="w-full rounded-[6px] bg-[#081C3A] font-mono text-white shadow-none hover:bg-[#0F2D5C] dark:bg-blue-600">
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
