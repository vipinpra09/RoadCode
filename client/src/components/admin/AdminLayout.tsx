import {
  Activity,
  ArrowLeft,
  BarChart3,
  Briefcase,
  BookMarked,
  FileText,
  LayoutDashboard,
  LogOut,
  Map as MapIcon,
  Menu,
  Moon,
  PanelLeftClose,
  PanelLeftOpen,
  Settings,
  ShieldAlert,
  ShieldCheck,
  Sun,
  Users,
  X,
} from 'lucide-react';
import { useState } from 'react';
import { Link, NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom';
import { useAuth } from '../../hooks/useAuth';
import { useTheme } from '../../hooks/useTheme';
import { useToast } from '../../hooks/useToast';
import { cn } from '../../lib/utils';
import { Badge } from '../ui/badge';
import { Button } from '../ui/button';
import { RoadcodeLogo } from '../layout/RoadcodeLogo';

const adminNavItems = [
  { to: '/admin', label: 'Overview', icon: LayoutDashboard, end: true },
  { to: '/admin/users', label: 'Users', icon: Users, end: false },
  { to: '/admin/roadmaps', label: 'Roadmaps', icon: MapIcon, end: false },
  { to: '/admin/notes', label: 'Study Material', icon: FileText, end: false },
  { to: '/admin/company-packs', label: 'Company Packs', icon: Briefcase, end: false },
  { to: '/admin/resources', label: 'Resources', icon: BookMarked, end: false },
  { to: '/admin/ai-monitor', label: 'AI Monitor', icon: Activity, end: false },
  { to: '/admin/analytics', label: 'Analytics', icon: BarChart3, end: false },
  { to: '/admin/security', label: 'Security & Audit', icon: ShieldAlert, end: false },
  { to: '/admin/privacy', label: 'Privacy & Grievances', icon: ShieldCheck, end: false },
  { to: '/admin/settings', label: 'Settings', icon: Settings, end: false },
];

export function AdminLayout() {
  const { user, logout } = useAuth();
  const { isDark, toggleTheme } = useTheme();
  const { toast } = useToast();
  const navigate = useNavigate();
  const location = useLocation();
  const [collapsed, setCollapsed] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);

  const activeNav =
    adminNavItems.find((item) =>
      item.end ? location.pathname === item.to : location.pathname.startsWith(item.to),
    ) || adminNavItems[0];

  const handleLogout = async () => {
    try {
      const result = await logout();
      if (result?.providerSignOutFailed) {
        toast({
          variant: 'warning',
          title: 'Signed out of RoadCode',
          description:
            'Your Clerk session could not be ended. Use the retry banner if you are on a shared computer.',
        });
      } else {
        toast({ title: 'Signed out', description: 'Administrator session revoked.' });
      }
      navigate('/login');
    } catch {
      toast({ variant: 'error', title: 'Sign-out failed', description: 'Please try signing out again.' });
    }
  };

  const SidebarBody = ({ isMobile = false }: { isMobile?: boolean }) => (
    <div className="flex h-full flex-col justify-between bg-[var(--rc-bg-secondary)]">
      <div>
        <div
          className={cn(
            'flex h-16 items-center border-b border-[var(--rc-border)] px-4',
            collapsed && !isMobile ? 'justify-center' : 'justify-between',
          )}
        >
          <Link
            to="/admin"
            onClick={() => setMobileOpen(false)}
            className="flex items-center gap-2"
          >
            <RoadcodeLogo compact={collapsed && !isMobile} />
            {(!collapsed || isMobile) && (
              <Badge variant="blue" className="text-[10px]">
                ADMIN
              </Badge>
            )}
          </Link>
          {!isMobile ? (
            <button
              type="button"
              onClick={() => setCollapsed((c) => !c)}
              className="rounded-lg p-1.5 text-[var(--rc-text-secondary)] hover:bg-[var(--rc-wash)] hover:text-[var(--rc-text)]"
              aria-label="Toggle admin sidebar"
            >
              {collapsed ? (
                <PanelLeftOpen className="h-4 w-4" />
              ) : (
                <PanelLeftClose className="h-4 w-4" />
              )}
            </button>
          ) : (
            <button
              type="button"
              onClick={() => setMobileOpen(false)}
              className="rounded-lg p-1.5 text-[var(--rc-text-secondary)] hover:bg-[var(--rc-wash)] hover:text-[var(--rc-text)]"
              aria-label="Close navigation"
            >
              <X className="h-5 w-5" />
            </button>
          )}
        </div>

        <nav className="space-y-1 p-3" aria-label="Admin Navigation">
          {adminNavItems.map((item) => {
            const Icon = item.icon;
            return (
              <NavLink
                key={item.to}
                to={item.to}
                end={item.end}
                onClick={() => setMobileOpen(false)}
                className={({ isActive }) =>
                  cn(
                    'flex items-center gap-3 rounded-lg px-3 py-2 text-sm font-medium transition-colors',
                    isActive
                      ? 'bg-[var(--rc-wash)] text-[var(--rc-primary)]'
                      : 'text-[var(--rc-text-secondary)] hover:bg-[var(--rc-wash)] hover:text-[var(--rc-text)]',
                    collapsed && !isMobile && 'justify-center px-2',
                  )
                }
                title={collapsed && !isMobile ? item.label : undefined}
              >
                <Icon className="h-4 w-4 shrink-0" />
                {(!collapsed || isMobile) && <span className="truncate">{item.label}</span>}
              </NavLink>
            );
          })}
        </nav>
      </div>

      <div className="space-y-2 border-t border-[var(--rc-border)] p-3">
        <Link
          to="/dashboard"
          className={cn(
            'flex items-center gap-2.5 rounded-lg border border-[var(--rc-border)] bg-[var(--rc-surface)] px-3 py-2 text-xs font-semibold text-[var(--rc-text)] transition hover:bg-[var(--rc-wash)]',
            collapsed && !isMobile && 'justify-center px-2',
          )}
          title="Return to Learner App"
        >
          <ArrowLeft className="h-3.5 w-3.5 shrink-0" />
          {(!collapsed || isMobile) && <span>Learner Workspace</span>}
        </Link>
        <button
          type="button"
          onClick={handleLogout}
          className={cn(
            'flex w-full items-center gap-2.5 rounded-lg px-3 py-2 text-xs font-semibold text-[var(--rc-danger-text)] transition hover:bg-[var(--rc-danger-bg)]',
            collapsed && !isMobile && 'justify-center px-2',
          )}
        >
          <LogOut className="h-3.5 w-3.5 shrink-0" />
          {(!collapsed || isMobile) && <span>Sign Out</span>}
        </button>
      </div>
    </div>
  );

  return (
    <div className="flex min-h-screen bg-[var(--rc-bg)] text-[var(--rc-text)]">
      {/* Desktop Sidebar */}
      <aside
        className={cn(
          'hidden shrink-0 border-r border-[var(--rc-border)] transition-all duration-200 lg:block',
          collapsed ? 'w-[72px]' : 'w-64',
        )}
      >
        <div className="sticky top-0 h-screen">
          <SidebarBody />
        </div>
      </aside>

      {/* Mobile Drawer */}
      {mobileOpen && (
        <div className="fixed inset-0 z-50 flex lg:hidden">
          <div
            className="fixed inset-0 bg-[var(--rc-overlay)] backdrop-blur-sm"
            onClick={() => setMobileOpen(false)}
          />
          <aside className="relative z-10 w-68 max-w-[85vw] border-r border-[var(--rc-border)] bg-[var(--rc-bg-secondary)] shadow-elevated">
            <SidebarBody isMobile />
          </aside>
        </div>
      )}

      {/* Main Content */}
      <div className="flex min-w-0 flex-1 flex-col">
        <header className="sticky top-0 z-30 flex h-16 items-center justify-between border-b border-[var(--rc-border)] bg-[var(--rc-surface)] px-4 sm:px-6">
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={() => setMobileOpen(true)}
              className="rounded-lg p-2 text-[var(--rc-text-secondary)] hover:bg-[var(--rc-wash)] hover:text-[var(--rc-text)] lg:hidden"
              aria-label="Open admin menu"
            >
              <Menu className="h-5 w-5" />
            </button>
            <div>
              <h1 className="font-display text-base font-bold text-[var(--rc-text)] sm:text-lg">
                {activeNav.label}
              </h1>
              <p className="hidden text-xs text-[var(--rc-text-secondary)] sm:block">
                RoadCode Platform Administration Console
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2.5">
            <button
              type="button"
              onClick={toggleTheme}
              aria-label={isDark ? 'Switch to Day Mode' : 'Switch to Night Mode'}
              className="inline-flex h-9 w-9 items-center justify-center rounded-lg border border-[var(--rc-border)] bg-[var(--rc-surface)] text-[var(--rc-text-secondary)] transition hover:bg-[var(--rc-wash)] hover:text-[var(--rc-text)]"
            >
              {isDark ? <Sun className="h-4 w-4 text-[var(--rc-warning)]" /> : <Moon className="h-4 w-4" />}
            </button>

            <div className="hidden items-center gap-2 rounded-lg border border-[var(--rc-border)] bg-[var(--rc-bg-secondary)] px-3 py-1.5 sm:flex">
              <span className="h-2 w-2 rounded-full bg-[var(--rc-success)]" />
              <span className="text-xs font-semibold text-[var(--rc-text)]">
                {user?.username}
              </span>
              <Badge variant="blue" className="text-[10px]">
                ADMIN
              </Badge>
            </div>

            <Link to="/dashboard" className="sm:hidden">
              <Button variant="outline" size="sm">
                App
              </Button>
            </Link>
          </div>
        </header>

        <main className="mx-auto w-full max-w-7xl flex-1 p-4 sm:p-6">
          <Outlet />
        </main>
      </div>
    </div>
  );
}
