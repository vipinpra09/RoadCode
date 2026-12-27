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
      await logout();
      toast({ title: 'Signed out', description: 'Administrator session revoked.' });
      navigate('/login');
    } catch {
      toast({ variant: 'error', title: 'Sign-out failed', description: 'Please try signing out again.' });
    }
  };

  const SidebarBody = ({ isMobile = false }: { isMobile?: boolean }) => (
    <div className="flex h-full flex-col justify-between bg-white dark:bg-[#0B101D]">
      <div>
        <div
          className={cn(
            'flex h-16 items-center border-b border-slate-200/80 px-4 dark:border-slate-800',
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
              className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-navy-900 dark:hover:bg-slate-800"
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
              className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-100"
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
                      ? 'bg-navy-900 text-white dark:bg-blue-600'
                      : 'text-slate-600 hover:bg-slate-100 hover:text-navy-900 dark:text-slate-300 dark:hover:bg-slate-800/70',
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

      <div className="space-y-2 border-t border-slate-200/80 p-3 dark:border-slate-800">
        <Link
          to="/dashboard"
          className={cn(
            'flex items-center gap-2.5 rounded-lg border border-slate-200 px-3 py-2 text-xs font-semibold text-slate-700 transition hover:bg-slate-50 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800',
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
            'flex w-full items-center gap-2.5 rounded-lg px-3 py-2 text-xs font-semibold text-red-600 transition hover:bg-red-50 dark:text-red-400 dark:hover:bg-red-950/30',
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
    <div className="flex min-h-screen bg-[#F8FAFC] text-navy-900 dark:bg-[#060A14] dark:text-slate-100">
      {/* Desktop Sidebar */}
      <aside
        className={cn(
          'hidden shrink-0 border-r border-slate-200/90 transition-all duration-200 dark:border-slate-800 lg:block',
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
            className="fixed inset-0 bg-slate-900/50 backdrop-blur-xs"
            onClick={() => setMobileOpen(false)}
          />
          <aside className="relative z-10 w-68 max-w-[85vw] border-r border-slate-200 bg-white dark:border-slate-800 dark:bg-[#0B101D]">
            <SidebarBody isMobile />
          </aside>
        </div>
      )}

      {/* Main Content */}
      <div className="flex min-w-0 flex-1 flex-col">
        <header className="sticky top-0 z-30 flex h-16 items-center justify-between border-b border-slate-200/90 bg-white/95 px-4 backdrop-blur-sm dark:border-slate-800 dark:bg-[#0B101D]/95 sm:px-6">
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={() => setMobileOpen(true)}
              className="rounded-lg p-2 text-slate-600 hover:bg-slate-100 lg:hidden dark:text-slate-300 dark:hover:bg-slate-800"
              aria-label="Open admin menu"
            >
              <Menu className="h-5 w-5" />
            </button>
            <div>
              <h1 className="font-display text-base font-bold text-navy-900 dark:text-white sm:text-lg">
                {activeNav.label}
              </h1>
              <p className="hidden text-xs text-slate-500 dark:text-slate-400 sm:block">
                RoadCode Platform Administration Console
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2.5">
            <button
              type="button"
              onClick={toggleTheme}
              aria-label={isDark ? 'Switch to Day Mode' : 'Switch to Night Mode'}
              className="inline-flex h-9 w-9 items-center justify-center rounded-lg border border-slate-200 bg-white text-slate-600 hover:bg-slate-50 dark:border-slate-700 dark:bg-[#11192C] dark:text-slate-300"
            >
              {isDark ? <Sun className="h-4 w-4 text-amber-400" /> : <Moon className="h-4 w-4" />}
            </button>

            <div className="hidden items-center gap-2 rounded-lg border border-slate-200 bg-slate-50 px-3 py-1.5 dark:border-slate-800 dark:bg-slate-900 sm:flex">
              <span className="h-2 w-2 rounded-full bg-emerald-500" />
              <span className="text-xs font-semibold text-navy-900 dark:text-slate-100">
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
