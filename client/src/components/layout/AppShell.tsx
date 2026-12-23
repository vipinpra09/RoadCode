import {
  BarChart3,
  BookMarked,
  BookOpen,
  Briefcase,
  Compass,
  CreditCard,
  FileText,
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
  Trophy,
  User,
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

const navItems = [
  { to: '/dashboard', label: 'Dashboard', icon: LayoutDashboard },
  { to: '/roadmaps', label: 'My Roadmaps', icon: MapIcon },
  { to: '/explore', label: 'Explore Roadmaps', icon: Compass },
  { to: '/ai', label: 'Zuno AI', icon: Sparkles },
  { to: '/analytics', label: 'Progress Analytics', icon: BarChart3 },
  { to: '/study-material', label: 'Study Material', icon: FileText },
  { to: '/company-packs', label: 'Company Packs', icon: Briefcase },
  { to: '/jobs', label: 'Tech Jobs', icon: Radar },
  { to: '/plans', label: 'Plans', icon: CreditCard },
  { to: '/settings', label: 'Settings', icon: Settings },
];

export function AppShell() {
  const { user, logout } = useAuth();
  const { isDark, toggleTheme } = useTheme();
  const { toast } = useToast();
  const navigate = useNavigate();
  const location = useLocation();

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
    await logout();
    toast({ title: 'Signed out', description: 'Your session has been revoked.' });
    navigate('/login');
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
    <div className="flex h-full flex-col justify-between bg-white dark:bg-black">
      <div>
        <div
          className={cn(
            'flex h-16 items-center border-b border-slate-100 px-4 dark:border-slate-800/80',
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
              className="hidden rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-navy-900 dark:hover:bg-slate-800 dark:hover:text-white lg:inline-flex"
            >
              {collapsed ? (
                <PanelLeftOpen className="h-4 w-4" />
              ) : (
                <PanelLeftClose className="h-4 w-4" />
              )}
            </button>
          )}
          {isMobile && (
            <button
              type="button"
              onClick={() => setMobileOpen(false)}
              aria-label="Close navigation menu"
              className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800"
            >
              <X className="h-5 w-5" />
            </button>
          )}
        </div>

        <nav className="space-y-1 p-3" aria-label="Main navigation">
          {navItems.map((item) => {
            const Icon = item.icon;
            return (
              <NavLink
                key={item.to}
                to={item.to}
                onClick={() => setMobileOpen(false)}
                className={({ isActive }) =>
                  cn(
                    'relative flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600',
                    isActive
                      ? 'bg-white text-[#09090B] font-semibold shadow-2xs ring-1 ring-[#E4E4E7] dark:bg-blue-500/15 dark:text-blue-200 dark:ring-1 dark:ring-blue-500/30'
                      : 'text-zinc-600 hover:bg-zinc-200/60 hover:text-[#09090B] dark:text-slate-400 dark:hover:bg-slate-800/60 dark:hover:text-slate-100',
                    collapsed && !isMobile && 'justify-center px-2',
                  )
                }
                title={collapsed && !isMobile ? item.label : undefined}
              >
                <Icon className="h-4.5 w-4.5 shrink-0" />
                {(!collapsed || isMobile) && <span>{item.label}</span>}
              </NavLink>
            );
          })}
          {user?.role === 'ADMIN' && (
            <NavLink
              to="/admin"
              onClick={() => setMobileOpen(false)}
              className="mt-2 flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-medium text-zinc-600 transition-colors hover:bg-zinc-200/60 hover:text-[#09090B] dark:text-slate-400 dark:hover:bg-slate-800/60 dark:hover:text-slate-100"
              title={collapsed && !isMobile ? 'Admin Console' : undefined}
            >
              <ShieldCheck className="h-4.5 w-4.5 shrink-0 text-blue-600 dark:text-blue-400" />
              {(!collapsed || isMobile) && <span>Admin Console</span>}
            </NavLink>
          )}
        </nav>
      </div>

      <div className="border-t border-[#E4E4E7] p-3 dark:border-slate-800/80">
        <div
          className={cn(
            'flex items-center gap-3 rounded-xl bg-zinc-200/70 p-2.5 dark:bg-slate-900/90',
            collapsed && !isMobile && 'justify-center p-2',
          )}
        >
          <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-blue-100 text-blue-700 font-bold text-sm dark:bg-blue-500/20 dark:text-blue-300">
            {(user?.name || user?.username)?.slice(0, 2).toUpperCase() || (
              <User className="h-4 w-4" />
            )}
          </div>
          {(!collapsed || isMobile) && (
            <div className="min-w-0 flex-1">
              <p className="truncate text-sm font-semibold text-navy-900 dark:text-slate-100">
                {user?.name || user?.username}
              </p>
              <p className="truncate text-xs text-slate-500 dark:text-slate-400">
                {user?.name ? `@${user.username}` : 'Username-only account'}
              </p>
            </div>
          )}
        </div>

        <div className={cn('mt-2 flex gap-1.5', collapsed && !isMobile && 'flex-col')}>
          <a
            href="/docs"
            target="_blank"
            rel="noopener noreferrer"
            className={cn(
              'flex flex-1 items-center justify-center gap-1.5 rounded-xl px-2.5 py-2 text-xs font-medium text-slate-600 hover:bg-slate-100 hover:text-navy-900 dark:text-slate-400 dark:hover:bg-slate-800 dark:hover:text-slate-100',
            )}
            title="Documentation (opens in new tab)"
          >
            <BookOpen className="h-3.5 w-3.5" />
            {(!collapsed || isMobile) && <span>Docs</span>}
          </a>
          <Link
            to="/settings"
            onClick={() => setMobileOpen(false)}
            className={cn(
              'flex flex-1 items-center justify-center gap-1.5 rounded-xl px-2.5 py-2 text-xs font-medium text-slate-600 hover:bg-slate-100 hover:text-navy-900 dark:text-slate-400 dark:hover:bg-slate-800 dark:hover:text-slate-100',
            )}
            title="Account Settings"
          >
            <Settings className="h-3.5 w-3.5" />
            {(!collapsed || isMobile) && <span>Settings</span>}
          </Link>
          <button
            type="button"
            onClick={handleLogout}
            className="flex flex-1 items-center justify-center gap-1.5 rounded-xl px-2.5 py-2 text-xs font-medium text-red-600 hover:bg-red-50 dark:text-red-400 dark:hover:bg-red-500/10"
            title="Logout"
          >
            <LogOut className="h-3.5 w-3.5" />
            {(!collapsed || isMobile) && <span>Logout</span>}
          </button>
        </div>
      </div>
    </div>
  );

  return (
    <div className="flex min-h-screen bg-white dark:bg-black">
      <a
        href="#main-content"
        className="sr-only focus:not-sr-only focus:fixed focus:left-4 focus:top-4 focus:z-50 focus:rounded-xl focus:bg-blue-600 focus:px-4 focus:py-2 focus:text-sm focus:font-semibold focus:text-white focus:shadow-elevated"
      >
        Skip to main content
      </a>

      {/* Desktop Sidebar (Zinc Mist Technical Rail) */}
      <aside
        className={cn(
          'hidden shrink-0 border-r border-[#E4E4E7] bg-[#F4F4F5] transition-[width] duration-200 dark:border-slate-800/80 dark:bg-black lg:block',
          collapsed ? 'w-[76px]' : 'w-64',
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
            className="fixed inset-0 bg-navy-950/50 backdrop-blur-xs"
            onClick={() => setMobileOpen(false)}
          />
          <aside className="relative z-10 h-dvh w-72 max-w-[85vw] overscroll-contain border-r border-[#E4E4E7] bg-[#F4F4F5] shadow-elevated dark:border-slate-800 dark:bg-[#0B101D]">
            <SidebarContent isMobile />
          </aside>
        </div>
      )}

      {/* Main Content Column */}
      <div className="flex min-w-0 flex-1 flex-col">
        <header className="sticky top-0 z-30 flex h-16 items-center justify-between gap-3 border-b border-[#E4E4E7] bg-white/95 px-4 backdrop-blur-md dark:border-slate-800/80 dark:bg-black/90 sm:px-6">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setMobileOpen(true)}
              aria-label="Open navigation menu"
              className="inline-flex h-10 w-10 items-center justify-center rounded-xl text-slate-600 hover:bg-slate-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600 dark:text-slate-300 dark:hover:bg-slate-800 lg:hidden"
            >
              <Menu className="h-5 w-5" aria-hidden="true" />
            </button>
            <h1 className="truncate text-base font-bold text-navy-900 dark:text-white sm:text-lg">
              {currentPage}
            </h1>
          </div>

          {/* Ctrl+K Quick Search */}
          <form
            onSubmit={(e) => {
              e.preventDefault();
              const q = quickSearch.trim();
              if (!q) return;
              navigate(`/roadmaps?search=${encodeURIComponent(q)}`);
            }}
            className="hidden w-52 lg:w-64 md:block"
          >
            <div className="relative">
              <Search className="pointer-events-none absolute left-2.5 top-2.5 h-3.5 w-3.5 text-slate-400" aria-hidden="true" />
              <input
                ref={searchInputRef}
                type="search"
                name="quickSearch"
                aria-label="Search roadmaps or topics"
                value={quickSearch}
                onChange={(e) => setQuickSearch(e.target.value)}
                placeholder="Search roadmaps…"
                className="h-8 w-full rounded-xl border border-slate-200/90 bg-slate-50/90 pl-8 pr-14 text-xs text-navy-900 placeholder:text-slate-400 transition-colors focus:border-blue-500 focus:bg-white focus:outline-none focus-visible:ring-2 focus-visible:ring-blue-600/20 dark:border-slate-700/80 dark:bg-[#11192C] dark:text-slate-100 dark:placeholder:text-slate-500 dark:focus:bg-[#0F172A]"
              />
              <kbd className="pointer-events-none absolute right-2 top-1.5 hidden rounded-md border border-slate-200 bg-white px-1.5 py-0.5 font-mono text-[10px] font-medium text-slate-500 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-400 sm:inline-block">
                Ctrl K
              </kbd>
            </div>
          </form>

          <div className="flex items-center gap-2">
            <Link
              to="/leaderboard"
              title="Leaderboard"
              className={cn(
                'inline-flex h-9 items-center gap-1.5 rounded-full border px-3 text-xs font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600',
                location.pathname.startsWith('/leaderboard')
                  ? 'border-blue-600 bg-blue-600 text-white'
                  : 'border-slate-200 bg-slate-50 text-slate-700 hover:border-blue-300 hover:text-blue-600 dark:border-slate-700/80 dark:bg-[#11192C] dark:text-slate-200 dark:hover:border-blue-500/40 dark:hover:text-blue-300',
              )}
            >
              <Trophy className="h-3.5 w-3.5" aria-hidden="true" />
              <span className="hidden sm:inline">Leaderboard</span>
            </Link>

            <Link
              to="/resources"
              title="Resources"
              className={cn(
                'inline-flex h-9 items-center gap-1.5 rounded-full border px-3 text-xs font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600',
                location.pathname.startsWith('/resources')
                  ? 'border-blue-600 bg-blue-600 text-white'
                  : 'border-slate-200 bg-slate-50 text-slate-700 hover:border-blue-300 hover:text-blue-600 dark:border-slate-700/80 dark:bg-[#11192C] dark:text-slate-200 dark:hover:border-blue-500/40 dark:hover:text-blue-300',
              )}
            >
              <BookMarked className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Resources</span>
            </Link>

            <button
              type="button"
              onClick={openOnboardingGuide}
              aria-label="Open website guide"
              title="How to use RoadCode"
              className="inline-flex h-9 items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-2.5 text-xs font-semibold text-slate-700 transition hover:bg-slate-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600 dark:border-slate-700/80 dark:bg-[#11192C] dark:text-slate-200 dark:hover:bg-slate-800"
            >
              <HelpCircle className="h-3.5 w-3.5 text-blue-600 dark:text-blue-400" aria-hidden="true" />
              <span className="hidden sm:inline">Guide</span>
            </button>

            <button
              type="button"
              onClick={toggleTheme}
              aria-label={isDark ? 'Switch to Day Mode' : 'Switch to Night Mode'}
              title={isDark ? 'Switch to Day Mode' : 'Switch to Night Mode'}
              className="inline-flex h-9 items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-2.5 text-xs font-semibold text-slate-700 transition hover:bg-slate-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600 dark:border-slate-700/80 dark:bg-[#11192C] dark:text-slate-200 dark:hover:bg-slate-800"
            >
              {isDark ? (
                <>
                  <Sun className="h-3.5 w-3.5 text-amber-400" />
                  <span className="hidden sm:inline">Day</span>
                </>
              ) : (
                <>
                  <Moon className="h-3.5 w-3.5 text-indigo-600" />
                  <span className="hidden sm:inline">Night</span>
                </>
              )}
            </button>

            <Button
              variant="outline"
              size="sm"
              onClick={() => navigate('/roadmaps?new=1')}
              className="hidden sm:inline-flex"
            >
              + New Roadmap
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
                className="shadow-[0_0_20px_-4px_rgba(99,102,241,0.55)]"
              >
                <Sparkles className="h-4 w-4" />
                <span>{location.pathname === '/roadmaps' ? 'Generate with AI' : 'Zuno AI'}</span>
              </Button>
            )}
          </div>
        </header>

        <div className="flex flex-1">
          <main id="main-content" className="mx-auto w-full max-w-7xl flex-1 p-4 sm:p-6 lg:p-8">
            <Outlet />
          </main>

          {/* Optional Contextual AI Panel */}
          {aiDrawerOpen && (
            <aside
              aria-label="Zuno AI Mentor"
              className="fixed inset-y-0 right-0 z-40 flex w-full max-w-sm flex-col overscroll-contain border-l border-slate-200 bg-white shadow-elevated dark:border-slate-800 dark:bg-[#0B101D] xl:static xl:z-auto xl:h-[calc(100vh-4rem)] xl:sticky xl:top-16 xl:w-96 xl:shadow-none"
            >
              <div className="flex items-center justify-between border-b border-slate-100 px-4 py-3.5 dark:border-slate-800">
                <div className="flex items-center gap-2">
                  <div className="flex h-8 w-8 items-center justify-center rounded-lg roadcode-gradient-bg text-white">
                    <Sparkles className="h-4 w-4" aria-hidden="true" />
                  </div>
                  <div>
                    <p className="text-sm font-bold text-navy-900 dark:text-slate-100">Zuno AI Mentor</p>
                    <p className="text-xs text-slate-500 dark:text-slate-400">Contextual assistant</p>
                  </div>
                </div>
                <div className="flex items-center gap-1">
                  <Link
                    to="/ai"
                    onClick={() => setAiDrawerOpen(false)}
                    className="rounded-lg px-2 py-1 text-xs font-medium text-blue-600 transition-colors hover:bg-blue-50 dark:text-blue-400 dark:hover:bg-blue-500/15"
                  >
                    Full Workspace
                  </Link>
                  <button
                    type="button"
                    onClick={() => setAiDrawerOpen(false)}
                    aria-label="Close AI panel"
                    className="rounded-lg p-1.5 text-slate-400 transition-colors hover:bg-slate-100 hover:text-slate-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600 dark:hover:bg-slate-800 dark:hover:text-slate-200"
                  >
                    <X className="h-4 w-4" />
                  </button>
                </div>
              </div>

              <div aria-live="polite" className="flex-1 space-y-3 overflow-y-auto overscroll-contain p-4">
                {quickMessages.length === 0 ? (
                  <div className="space-y-3">
                    <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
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
                        className="w-full rounded-xl border border-slate-200 bg-slate-50/70 p-3 text-left text-xs font-medium text-navy-900 transition-colors hover:border-blue-300 hover:bg-blue-50/50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600 dark:border-slate-800 dark:bg-slate-900/70 dark:text-slate-200 dark:hover:border-blue-500/40 dark:hover:bg-blue-500/10"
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
                        'rounded-2xl px-3.5 py-2.5 text-sm',
                        msg.role === 'USER'
                          ? 'ml-8 whitespace-pre-wrap bg-blue-600 text-white'
                          : 'mr-4 border border-slate-200 bg-slate-50 text-navy-900 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-100',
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
                  <div className="mr-8 rounded-2xl border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-xs text-slate-500 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-400">
                    Zuno AI is thinking…
                  </div>
                )}
              </div>

              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  sendQuickAi();
                }}
                className="flex gap-2 border-t border-slate-100 p-3 dark:border-slate-800"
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
      </div>

      {user && (
        <OnboardingGuideModal userId={user.id} userName={user.name || user.username} />
      )}
    </div>
  );
}
