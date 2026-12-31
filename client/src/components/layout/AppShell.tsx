import {
  BarChart3,
  BookMarked,
  BookOpen,
  Briefcase,
  CalendarDays,
  Compass,
  CreditCard,
  FileText,
  Gamepad2,
  HelpCircle,
  LayoutDashboard,
  LogOut,
  Map as MapIcon,
  Menu,
  Moon,
  PanelLeftClose,
  PanelLeftOpen,
  Radar,
  Search,
  Send,
  Settings,
  ShieldCheck,
  Sparkles,
  Sun,
  Trees,
  Trophy,
  User,
  Workflow,
  X,
} from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { Link, NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom';
import { useAuth } from '../../hooks/useAuth';
import { useTheme } from '../../hooks/useTheme';
import { useToast } from '../../hooks/useToast';
import { apiRequest } from '../../lib/api';
import { cn } from '../../lib/utils';
import { Button } from '../ui/button';
import { Input } from '../ui/input';
import { MarkdownRenderer } from '../ui/markdown-renderer';
import { RoadcodeLogo } from './RoadcodeLogo';
import {
  OnboardingGuideModal,
  openOnboardingGuide,
} from '../onboarding/OnboardingGuideModal';
import { BambooJungle, useBambooJungleMode } from '../bamboo-jungle';
import { SimpleAnalyticsFooter } from '../analytics/SimpleAnalyticsBadge';

const navItems = [
  { to: '/dashboard', label: 'Dashboard', icon: LayoutDashboard },
  { to: '/roadmaps', label: 'My Roadmaps', icon: MapIcon },
  { to: '/explore', label: 'Explore Roadmaps', icon: Compass },
  { to: '/dsa-visualizer', label: 'DSA Visualizer', icon: Workflow },
  { to: '/ai', label: 'Zuno AI', icon: Sparkles },
  { to: '/planner', label: 'Study Planner', icon: CalendarDays },
  { to: '/analytics', label: 'Progress Analytics', icon: BarChart3 },
  { to: '/study-material', label: 'Study Material', icon: FileText },
  { to: '/company-packs', label: 'Company Packs', icon: Briefcase },
  { to: '/jobs', label: 'Tech Jobs', icon: Radar },
  { to: '/bamboo-run', label: 'Bamboo Run', icon: Gamepad2 },
  { to: '/garden', label: 'Garden 3D', icon: Trees },
  { to: '/plans', label: 'Plans', icon: CreditCard },
  { to: '/settings', label: 'Settings', icon: Settings },
];

export function AppShell() {
  const { user, logout } = useAuth();
  const { isDark, toggleTheme } = useTheme();
  const { toast } = useToast();
  const navigate = useNavigate();
  const location = useLocation();
  const isRoadmapWorkspace = /^\/roadmaps\/[^/]+\/?$/i.test(location.pathname) &&
    !/^\/roadmaps\/import\/?$/i.test(location.pathname);
  const PageLabel = isRoadmapWorkspace ? 'span' : 'h1';
  const [bambooMode] = useBambooJungleMode();
  const showHeaderBamboo = bambooMode === 'header' || bambooMode === 'auto';
  const showEdgeBamboo = bambooMode === 'edge';

  const [collapsed, setCollapsed] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);
  const [aiDrawerOpen, setAiDrawerOpen] = useState(false);
  const [quickSearch, setQuickSearch] = useState('');
  const searchInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        searchInputRef.current?.focus();
      } else if (e.key === 'Escape') {
        if (mobileOpen) setMobileOpen(false);
        if (aiDrawerOpen) setAiDrawerOpen(false);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [mobileOpen, aiDrawerOpen]);

  useEffect(() => {
    const onSidebarControl = (e: Event) => {
      const detail = (e as CustomEvent<{ collapsed?: boolean }>).detail;
      if (typeof detail?.collapsed === 'boolean') {
        setCollapsed(detail.collapsed);
      }
      setMobileOpen(false);
    };
    window.addEventListener('roadcode:sidebar-collapsed', onSidebarControl);
    return () => window.removeEventListener('roadcode:sidebar-collapsed', onSidebarControl);
  }, []);

  // Contextual quick AI panel state
  const [quickMessages, setQuickMessages] = useState<
    Array<{ role: 'USER' | 'ASSISTANT'; content: string }>
  >([]);
  const [quickPrompt, setQuickPrompt] = useState('');
  const [quickLoading, setQuickLoading] = useState(false);
  const [quickConvId, setQuickConvId] = useState<string | undefined>(undefined);

  const handleLogout = async () => {
    try {
      const result = await logout();
      if (result?.providerSignOutFailed) {
        toast({
          variant: 'warning',
          title: 'Signed out of RoadCode',
          description:
            'Your sign-in session could not be ended. Use the retry banner if you are on a shared computer.',
        });
      } else {
        toast({ title: 'Signed out', description: "You've been signed out." });
      }
      navigate('/login');
    } catch {
      toast({ variant: 'error', title: 'Sign-out failed', description: 'Please try signing out again.' });
    }
  };

  const sendQuickAi = async (promptText?: string) => {
    const text = (promptText ?? quickPrompt).trim();
    if (!text || quickLoading) return;

    setQuickMessages((prev) => [...prev, { role: 'USER', content: text }]);
    if (!promptText) setQuickPrompt('');
    setQuickLoading(true);

    try {
      const res = await apiRequest<{
        conversationId: string;
        assistantMessage: { content: string };
      }>('/ai/chat', {
        method: 'POST',
        body: JSON.stringify({
          conversationId: quickConvId,
          message: text,
        }),
      });
      setQuickConvId(res.conversationId);
      setQuickMessages((prev) => [
        ...prev,
        { role: 'ASSISTANT', content: res.assistantMessage.content },
      ]);
    } catch (err) {
      toast({
        variant: 'error',
        title: 'Zuno AI unavailable',
        description: err instanceof Error ? err.message : 'Could not reach Zuno AI',
      });
    } finally {
      setQuickLoading(false);
    }
  };

  const currentPage =
    navItems.find((item) => location.pathname.startsWith(item.to))?.label ||
    (location.pathname.startsWith('/leaderboard')
      ? 'Leaderboard'
      : location.pathname.startsWith('/resources')
        ? 'Resources'
        : 'RoadCode');

  const SidebarContent = ({ isMobile = false }: { isMobile?: boolean }) => (
    <div className="flex h-full flex-col justify-between bg-[var(--rc-bg-secondary)]">
      <div>
        <div
          className={cn(
            'flex h-16 items-center border-b border-[var(--rc-border)] px-4',
            collapsed && !isMobile ? 'justify-center' : 'justify-between',
          )}
        >
          <Link to="/dashboard" onClick={() => setMobileOpen(false)}>
            <RoadcodeLogo compact={collapsed && !isMobile} />
          </Link>
          {!isMobile && (
            <button
              type="button"
              onClick={() => setCollapsed((v) => !v)}
              aria-label={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}
              className="hidden rounded-lg p-1.5 text-[var(--rc-text-secondary)] transition-colors hover:bg-[var(--rc-wash)] hover:text-[var(--rc-text)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--rc-primary)] lg:inline-flex"
            >
              {collapsed ? (
                <PanelLeftOpen className="size-4" />
              ) : (
                <PanelLeftClose className="size-4" />
              )}
            </button>
          )}
          {isMobile && (
            <button
              type="button"
              onClick={() => setMobileOpen(false)}
              aria-label="Close navigation menu"
              className="rounded-lg p-1.5 text-[var(--rc-text-secondary)] transition-colors hover:bg-[var(--rc-wash)] hover:text-[var(--rc-text)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--rc-primary)]"
            >
              <X className="size-5" />
            </button>
          )}
        </div>

        <nav className="space-y-0.5 p-3" aria-label="Main navigation">
          {navItems.map((item) => {
            const Icon = item.icon;
            return (
              <NavLink
                key={item.to}
                to={item.to}
                onClick={() => setMobileOpen(false)}
                className={({ isActive }) =>
                  cn(
                    'relative flex items-center gap-3 rounded-lg px-3 py-2 text-sm font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--rc-primary)]',
                    isActive
                      ? 'bg-[var(--rc-wash)] text-[var(--rc-primary)] font-semibold ring-1 ring-[var(--rc-border)]'
                      : 'text-[var(--rc-text-secondary)] hover:bg-[var(--rc-wash)] hover:text-[var(--rc-text)]',
                    collapsed && !isMobile && 'justify-center px-2',
                  )
                }
                title={collapsed && !isMobile ? item.label : undefined}
              >
                <Icon className="h-[18px] w-[18px] shrink-0" />
                {(!collapsed || isMobile) && <span className="truncate">{item.label}</span>}
              </NavLink>
            );
          })}
          {user?.role === 'ADMIN' && (
            <NavLink
              to="/admin"
              onClick={() => setMobileOpen(false)}
              className="mt-2 flex items-center gap-3 rounded-lg px-3 py-2 text-sm font-medium text-[var(--rc-text-secondary)] transition-colors hover:bg-[var(--rc-wash)] hover:text-[var(--rc-text)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--rc-primary)]"
              title={collapsed && !isMobile ? 'Admin Console' : undefined}
            >
              <ShieldCheck className="h-[18px] w-[18px] shrink-0 text-[var(--rc-primary)]" />
              {(!collapsed || isMobile) && <span className="truncate">Admin Console</span>}
            </NavLink>
          )}
        </nav>
      </div>

      <div className="border-t border-[var(--rc-border)] p-3">
        <div
          className={cn(
            'flex items-center gap-3 rounded-lg border border-[var(--rc-border)] bg-[var(--rc-surface)] p-2.5',
            collapsed && !isMobile && 'justify-center p-2',
          )}
        >
          <div className="flex size-8 shrink-0 items-center justify-center rounded-lg bg-[var(--rc-wash)] text-xs font-bold text-[var(--rc-primary)]">
            {(user?.name || user?.username)?.slice(0, 2).toUpperCase() || (
              <User className="size-4" />
            )}
          </div>
          {(!collapsed || isMobile) && (
            <div className="min-w-0 flex-1">
              <p className="truncate text-sm font-semibold text-[var(--rc-text)]">
                {user?.name || user?.username}
              </p>
              {user?.name && (
                <p className="truncate text-xs text-[var(--rc-text-secondary)]">
                  @{user.username}
                </p>
              )}
            </div>
          )}
        </div>

        <div className={cn('mt-2 flex gap-1', collapsed && !isMobile && 'flex-col')}>
          <a
            href="/docs"
            target="_blank"
            rel="noopener noreferrer"
            className="flex flex-1 items-center justify-center gap-1.5 rounded-lg px-2 py-1.5 text-xs font-medium text-[var(--rc-text-secondary)] transition-colors hover:bg-[var(--rc-wash)] hover:text-[var(--rc-text)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--rc-primary)]"
            title="Documentation (opens in new tab)"
          >
            <BookOpen className="size-3.5" />
            {(!collapsed || isMobile) && <span>Docs</span>}
          </a>
          <Link
            to="/settings"
            onClick={() => setMobileOpen(false)}
            className="flex flex-1 items-center justify-center gap-1.5 rounded-lg px-2 py-1.5 text-xs font-medium text-[var(--rc-text-secondary)] transition-colors hover:bg-[var(--rc-wash)] hover:text-[var(--rc-text)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--rc-primary)]"
            title="Account Settings"
          >
            <Settings className="size-3.5" />
            {(!collapsed || isMobile) && <span>Settings</span>}
          </Link>
          <button
            type="button"
            onClick={handleLogout}
            className="flex flex-1 items-center justify-center gap-1.5 rounded-lg px-2 py-1.5 text-xs font-medium text-[var(--rc-danger-text)] transition-colors hover:bg-[var(--rc-danger-bg)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--rc-primary)]"
            title="Logout"
          >
            <LogOut className="size-3.5" />
            {(!collapsed || isMobile) && <span>Logout</span>}
          </button>
        </div>
      </div>
    </div>
  );

  return (
    <div className="flex min-h-dvh bg-[var(--rc-bg)]">
      <a
        href="#main-content"
        className="sr-only focus:not-sr-only focus:fixed focus:left-4 focus:top-4 focus:z-50 focus:rounded-lg focus:bg-[var(--rc-button)] focus:px-4 focus:py-2 focus:text-sm focus:font-semibold focus:text-[var(--rc-button-text)] focus:shadow-elevated"
      >
        Skip to main content
      </a>

      {/* Desktop Sidebar */}
      <aside
        className={cn(
          'hidden shrink-0 border-r border-[var(--rc-border)] bg-[var(--rc-bg-secondary)] transition-[width] duration-200 lg:block',
          collapsed ? 'w-[72px]' : 'w-60',
        )}
      >
        <div className="sticky top-0 h-dvh">
          <SidebarContent />
        </div>
      </aside>

      {/* Mobile Navigation Drawer */}
      {mobileOpen && (
        <div
          className="fixed inset-0 z-50 flex lg:hidden"
          role="dialog"
          aria-modal="true"
          aria-label="Mobile navigation"
        >
          <div
            className="fixed inset-0 bg-[var(--rc-overlay)]"
            onClick={() => setMobileOpen(false)}
          />
          <aside className="relative z-10 h-dvh w-72 max-w-[85vw] overscroll-contain border-r border-[var(--rc-border)] bg-[var(--rc-bg-secondary)] shadow-elevated">
            <SidebarContent isMobile />
          </aside>
        </div>
      )}

      {/* Main Content Column */}
      <div className="flex min-w-0 flex-1 flex-col">
        <header className="sticky top-0 z-30 flex h-16 items-center justify-between gap-3 border-b border-[var(--rc-border)] bg-[var(--rc-surface)] px-4 sm:px-6">
          {showHeaderBamboo && (
            <BambooJungle
              orientation="horizontal"
              className="!absolute !inset-0 !h-full !w-full !rounded-none !border-0 !bg-transparent z-0"
            />
          )}
          <div className="relative z-10 flex min-w-0 items-center gap-3">
            <button
              type="button"
              onClick={() => setMobileOpen(true)}
              aria-label="Open navigation menu"
              className="inline-flex size-9 items-center justify-center rounded-lg text-[var(--rc-text-secondary)] transition-colors hover:bg-[var(--rc-wash)] hover:text-[var(--rc-text)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--rc-primary)] lg:hidden"
            >
              <Menu className="size-5" aria-hidden="true" />
            </button>
            <PageLabel className="truncate text-base font-bold text-[var(--rc-text)] sm:text-lg">
              {currentPage}
            </PageLabel>
          </div>

          {/* Ctrl+K Quick Search */}
          <form
            onSubmit={(e) => {
              e.preventDefault();
              const q = quickSearch.trim();
              if (!q) return;
              navigate(`/roadmaps?search=${encodeURIComponent(q)}`);
            }}
            className="relative z-10 hidden w-52 md:block lg:w-72"
          >
            <div className="relative">
              <Search className="pointer-events-none absolute left-3 top-2.5 size-4 text-[var(--rc-placeholder)]" aria-hidden="true" />
              <input
                ref={searchInputRef}
                type="search"
                name="quickSearch"
                aria-label="Search roadmaps or topics"
                value={quickSearch}
                onChange={(e) => setQuickSearch(e.target.value)}
                placeholder="Search roadmaps…"
                className="h-9 w-full rounded-lg border border-[var(--rc-border)] bg-[var(--rc-bg-secondary)] pl-9 pr-14 text-xs text-[var(--rc-text)] placeholder:text-[var(--rc-placeholder)] transition-colors focus:border-[var(--rc-primary)] focus:bg-[var(--rc-surface)] focus:outline-none focus-visible:ring-2 focus-visible:ring-[var(--rc-primary)]"
              />
              <kbd className="pointer-events-none absolute right-2 top-2 hidden rounded border border-[var(--rc-border)] bg-[var(--rc-surface)] px-1.5 py-0.5 font-mono text-[10px] font-medium text-[var(--rc-text-secondary)] sm:inline-block">
                Ctrl K
              </kbd>
            </div>
          </form>

          <div className="relative z-10 flex items-center gap-1.5 sm:gap-2">
            <div className="hidden items-center gap-1 rounded-lg border border-[var(--rc-border)] bg-[var(--rc-bg-secondary)] p-0.5 lg:flex">
              <Link
                to="/leaderboard"
                title="Leaderboard"
                className={cn(
                  'inline-flex h-8 items-center gap-1.5 rounded-md px-2.5 text-xs font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--rc-primary)]',
                  location.pathname.startsWith('/leaderboard')
                    ? 'bg-[var(--rc-surface)] text-[var(--rc-text)] shadow-sm'
                    : 'text-[var(--rc-text-secondary)] hover:text-[var(--rc-text)]',
                )}
              >
                <Trophy className="size-3.5" aria-hidden="true" />
                <span>Leaderboard</span>
              </Link>

              <Link
                to="/resources"
                title="Resources"
                className={cn(
                  'inline-flex h-8 items-center gap-1.5 rounded-md px-2.5 text-xs font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--rc-primary)]',
                  location.pathname.startsWith('/resources')
                    ? 'bg-[var(--rc-surface)] text-[var(--rc-text)] shadow-sm'
                    : 'text-[var(--rc-text-secondary)] hover:text-[var(--rc-text)]',
                )}
              >
                <BookMarked className="size-3.5" aria-hidden="true" />
                <span>Resources</span>
              </Link>
            </div>

            <button
              type="button"
              onClick={openOnboardingGuide}
              aria-label="Open website guide"
              title="How to use RoadCode"
              className="inline-flex size-9 items-center justify-center rounded-lg border border-[var(--rc-border)] bg-[var(--rc-surface)] text-[var(--rc-text-secondary)] transition-colors hover:bg-[var(--rc-wash)] hover:text-[var(--rc-text)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--rc-primary)]"
            >
              <HelpCircle className="size-4" aria-hidden="true" />
            </button>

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

            <Button
              variant="outline"
              size="sm"
              onClick={() => navigate('/roadmaps?new=1')}
              className="hidden h-9 sm:inline-flex"
            >
              New Roadmap
            </Button>
            {location.pathname !== '/ai' && (
              <Button
                variant="gradient"
                size="sm"
                onClick={() =>
                  location.pathname === '/roadmaps'
                    ? navigate('/ai?tab=generate')
                    : setAiDrawerOpen((v) => !v)
                }
                className="h-9"
              >
                <Sparkles className="size-3.5" aria-hidden="true" />
                <span>{location.pathname === '/roadmaps' ? 'Generate with AI' : 'Zuno AI'}</span>
              </Button>
            )}
          </div>
        </header>

        <div className="flex flex-1">
          <main
            id="main-content"
            className={cn(
              'mx-auto w-full min-w-0 flex-1',
              !isRoadmapWorkspace && 'max-w-7xl p-4 sm:p-6 lg:p-8',
            )}
          >
            <Outlet />
          </main>

          {/* Optional Contextual AI Panel */}
          {aiDrawerOpen && (
            <aside
              aria-label="Zuno AI Mentor"
              className="fixed inset-y-0 right-0 z-40 flex w-full max-w-sm flex-col overscroll-contain border-l border-[var(--rc-border)] bg-[var(--rc-surface)] shadow-elevated xl:static xl:z-auto xl:h-[calc(100vh-4rem)] xl:sticky xl:top-16 xl:w-96 xl:shadow-none"
            >
              <div className="flex items-center justify-between border-b border-[var(--rc-border)] px-4 py-3.5">
                <div className="flex items-center gap-2">
                  <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-[var(--rc-button)] text-[var(--rc-button-text)]">
                    <Sparkles className="h-4 w-4" aria-hidden="true" />
                  </div>
                  <div>
                    <p className="text-sm font-bold text-[var(--rc-text)]">Zuno AI Mentor</p>
                    <p className="text-xs text-[var(--rc-text-secondary)]">Contextual assistant</p>
                  </div>
                </div>
                <div className="flex items-center gap-1">
                  <Link
                    to="/ai"
                    onClick={() => setAiDrawerOpen(false)}
                    className="rounded-lg px-2 py-1 text-xs font-medium text-[var(--rc-primary)] transition-colors hover:bg-[var(--rc-wash)] hover:text-[var(--rc-primary-hover)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--rc-primary)]"
                  >
                    Full Workspace
                  </Link>
                  <button
                    type="button"
                    onClick={() => setAiDrawerOpen(false)}
                    aria-label="Close AI panel"
                    className="rounded-lg p-1.5 text-[var(--rc-text-secondary)] transition-colors hover:bg-[var(--rc-wash)] hover:text-[var(--rc-text)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--rc-primary)]"
                  >
                    <X className="h-4 w-4" />
                  </button>
                </div>
              </div>

              <div aria-live="polite" className="flex-1 space-y-3 overflow-y-auto overscroll-contain p-4">
                {quickMessages.length === 0 ? (
                  <div className="space-y-3">
                    <p className="text-xs font-medium text-[var(--rc-text-secondary)]">
                      Ask Zuno AI anything about your roadmaps or next study steps:
                    </p>
                    {[
                      'What should I learn next based on my progress?',
                      'Give me a 45-minute study strategy for today.',
                      'Explain how to stay consistent when topics feel hard.',
                    ].map((suggestion) => (
                      <button
                        key={suggestion}
                        type="button"
                        onClick={() => sendQuickAi(suggestion)}
                        className="w-full rounded-xl border border-[var(--rc-border)] bg-[var(--rc-bg-secondary)] p-3 text-left text-xs font-medium text-[var(--rc-text)] transition-colors hover:border-[var(--rc-primary)] hover:bg-[var(--rc-wash)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--rc-primary)]"
                      >
                        {suggestion}
                      </button>
                    ))}
                  </div>
                ) : (
                  quickMessages.map((msg, i) => (
                    <div
                      key={i}
                      className={cn(
                        'rounded-xl px-3.5 py-2.5 text-sm',
                        msg.role === 'USER'
                          ? 'ml-8 whitespace-pre-wrap bg-[var(--rc-button)] text-[var(--rc-button-text)]'
                          : 'mr-4 border border-[var(--rc-border)] bg-[var(--rc-bg-secondary)] text-[var(--rc-text)]',
                      )}
                    >
                      {msg.role === 'ASSISTANT' ? (
                        <MarkdownRenderer content={msg.content} />
                      ) : (
                        msg.content
                      )}
                    </div>
                  ))
                )}
                {quickLoading && (
                  <div className="mr-8 rounded-xl border border-[var(--rc-border)] bg-[var(--rc-bg-secondary)] px-3.5 py-2.5 text-xs text-[var(--rc-text-secondary)]">
                    Zuno AI is thinking…
                  </div>
                )}
              </div>

              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  sendQuickAi();
                }}
                className="flex gap-2 border-t border-[var(--rc-border)] p-3"
              >
                <Input
                  name="quickAiPrompt"
                  aria-label="Ask Zuno AI"
                  value={quickPrompt}
                  onChange={(e) => setQuickPrompt(e.target.value)}
                  placeholder="Ask Zuno AI…"
                  disabled={quickLoading}
                />
                <Button
                  type="submit"
                  size="icon"
                  aria-label="Send message to Zuno AI"
                  disabled={quickLoading || !quickPrompt.trim()}
                >
                  <Send className="h-4 w-4" />
                </Button>
              </form>
            </aside>
          )}
        </div>
        <SimpleAnalyticsFooter />
      </div>

      {showEdgeBamboo && <BambooJungle />}

      {user && (
        <OnboardingGuideModal userId={user.id} userName={user.name || user.username} />
      )}
    </div>
  );
}
