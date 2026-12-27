import { useMutation, useQuery } from '@tanstack/react-query';
import type { AuthUser, Difficulty } from '@roadcode/shared';
import {
  CheckCircle2,
  Clock,
  KeyRound,
  LogOut,
  Moon,
  Palette,
  Save,
  Shield,
  ShieldCheck,
  Sliders,
  Sparkles,
  Sun,
  User,
} from 'lucide-react';
import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { PandaSettings } from '../components/panda';
import { DpdpRightsCenter } from '../components/privacy/DpdpRightsCenter';
import { Button } from '../components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '../components/ui/card';
import { Input, Label, Select } from '../components/ui/input';
import { useAuth } from '../hooks/useAuth';
import { useTheme } from '../hooks/useTheme';
import { useToast } from '../hooks/useToast';
import { apiRequest } from '../lib/api';
import { queryClient } from '../lib/queryClient';

type SettingsTab = 'all' | 'profile' | 'learning' | 'security' | 'privacy';

const GOAL_PRESETS = [30, 45, 60, 90, 120] as const;

const LEARNING_STYLE_PRESETS = [
  'Project-first with concise theory',
  'Visual diagrams & intuition first',
  'Deep theory + coding drills',
] as const;

function getInitials(name?: string | null, username?: string | null) {
  const source = (name || username || 'Z').trim();
  const parts = source.split(/\s+/).filter(Boolean);
  if (parts.length >= 2) {
    return `${parts[0][0]}${parts[1][0]}`.toUpperCase();
  }
  return source.slice(0, 2).toUpperCase();
}

export function SettingsPage() {
  const { user, setUser, logout } = useAuth();
  const { theme, setTheme } = useTheme();
  const { toast } = useToast();
  const navigate = useNavigate();

  const [activeTab, setActiveTab] = useState<SettingsTab>('all');
  const [loggingOut, setLoggingOut] = useState(false);

  // Preferences state
  const [dailyGoalMinutes, setDailyGoalMinutes] = useState(60);
  const [preferredDifficulty, setPreferredDifficulty] =
    useState<Difficulty>('INTERMEDIATE');
  const [learningStyle, setLearningStyle] = useState('');

  // Profile & Username state
  const [profileName, setProfileName] = useState(user?.name || '');
  const [newUsername, setNewUsername] = useState(user?.username || '');
  const [usernamePassword, setUsernamePassword] = useState('');

  // Password change state
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmNewPassword, setConfirmNewPassword] = useState('');

  const prefsQuery = useQuery({
    queryKey: ['users', 'preferences'],
    queryFn: () =>
      apiRequest<{
        dailyGoalMinutes: number;
        preferredDifficulty: Difficulty;
        learningStyle: string;
      }>('/users/preferences'),
  });

  useEffect(() => {
    if (prefsQuery.data) {
      setDailyGoalMinutes(prefsQuery.data.dailyGoalMinutes);
      setPreferredDifficulty(prefsQuery.data.preferredDifficulty);
      setLearningStyle(prefsQuery.data.learningStyle);
    }
  }, [prefsQuery.data]);

  useEffect(() => {
    if (user?.name !== undefined) setProfileName(user.name);
    if (user?.username) setNewUsername(user.username);
  }, [user?.name, user?.username]);

  const prefsMutation = useMutation({
    mutationFn: () =>
      apiRequest('/users/preferences', {
        method: 'PUT',
        body: JSON.stringify({
          dailyGoalMinutes,
          preferredDifficulty,
          learningStyle,
        }),
      }),
    onSuccess: () => {
      toast({ variant: 'success', title: 'Learning preferences saved' });
      queryClient.invalidateQueries({ queryKey: ['users', 'preferences'] });
    },
    onError: (err) =>
      toast({
        variant: 'error',
        title: 'Could not save preferences',
        description: err instanceof Error ? err.message : undefined,
      }),
  });

  const profileMutation = useMutation({
    mutationFn: () =>
      apiRequest<{ user: AuthUser }>('/users/profile', {
        method: 'PUT',
        body: JSON.stringify({
          name: profileName,
        }),
      }),
    onSuccess: (res) => {
      setUser(res.user);
      toast({ variant: 'success', title: 'Profile name updated' });
    },
    onError: (err) =>
      toast({
        variant: 'error',
        title: 'Could not update profile',
        description: err instanceof Error ? err.message : undefined,
      }),
  });

  const usernameMutation = useMutation({
    mutationFn: () =>
      apiRequest<{ user: AuthUser }>('/users/username', {
        method: 'PUT',
        body: JSON.stringify({
          username: newUsername,
          currentPassword: usernamePassword,
        }),
      }),
    onSuccess: (res) => {
      setUser(res.user);
      setUsernamePassword('');
      toast({ variant: 'success', title: 'Username updated' });
    },
    onError: (err) =>
      toast({
        variant: 'error',
        title: 'Could not update username',
        description: err instanceof Error ? err.message : undefined,
      }),
  });

  const passwordMutation = useMutation({
    mutationFn: () =>
      apiRequest('/auth/change-password', {
        method: 'POST',
        body: JSON.stringify({
          currentPassword,
          newPassword,
          confirmNewPassword,
        }),
      }),
    onSuccess: () => {
      setCurrentPassword('');
      setNewPassword('');
      setConfirmNewPassword('');
      toast({
        variant: 'success',
        title: 'Password changed',
        description: 'Other active sessions have been revoked for security.',
      });
    },
    onError: (err) =>
      toast({
        variant: 'error',
        title: 'Password change failed',
        description: err instanceof Error ? err.message : undefined,
      }),
  });

  const handleLogout = async () => {
    setLoggingOut(true);
    try {
      await logout();
      toast({ title: 'Signed out', description: 'Your session has been revoked.' });
      navigate('/login');
    } catch {
      toast({
        variant: 'error',
        title: 'Sign-out failed',
        description: 'Your session may still be active. Please try signing out again.',
      });
    } finally {
      setLoggingOut(false);
    }
  };

  const displayName = user?.name?.trim() || user?.username || 'Learner';
  const initials = getInitials(user?.name, user?.username);

  const showProfile = activeTab === 'all' || activeTab === 'profile';
  const showLearning = activeTab === 'all' || activeTab === 'learning';
  const showSecurity = activeTab === 'all' || activeTab === 'security';
  const showPrivacy = activeTab === 'all' || activeTab === 'privacy';

  const tabs: Array<{ id: SettingsTab; label: string; icon: typeof User }> = [
    { id: 'all', label: 'All Settings', icon: Sliders },
    { id: 'profile', label: 'Profile & Theme', icon: Palette },
    { id: 'learning', label: 'Learning Targets', icon: Sparkles },
    { id: 'security', label: 'Security', icon: KeyRound },
    { id: 'privacy', label: 'Privacy & DPDP', icon: ShieldCheck },
  ];

  return (
    <div className="mx-auto max-w-6xl space-y-6 pb-8">
      {/* Top Header & Profile Summary Banner */}
      <div className="relative overflow-hidden rounded-2xl border border-slate-200/90 bg-white p-6 shadow-soft dark:border-slate-800 dark:bg-[#0F172A]">
        <div className="pointer-events-none absolute -right-16 -top-16 h-48 w-48 rounded-full bg-gradient-to-br from-blue-500/10 via-violet-500/10 to-transparent blur-2xl" />
        <div className="relative flex flex-col gap-5 lg:flex-row lg:items-center lg:justify-between">
          <div className="flex items-center gap-4">
            <div className="flex h-14 w-14 shrink-0 items-center justify-center rounded-2xl bg-gradient-to-br from-blue-600 to-violet-600 text-lg font-extrabold text-white shadow-md shadow-blue-600/20">
              {initials}
            </div>
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <h2 className="text-2xl font-bold tracking-tight text-navy-900 dark:text-slate-100">
                  Account &amp; Preferences
                </h2>
                <span className="inline-flex items-center gap-1 rounded-full border border-emerald-200 bg-emerald-50 px-2.5 py-0.5 text-[11px] font-semibold text-emerald-700 dark:border-emerald-500/30 dark:bg-emerald-500/10 dark:text-emerald-300">
                  <ShieldCheck className="h-3 w-3" />
                  Zero-PII Account
                </span>
              </div>
              <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
                Signed in as{' '}
                <span className="font-semibold text-navy-900 dark:text-slate-200">
                  {displayName}
                </span>
                {user?.username ? (
                  <span className="ml-1.5 text-slate-400 dark:text-slate-500">
                    @{user.username}
                  </span>
                ) : null}
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            <div className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-slate-50 px-3 py-1.5 text-xs font-semibold text-slate-700 dark:border-slate-700 dark:bg-slate-800/70 dark:text-slate-200">
              {theme === 'dark' ? (
                <Moon className="h-3.5 w-3.5 text-violet-400" />
              ) : (
                <Sun className="h-3.5 w-3.5 text-amber-500" />
              )}
              <span>{theme === 'dark' ? 'Night Mode' : 'Day Mode'}</span>
            </div>
            <div className="inline-flex items-center gap-1.5 rounded-xl border border-blue-200/80 bg-blue-50/70 px-3 py-1.5 text-xs font-semibold text-blue-700 dark:border-blue-500/30 dark:bg-blue-500/10 dark:text-blue-300">
              <Clock className="h-3.5 w-3.5" />
              <span>Goal: {dailyGoalMinutes}m / day</span>
            </div>
            <div className="inline-flex items-center gap-1.5 rounded-xl border border-violet-200/80 bg-violet-50/70 px-3 py-1.5 text-xs font-semibold text-violet-700 dark:border-violet-500/30 dark:bg-violet-500/10 dark:text-violet-300">
              <Sparkles className="h-3.5 w-3.5" />
              <span className="capitalize">{preferredDifficulty.toLowerCase()}</span>
            </div>
          </div>
        </div>

        {/* Category Filter Tabs */}
        <div className="mt-5 flex flex-wrap gap-2 border-t border-slate-100 pt-4 dark:border-slate-800">
          {tabs.map((tab) => {
            const Icon = tab.icon;
            const isActive = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => setActiveTab(tab.id)}
                className={`inline-flex items-center gap-2 rounded-xl px-3.5 py-2 text-xs font-semibold transition ${
                  isActive
                    ? 'bg-gradient-to-r from-blue-600 to-violet-600 text-white shadow-sm shadow-blue-600/20'
                    : 'border border-slate-200 bg-white text-slate-600 hover:border-slate-300 hover:bg-slate-50 dark:border-slate-700/80 dark:bg-slate-900/60 dark:text-slate-300 dark:hover:border-slate-600 dark:hover:bg-slate-800'
                }`}
              >
                <Icon className="h-3.5 w-3.5" />
                {tab.label}
              </button>
            );
          })}
        </div>
      </div>

      {/* Profile & Appearance Grid */}
      {showProfile && (
        <div className="grid gap-6 lg:grid-cols-2">
          {/* Profile Card */}
          <Card className="border-slate-200/90 shadow-soft dark:border-slate-800">
            <CardHeader>
              <div className="flex items-center gap-3">
                <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-blue-50 text-blue-600 dark:bg-blue-500/15 dark:text-blue-400">
                  <User className="h-5 w-5" />
                </div>
                <div>
                  <CardTitle>Profile Identity</CardTitle>
                  <CardDescription>
                    Your display name shown in greetings and your sidebar profile.
                  </CardDescription>
                </div>
              </div>
            </CardHeader>
            <CardContent>
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  profileMutation.mutate();
                }}
                className="space-y-4"
              >
                <div className="grid gap-4 sm:grid-cols-2">
                  <div>
                    <Label htmlFor="set-name">Full Name</Label>
                    <Input
                      id="set-name"
                      required
                      value={profileName}
                      onChange={(e) => setProfileName(e.target.value)}
                      placeholder="Enter your name"
                    />
                  </div>
                  <div>
                    <Label>Username</Label>
                    <Input value={user?.username ? `@${user.username}` : ''} disabled />
                  </div>
                </div>
                <div className="flex items-center justify-between pt-1">
                  <span className="text-xs text-slate-500 dark:text-slate-400">
                    Displayed across your dashboard &amp; profile card.
                  </span>
                  <Button
                    type="submit"
                    variant="gradient"
                    loading={profileMutation.isPending}
                    disabled={!profileName.trim() || profileName.trim() === (user?.name || '')}
                  >
                    <Save className="h-4 w-4" />
                    Save Profile
                  </Button>
                </div>
              </form>
            </CardContent>
          </Card>

          {/* Appearance (Day & Night Mode) */}
          <Card className="border-slate-200/90 shadow-soft dark:border-slate-800">
            <CardHeader>
              <div className="flex items-center gap-3">
                <div
                  className={`flex h-10 w-10 items-center justify-center rounded-xl ${
                    theme === 'dark'
                      ? 'bg-violet-500/15 text-violet-400'
                      : 'bg-amber-50 text-amber-600'
                  }`}
                >
                  {theme === 'dark' ? (
                    <Moon className="h-5 w-5" />
                  ) : (
                    <Sun className="h-5 w-5" />
                  )}
                </div>
                <div>
                  <CardTitle>Appearance Theme</CardTitle>
                  <CardDescription>
                    Switch between crisp Day Mode and slate Night Mode.
                  </CardDescription>
                </div>
              </div>
            </CardHeader>
            <CardContent>
              <div className="grid gap-3 sm:grid-cols-2">
                <button
                  type="button"
                  onClick={() => setTheme('light')}
                  className={`group relative flex flex-col gap-3 rounded-2xl border-2 p-4 text-left transition ${
                    theme === 'light'
                      ? 'border-blue-600 bg-blue-50/70 text-navy-900 shadow-sm dark:bg-blue-500/15 dark:text-white'
                      : 'border-slate-200 hover:border-slate-300 dark:border-slate-700/80 dark:hover:border-slate-600'
                  }`}
                >
                  <div className="flex w-full items-center justify-between">
                    <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-amber-100 text-amber-600">
                      <Sun className="h-4.5 w-4.5" />
                    </div>
                    {theme === 'light' && (
                      <span className="inline-flex items-center gap-1 rounded-full bg-blue-600 px-2 py-0.5 text-[10px] font-bold text-white">
                        <CheckCircle2 className="h-3 w-3" />
                        Active
                      </span>
                    )}
                  </div>
                  {/* Mini UI preview bar */}
                  <div className="space-y-1.5 rounded-lg border border-slate-200 bg-white p-2">
                    <div className="flex items-center gap-1.5">
                      <span className="h-2 w-2 rounded-full bg-blue-500" />
                      <span className="h-1.5 w-14 rounded-full bg-slate-200" />
                    </div>
                    <div className="h-1.5 w-full rounded-full bg-slate-100" />
                  </div>
                  <div>
                    <p className="text-sm font-bold">Day Mode</p>
                    <p className="text-xs text-slate-500 dark:text-slate-400">
                      Crisp white workspace
                    </p>
                  </div>
                </button>

                <button
                  type="button"
                  onClick={() => setTheme('dark')}
                  className={`group relative flex flex-col gap-3 rounded-2xl border-2 p-4 text-left transition ${
                    theme === 'dark'
                      ? 'border-violet-500 bg-violet-50/70 text-navy-900 shadow-sm dark:bg-violet-500/15 dark:text-white'
                      : 'border-slate-200 hover:border-slate-300 dark:border-slate-700/80 dark:hover:border-slate-600'
                  }`}
                >
                  <div className="flex w-full items-center justify-between">
                    <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-slate-800 text-violet-300">
                      <Moon className="h-4.5 w-4.5" />
                    </div>
                    {theme === 'dark' && (
                      <span className="inline-flex items-center gap-1 rounded-full bg-violet-600 px-2 py-0.5 text-[10px] font-bold text-white">
                        <CheckCircle2 className="h-3 w-3" />
                        Active
                      </span>
                    )}
                  </div>
                  {/* Mini dark UI preview bar */}
                  <div className="space-y-1.5 rounded-lg border border-slate-700 bg-[#0B1120] p-2">
                    <div className="flex items-center gap-1.5">
                      <span className="h-2 w-2 rounded-full bg-violet-400" />
                      <span className="h-1.5 w-14 rounded-full bg-slate-700" />
                    </div>
                    <div className="h-1.5 w-full rounded-full bg-slate-800" />
                  </div>
                  <div>
                    <p className="text-sm font-bold">Night Mode</p>
                    <p className="text-xs text-slate-500 dark:text-slate-400">
                      Deep slate dark theme
                    </p>
                  </div>
                </button>
              </div>
            </CardContent>
          </Card>
        </div>
      )}

      {/* Panda Companion Settings */}
      {showLearning && <PandaSettings />}

      {/* Learning Preferences */}
      {showLearning && (
        <Card className="border-slate-200/90 shadow-soft dark:border-slate-800">
          <CardHeader>
            <div className="flex items-center gap-3">
              <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-indigo-50 text-indigo-600 dark:bg-indigo-500/15 dark:text-indigo-400">
                <Sliders className="h-5 w-5" />
              </div>
              <div>
                <CardTitle>Learning Preferences</CardTitle>
                <CardDescription>
                  Zuno AI uses these defaults when generating study plans and roadmaps.
                </CardDescription>
              </div>
            </div>
          </CardHeader>
          <CardContent>
            <form
              onSubmit={(e) => {
                e.preventDefault();
                prefsMutation.mutate();
              }}
              className="space-y-5"
            >
              <div className="grid gap-5 sm:grid-cols-2">
                <div className="space-y-2">
                  <Label htmlFor="set-goal">Daily Study Goal (minutes)</Label>
                  <Input
                    id="set-goal"
                    type="number"
                    min={10}
                    max={720}
                    value={dailyGoalMinutes}
                    onChange={(e) => setDailyGoalMinutes(Number(e.target.value) || 60)}
                  />
                  <div className="flex flex-wrap gap-1.5 pt-1">
                    {GOAL_PRESETS.map((mins) => (
                      <button
                        key={mins}
                        type="button"
                        onClick={() => setDailyGoalMinutes(mins)}
                        className={`rounded-lg px-2.5 py-1 text-xs font-semibold transition ${
                          dailyGoalMinutes === mins
                            ? 'bg-blue-600 text-white shadow-xs'
                            : 'border border-slate-200 bg-slate-50 text-slate-600 hover:border-slate-300 dark:border-slate-700 dark:bg-slate-800/70 dark:text-slate-300'
                        }`}
                      >
                        {mins}m
                      </button>
                    ))}
                  </div>
                </div>

                <div className="space-y-2">
                  <Label htmlFor="set-diff">Preferred Difficulty</Label>
                  <Select
                    id="set-diff"
                    value={preferredDifficulty}
                    onChange={(e) => setPreferredDifficulty(e.target.value as Difficulty)}
                  >
                    <option value="BEGINNER">Beginner</option>
                    <option value="INTERMEDIATE">Intermediate</option>
                    <option value="ADVANCED">Advanced</option>
                    <option value="EXPERT">Expert</option>
                  </Select>
                  <p className="pt-1 text-xs text-slate-500 dark:text-slate-400">
                    Sets default depth for AI-generated modules &amp; quizzes.
                  </p>
                </div>
              </div>

              <div className="space-y-2">
                <Label htmlFor="set-style">Learning Style</Label>
                <Input
                  id="set-style"
                  value={learningStyle}
                  onChange={(e) => setLearningStyle(e.target.value)}
                  placeholder="e.g. Project-first with concise theory"
                />
                <div className="flex flex-wrap gap-1.5 pt-1">
                  {LEARNING_STYLE_PRESETS.map((preset) => (
                    <button
                      key={preset}
                      type="button"
                      onClick={() => setLearningStyle(preset)}
                      className={`rounded-lg px-2.5 py-1 text-xs font-medium transition ${
                        learningStyle === preset
                          ? 'bg-violet-600 text-white'
                          : 'border border-slate-200 bg-slate-50 text-slate-600 hover:border-slate-300 dark:border-slate-700 dark:bg-slate-800/70 dark:text-slate-300'
                      }`}
                    >
                      {preset}
                    </button>
                  ))}
                </div>
              </div>

              <div className="flex justify-end border-t border-slate-100 pt-4 dark:border-slate-800">
                <Button type="submit" variant="gradient" loading={prefsMutation.isPending}>
                  <Save className="h-4 w-4" />
                  Save Preferences
                </Button>
              </div>
            </form>
          </CardContent>
        </Card>
      )}

      {/* Security & Credentials Grid */}
      {showSecurity && (
        <div className="grid gap-6 lg:grid-cols-2">
          {/* Change Username */}
          <Card className="border-slate-200/90 shadow-soft dark:border-slate-800">
            <CardHeader>
              <div className="flex items-center gap-3">
                <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-blue-50 text-blue-600 dark:bg-blue-500/15 dark:text-blue-400">
                  <User className="h-5 w-5" />
                </div>
                <div>
                  <CardTitle>Change Username</CardTitle>
                  <CardDescription>
                    3–20 characters (letters, numbers, underscores), checked uniquely.
                  </CardDescription>
                </div>
              </div>
            </CardHeader>
            <CardContent>
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  usernameMutation.mutate();
                }}
                className="space-y-4"
              >
                <div>
                  <Label htmlFor="set-username">New Username</Label>
                  <Input
                    id="set-username"
                    required
                    value={newUsername}
                    onChange={(e) => setNewUsername(e.target.value)}
                  />
                </div>
                <div>
                  <Label htmlFor="set-user-pass">Confirm Current Password</Label>
                  <Input
                    id="set-user-pass"
                    type="password"
                    required
                    value={usernamePassword}
                    onChange={(e) => setUsernamePassword(e.target.value)}
                  />
                </div>
                <div className="flex justify-end pt-1">
                  <Button type="submit" variant="outline" loading={usernameMutation.isPending}>
                    Update Username
                  </Button>
                </div>
              </form>
            </CardContent>
          </Card>

          {/* Change Password */}
          <Card className="border-slate-200/90 shadow-soft dark:border-slate-800">
            <CardHeader>
              <div className="flex items-center gap-3">
                <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-violet-50 text-violet-600 dark:bg-violet-500/15 dark:text-violet-400">
                  <KeyRound className="h-5 w-5" />
                </div>
                <div>
                  <CardTitle>Change Password</CardTitle>
                  <CardDescription>
                    Hashed with Argon2id. Revokes all other active sessions.
                  </CardDescription>
                </div>
              </div>
            </CardHeader>
            <CardContent>
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  passwordMutation.mutate();
                }}
                className="space-y-4"
              >
                <div>
                  <Label htmlFor="cp-cur">Current Password</Label>
                  <Input
                    id="cp-cur"
                    type="password"
                    required
                    value={currentPassword}
                    onChange={(e) => setCurrentPassword(e.target.value)}
                  />
                </div>
                <div className="grid gap-4 sm:grid-cols-2">
                  <div>
                    <Label htmlFor="cp-new">New Password</Label>
                    <Input
                      id="cp-new"
                      type="password"
                      required
                      value={newPassword}
                      onChange={(e) => setNewPassword(e.target.value)}
                    />
                  </div>
                  <div>
                    <Label htmlFor="cp-confirm">Confirm New Password</Label>
                    <Input
                      id="cp-confirm"
                      type="password"
                      required
                      value={confirmNewPassword}
                      onChange={(e) => setConfirmNewPassword(e.target.value)}
                    />
                  </div>
                </div>
                <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                  <span className="flex items-center gap-1.5 text-xs text-slate-500 dark:text-slate-400">
                    <Shield className="h-3.5 w-3.5 text-emerald-500" />
                    No email or phone linked.
                  </span>
                  <Button type="submit" variant="primary" loading={passwordMutation.isPending}>
                    Update Password
                  </Button>
                </div>
              </form>
            </CardContent>
          </Card>
        </div>
      )}

      {/* Privacy & DPDP Rights */}
      {showPrivacy && <DpdpRightsCenter />}

      {/* Account Session / Logout */}
      <Card className="border-slate-200/90 shadow-soft dark:border-slate-800">
        <CardContent className="flex flex-col gap-4 py-5 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-red-50 text-red-600 dark:bg-red-500/15 dark:text-red-400">
              <LogOut className="h-5 w-5" />
            </div>
            <div>
              <h3 className="text-sm font-bold text-navy-900 dark:text-slate-100">
                Account Session
              </h3>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Sign out of your current session on this device.
              </p>
            </div>
          </div>
          <Button
            type="button"
            variant="outline"
            loading={loggingOut}
            onClick={handleLogout}
            className="border-red-200 text-red-600 hover:border-red-300 hover:bg-red-50 dark:border-red-500/30 dark:text-red-400 dark:hover:border-red-500/50 dark:hover:bg-red-500/10"
          >
            <LogOut className="h-4 w-4" />
            Log Out
          </Button>
        </CardContent>
      </Card>

      {/* Support & Issues */}
      <Card>
        <CardContent className="flex flex-wrap items-center justify-between gap-2 py-4 text-xs text-slate-600 dark:text-slate-300">
          <span>For any support or issues, reach out to our team:</span>
          <a
            href="mailto:roadcode.support@gmail.com"
            className="font-semibold text-blue-600 hover:underline dark:text-blue-400"
          >
            roadcode.support@gmail.com
          </a>
        </CardContent>
      </Card>
    </div>
  );
}
