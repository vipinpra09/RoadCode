import {
  BarChart3,
  BookMarked,
  CalendarClock,
  Compass,
  LayoutDashboard,
  LogOut,
  Map as MapIcon,
  Menu,
  PanelLeftClose,
  PanelLeftOpen,
  Send,
  Settings,
  Sparkles,
  User,
  X,
} from 'lucide-react';
import React, { useState } from 'react';
import { Link, NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom';
import { useAuth } from '../../hooks/useAuth';
import { useToast } from '../../hooks/useToast';
import { apiRequest } from '../../lib/api';
import { cn } from '../../lib/utils';
import { Button } from '../ui/button';
import { Input } from '../ui/input';
import { ZunoLogo } from './ZunoLogo';

const navItems = [
  { to: '/dashboard', label: 'Dashboard', icon: LayoutDashboard },
  { to: '/roadmaps', label: 'My Roadmaps', icon: MapIcon },
  { to: '/explore', label: 'Explore Roadmaps', icon: Compass },
  { to: '/ai', label: 'Zuno AI', icon: Sparkles },
  { to: '/planner', label: 'Study Planner', icon: CalendarClock },
  { to: '/analytics', label: 'Progress Analytics', icon: BarChart3 },
  { to: '/resources', label: 'Resources', icon: BookMarked },
  { to: '/settings', label: 'Settings', icon: Settings },
];

export function AppShell() {
  const { user, logout } = useAuth();
  const { toast } = useToast();
  const navigate = useNavigate();
  const location = useLocation();

  const [collapsed, setCollapsed] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);
  const [aiDrawerOpen, setAiDrawerOpen] = useState(false);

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
    navItems.find((item) => location.pathname.startsWith(item.to))?.label || 'ZUNO';

  const SidebarContent = ({ isMobile = false }: { isMobile?: boolean }) => (
    <div className="flex h-full flex-col justify-between bg-white">
      <div>
        <div
          className={cn(
            'flex h-16 items-center border-b border-slate-100 px-4',
            collapsed && !isMobile ? 'justify-center' : 'justify-between',
          )}
        >
          <Link to="/dashboard" onClick={() => setMobileOpen(false)}>
            <ZunoLogo compact={collapsed && !isMobile} />
          </Link>
          {!isMobile && (
            <button
              type="button"
              onClick={() => setCollapsed((v) => !v)}
              aria-label={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}
              className="hidden rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-navy-900 lg:inline-flex"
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
              className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100"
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
                    'flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-medium transition-all',
                    isActive
                      ? 'bg-blue-50 text-blue-700 font-semibold shadow-2xs'
                      : 'text-slate-600 hover:bg-slate-50 hover:text-navy-900',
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
        </nav>
      </div>

      <div className="border-t border-slate-100 p-3">
        <div
          className={cn(
            'flex items-center gap-3 rounded-xl bg-slate-50 p-2.5',
            collapsed && !isMobile && 'justify-center p-2',
          )}
        >
          <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-blue-100 text-blue-700 font-bold text-sm">
            {user?.username?.slice(0, 2).toUpperCase() || <User className="h-4 w-4" />}
          </div>
          {(!collapsed || isMobile) && (
            <div className="min-w-0 flex-1">
              <p className="truncate text-sm font-semibold text-navy-900">
                {user?.username}
              </p>
              <p className="text-xs text-slate-500">Username-only account</p>
            </div>
          )}
        </div>

        <div className={cn('mt-2 flex gap-1.5', collapsed && !isMobile && 'flex-col')}>
          <Link
            to="/settings"
            onClick={() => setMobileOpen(false)}
            className={cn(
              'flex flex-1 items-center justify-center gap-1.5 rounded-xl px-2.5 py-2 text-xs font-medium text-slate-600 hover:bg-slate-100 hover:text-navy-900',
            )}
            title="Account Settings"
          >
            <Settings className="h-3.5 w-3.5" />
            {(!collapsed || isMobile) && <span>Account</span>}
          </Link>
          <button
            type="button"
            onClick={handleLogout}
            className="flex flex-1 items-center justify-center gap-1.5 rounded-xl px-2.5 py-2 text-xs font-medium text-red-600 hover:bg-red-50"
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
    <div className="flex min-h-screen bg-[#F8FAFC]">
      {/* Desktop Sidebar */}
      <aside
        className={cn(
          'hidden shrink-0 border-r border-slate-200/80 bg-white transition-all duration-200 lg:block',
          collapsed ? 'w-[76px]' : 'w-64',
        )}
      >
        <div className="sticky top-0 h-screen">
          <SidebarContent />
        </div>
      </aside>

      {/* Mobile Navigation Drawer */}
      {mobileOpen && (
        <div className="fixed inset-0 z-50 flex lg:hidden">
          <div
            className="fixed inset-0 bg-navy-950/40 backdrop-blur-xs"
            onClick={() => setMobileOpen(false)}
          />
          <aside className="relative z-10 w-72 max-w-[85vw] border-r border-slate-200 bg-white shadow-elevated">
            <SidebarContent isMobile />
          </aside>
        </div>
      )}

      {/* Main Content Column */}
      <div className="flex min-w-0 flex-1 flex-col">
        <header className="sticky top-0 z-30 flex h-16 items-center justify-between border-b border-slate-200/80 bg-white/90 px-4 backdrop-blur-md sm:px-6">
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={() => setMobileOpen(true)}
              aria-label="Open navigation menu"
              className="rounded-xl p-2 text-slate-600 hover:bg-slate-100 lg:hidden"
            >
              <Menu className="h-5 w-5" />
            </button>
            <div>
              <h1 className="text-base font-bold text-navy-900 sm:text-lg">
                {currentPage}
              </h1>
            </div>
          </div>

          <div className="flex items-center gap-2.5">
            <Button
              variant="outline"
              size="sm"
              onClick={() => navigate('/roadmaps?new=1')}
              className="hidden sm:inline-flex"
            >
              + New Roadmap
            </Button>
            <Button
              variant="gradient"
              size="sm"
              onClick={() => setAiDrawerOpen((v) => !v)}
            >
              <Sparkles className="h-4 w-4" />
              <span>Zuno AI</span>
            </Button>
          </div>
        </header>

        <div className="flex flex-1">
          <main className="mx-auto w-full max-w-7xl flex-1 p-4 sm:p-6 lg:p-8">
            <Outlet />
          </main>

          {/* Optional Contextual AI Panel */}
          {aiDrawerOpen && (
            <aside className="fixed inset-y-0 right-0 z-40 flex w-full max-w-sm flex-col border-l border-slate-200 bg-white shadow-elevated xl:static xl:z-auto xl:h-[calc(100vh-4rem)] xl:sticky xl:top-16 xl:w-96 xl:shadow-none">
              <div className="flex items-center justify-between border-b border-slate-100 px-4 py-3.5">
                <div className="flex items-center gap-2">
                  <div className="flex h-8 w-8 items-center justify-center rounded-lg zuno-gradient-bg text-white">
                    <Sparkles className="h-4 w-4" />
                  </div>
                  <div>
                    <p className="text-sm font-bold text-navy-900">Zuno AI Mentor</p>
                    <p className="text-xs text-slate-500">Contextual assistant</p>
                  </div>
                </div>
                <div className="flex items-center gap-1">
                  <Link
                    to="/ai"
                    onClick={() => setAiDrawerOpen(false)}
                    className="rounded-lg px-2 py-1 text-xs font-medium text-blue-600 hover:bg-blue-50"
                  >
                    Full Workspace
                  </Link>
                  <button
                    type="button"
                    onClick={() => setAiDrawerOpen(false)}
                    aria-label="Close AI panel"
                    className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100"
                  >
                    <X className="h-4 w-4" />
                  </button>
                </div>
              </div>

              <div className="flex-1 space-y-3 overflow-y-auto p-4">
                {quickMessages.length === 0 ? (
                  <div className="space-y-3">
                    <p className="text-xs font-medium text-slate-500">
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
                        className="w-full rounded-xl border border-slate-200 bg-slate-50/70 p-3 text-left text-xs font-medium text-navy-900 transition hover:border-blue-300 hover:bg-blue-50/50"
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
                        'rounded-2xl px-3.5 py-2.5 text-sm whitespace-pre-wrap',
                        msg.role === 'USER'
                          ? 'ml-8 bg-blue-600 text-white'
                          : 'mr-4 border border-slate-200 bg-slate-50 text-navy-900',
                      )}
                    >
                      {msg.content}
                    </div>
                  ))
                )}
                {quickLoading && (
                  <div className="mr-8 rounded-2xl border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-xs text-slate-500">
                    Zuno AI is thinking...
                  </div>
                )}
              </div>

              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  sendQuickAi();
                }}
                className="flex gap-2 border-t border-slate-100 p-3"
              >
                <Input
                  value={quickPrompt}
                  onChange={(e) => setQuickPrompt(e.target.value)}
                  placeholder="Ask Zuno AI..."
                  disabled={quickLoading}
                />
                <Button type="submit" size="icon" disabled={quickLoading || !quickPrompt.trim()}>
                  <Send className="h-4 w-4" />
                </Button>
              </form>
            </aside>
          )}
        </div>
      </div>
    </div>
  );
}
