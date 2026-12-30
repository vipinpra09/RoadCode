import { useMutation, useQuery } from '@tanstack/react-query';
import { PRIVACY_CONTACT, type AuthUser, type Difficulty } from '@roadcode/shared';
import {
  CheckCircle2,
  Clock,
  KeyRound,
  Link2Off,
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
import { ClerkPasswordCard } from '../components/settings/ClerkPasswordCard';
import { Button } from '../components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '../components/ui/card';
import { Input, Label, Select } from '../components/ui/input';
import { useAuth } from '../hooks/useAuth';
import { useClerkConfig } from '../hooks/useClerkConfig';
import { useTheme } from '../hooks/useTheme';
import { useToast } from '../hooks/useToast';
import { ApiError, apiRequest } from '../lib/api';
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
  const { user, setUser, logout, getClerkToken, runWithClerkReauth } = useAuth();
  const { enabled: clerkEnabled } = useClerkConfig();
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

  // Clerk unlink state
  const [unlinkPassword, setUnlinkPassword] = useState('');

  const unlinkPolicyQuery = useQuery({
    queryKey: ['auth', 'clerk-unlink-policy', user?.id],
    queryFn: () =>
      apiRequest<{ allowed: boolean; reason?: string; loginPath?: '/login' | '/admin' }>(
        '/auth/clerk/unlink-policy',
      ),
    enabled: Boolean(user?.clerkLinked && user?.hasPassword !== false),
    staleTime: 0,
  });
  const canUnlinkClerk = unlinkPolicyQuery.data?.allowed === true && !unlinkPolicyQuery.isError;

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
    mutationFn: async () => {
      const isOAuthOnly = user?.hasPassword === false;
      if (!isOAuthOnly) {
        return apiRequest<{ user: AuthUser }>('/users/username', {
          method: 'PUT',
          body: JSON.stringify({ username: newUsername, currentPassword: usernamePassword }),
        });
      }
      const performRequest = async (): Promise<{ user: AuthUser } | Record<string, unknown>> => {
        const token = await getClerkToken();
        if (!token) {
          throw new Error('Could not verify your sign-in session. Please sign out and sign back in.');
        }
        const challenge = await apiRequest<{ challengeToken: string }>('/auth/reauth/challenge', {
          method: 'POST',
          body: JSON.stringify({ action: 'UPDATE_USERNAME' }),
        });
        try {
          return await apiRequest<{ user: AuthUser }>('/users/username', {
            method: 'PUT',
            headers: { Authorization: `Bearer ${token}` },
            body: JSON.stringify({
              username: newUsername,
              reauthMethod: 'clerk',
              reauthChallenge: challenge.challengeToken,
            }),
          });
        } catch (err) {
          if (
            err instanceof ApiError &&
            err.status === 403 &&
            err.code === 'REVERIFICATION_REQUIRED' &&
            err.details &&
            typeof err.details === 'object' &&
            'clerk_error' in err.details
          ) {
            return err.details as Record<string, unknown>;
          }
          throw err;
        }
      };
      const result = runWithClerkReauth
        ? await runWithClerkReauth(performRequest)
        : await performRequest();
      if (!result || typeof result !== 'object' || !('user' in result)) {
        throw new Error('Recent verification is required to update your username. Please try again.');
      }
      return result as { user: AuthUser };
    },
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

  const unlinkClerkMutation = useMutation({
    mutationFn: () =>
      apiRequest<{ unlinked: boolean; loginPath: '/login' | '/admin' }>('/auth/clerk/unlink', {
        method: 'POST',
        body: JSON.stringify({ currentPassword: unlinkPassword }),
      }),
    onSuccess: async (res) => {
      setUnlinkPassword('');
      const logoutResult = await logout();
      toast({
        variant: logoutResult?.providerSignOutFailed ? 'warning' : 'success',
        title: 'Sign-in account unlinked',
        description: logoutResult?.providerSignOutFailed
          ? 'Use your RoadCode password to sign in again. Use the retry banner to finish ending your sign-in session.'
          : 'Use your RoadCode password to sign in again.',
      });
      navigate(res.loginPath === '/admin' ? '/admin' : '/login', { replace: true });
    },
    onError: (err) =>
      toast({
        variant: 'error',
        title: 'Could not unlink Clerk account',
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
    { id: 'privacy', label: 'Privacy', icon: ShieldCheck },
  ];

  return (
    <div className="mx-auto max-w-6xl space-y-6 pb-8">
      {/* Top Header & Profile Summary Banner */}
      <div className="relative overflow-hidden rounded-xl border border-[var(--rc-border)] bg-[var(--rc-surface)] p-6 shadow-[var(--rc-shadow)]">
        <div className="relative flex flex-col gap-5 lg:flex-row lg:items-center lg:justify-between">
          <div className="flex items-center gap-4">
            <div className="flex h-14 w-14 shrink-0 items-center justify-center rounded-xl bg-[var(--rc-button)] text-lg font-extrabold text-[var(--rc-button-text)]">
              {initials}
            </div>
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <h2 className="text-2xl font-bold tracking-tight text-[var(--rc-text)]">
                  Account &amp; Preferences
                </h2>
                <span className="inline-flex items-center gap-1 rounded-full border border-[var(--rc-success-border)] bg-[var(--rc-success-bg)] px-2.5 py-0.5 text-[11px] font-semibold text-[var(--rc-success-text)]">
                  <ShieldCheck className="h-3 w-3" />
                  {user?.clerkLinked
                    ? user?.hasPassword
                      ? 'Connected + Password'
                      : 'Connected Account'
                    : 'Standard Account'}
                </span>
              </div>
              <p className="mt-1 text-sm text-[var(--rc-text-secondary)]">
                Signed in as{' '}
                <span className="font-semibold text-[var(--rc-text)]">
                  {displayName}
                </span>
                {user?.username ? (
                  <span className="ml-1.5 text-[var(--rc-placeholder)]">
                    @{user.username}
                  </span>
                ) : null}
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            <div className="inline-flex items-center gap-1.5 rounded-lg border border-[var(--rc-border)] bg-[var(--rc-bg-secondary)] px-3 py-1.5 text-xs font-semibold text-[var(--rc-text)]">
              {theme === 'dark' ? (
                <Moon className="h-3.5 w-3.5 text-[var(--rc-primary)]" />
              ) : (
                <Sun className="h-3.5 w-3.5 text-[var(--rc-warning)]" />
              )}
              <span>{theme === 'dark' ? 'Night Mode' : 'Day Mode'}</span>
            </div>
            <div className="inline-flex items-center gap-1.5 rounded-lg border border-[var(--rc-border)] bg-[var(--rc-wash)] px-3 py-1.5 text-xs font-semibold text-[var(--rc-primary)]">
              <Clock className="h-3.5 w-3.5" />
              <span>Goal: {dailyGoalMinutes}m / day</span>
            </div>
            <div className="inline-flex items-center gap-1.5 rounded-lg border border-[var(--rc-border)] bg-[var(--rc-bg-secondary)] px-3 py-1.5 text-xs font-semibold text-[var(--rc-text)]">
              <Sparkles className="h-3.5 w-3.5 text-[var(--rc-primary)]" />
              <span className="capitalize">{preferredDifficulty.toLowerCase()}</span>
            </div>
          </div>
        </div>

        {/* Category Filter Tabs */}
        <div className="mt-5 flex flex-wrap gap-2 border-t border-[var(--rc-border)] pt-4">
          {tabs.map((tab) => {
            const Icon = tab.icon;
            const isActive = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => setActiveTab(tab.id)}
                className={`inline-flex items-center gap-2 rounded-lg px-3.5 py-2 text-xs font-semibold transition ${
                  isActive
                    ? 'bg-[var(--rc-button)] text-[var(--rc-button-text)]'
                    : 'border border-[var(--rc-border)] bg-[var(--rc-surface)] text-[var(--rc-text-secondary)] hover:border-[var(--rc-primary)] hover:bg-[var(--rc-wash)] hover:text-[var(--rc-text)]'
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
          <Card className="border-[var(--rc-border)] shadow-soft">
            <CardHeader>
              <div className="flex items-center gap-3">
                <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-[var(--rc-wash)] text-[var(--rc-primary)]">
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
                    <Label>RoadCode Handle</Label>
                    <Input value={user?.username ? `@${user.username}` : ''} disabled />
                  </div>
                </div>
                <div className="flex items-center justify-between pt-1">
                  <span className="text-xs text-[var(--rc-text-secondary)]">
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
          <Card className="border-[var(--rc-border)] shadow-soft">
            <CardHeader>
              <div className="flex items-center gap-3">
                <div
                  className={`flex h-10 w-10 items-center justify-center rounded-lg ${
                    theme === 'dark'
                      ? 'bg-[var(--rc-wash)] text-[var(--rc-primary)]'
                      : 'bg-[var(--rc-warning-bg)] text-[var(--rc-warning-text)]'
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
                    Switch between warm Day Mode and calm forest Night Mode.
                  </CardDescription>
                </div>
              </div>
            </CardHeader>
            <CardContent>
              <div className="grid gap-3 sm:grid-cols-2">
                <button
                  type="button"
                  onClick={() => setTheme('light')}
                  className={`group relative flex flex-col gap-3 rounded-xl border-2 p-4 text-left transition ${
                    theme === 'light'
                      ? 'border-[var(--rc-primary)] bg-[var(--rc-wash)] text-[var(--rc-text)]'
                      : 'border-[var(--rc-border)] text-[var(--rc-text)] hover:border-[var(--rc-primary)]'
                  }`}
                >
                  <div className="flex w-full items-center justify-between">
                    <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-[var(--rc-warning-bg)] text-[var(--rc-warning-text)]">
                      <Sun className="h-4.5 w-4.5" />
                    </div>
                    {theme === 'light' && (
                      <span className="inline-flex items-center gap-1 rounded-full bg-[var(--rc-button)] px-2 py-0.5 text-[10px] font-bold text-[var(--rc-button-text)]">
                        <CheckCircle2 className="h-3 w-3" />
                        Active
                      </span>
                    )}
                  </div>
                  {/* Mini UI preview bar */}
                  <div className="space-y-1.5 rounded-lg border border-[#d5dbcf] bg-[#fbf9f2] p-2">
                    <div className="flex items-center gap-1.5">
                      <span className="h-2 w-2 rounded-full bg-[#205a41]" />
                      <span className="h-1.5 w-14 rounded-full bg-[#d5dbcf]" />
                    </div>
                    <div className="h-1.5 w-full rounded-full bg-[#e1eddf]" />
                  </div>
                  <div>
                    <p className="text-sm font-bold">Day Mode</p>
                    <p className="text-xs text-[var(--rc-text-secondary)]">
                      Warm paper workspace
                    </p>
                  </div>
                </button>

                <button
                  type="button"
                  onClick={() => setTheme('dark')}
                  className={`group relative flex flex-col gap-3 rounded-xl border-2 p-4 text-left transition ${
                    theme === 'dark'
                      ? 'border-[var(--rc-primary)] bg-[var(--rc-wash)] text-[var(--rc-text)]'
                      : 'border-[var(--rc-border)] text-[var(--rc-text)] hover:border-[var(--rc-primary)]'
                  }`}
                >
                  <div className="flex w-full items-center justify-between">
                    <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-[var(--rc-forest)] text-[var(--rc-mint)]">
                      <Moon className="h-4.5 w-4.5" />
                    </div>
                    {theme === 'dark' && (
                      <span className="inline-flex items-center gap-1 rounded-full bg-[var(--rc-button)] px-2 py-0.5 text-[10px] font-bold text-[var(--rc-button-text)]">
                        <CheckCircle2 className="h-3 w-3" />
                        Active
                      </span>
                    )}
                  </div>
                  {/* Mini dark UI preview bar */}
                  <div className="space-y-1.5 rounded-lg border border-[#344339] bg-[#101613] p-2">
                    <div className="flex items-center gap-1.5">
                      <span className="h-2 w-2 rounded-full bg-[#a5d9b0]" />
                      <span className="h-1.5 w-14 rounded-full bg-[#344339]" />
                    </div>
                    <div className="h-1.5 w-full rounded-full bg-[#263d2f]" />
                  </div>
                  <div>
                    <p className="text-sm font-bold">Night Mode</p>
                    <p className="text-xs text-[var(--rc-text-secondary)]">
                      Calm forest dark theme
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
        <Card className="border-[var(--rc-border)] shadow-soft">
          <CardHeader>
            <div className="flex items-center gap-3">
              <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-[var(--rc-wash)] text-[var(--rc-primary)]">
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
                            ? 'bg-[var(--rc-button)] text-[var(--rc-button-text)] shadow-sm'
                            : 'border border-[var(--rc-border)] bg-[var(--rc-bg-secondary)] text-[var(--rc-text-secondary)] hover:border-[var(--rc-primary)] hover:text-[var(--rc-text)]'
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
                  <p className="pt-1 text-xs text-[var(--rc-text-secondary)]">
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
                          ? 'bg-[var(--rc-button)] text-[var(--rc-button-text)]'
                          : 'border border-[var(--rc-border)] bg-[var(--rc-bg-secondary)] text-[var(--rc-text-secondary)] hover:border-[var(--rc-primary)] hover:text-[var(--rc-text)]'
                      }`}
                    >
                      {preset}
                    </button>
                  ))}
                </div>
              </div>

              <div className="flex justify-end border-t border-[var(--rc-border)] pt-4">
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
          <Card className="border-[var(--rc-border)] shadow-soft">
            <CardHeader>
              <div className="flex items-center gap-3">
                <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-[var(--rc-wash)] text-[var(--rc-primary)]">
                  <User className="h-5 w-5" />
                </div>
                <div>
                  <CardTitle>Change Username</CardTitle>
                  <CardDescription>
                    3–20 characters (letters, numbers, underscores). Updates your RoadCode display handle only — it does not rename your sign-in email or username.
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
                {user?.hasPassword === false ? (
                  <p className="rounded-lg border border-[var(--rc-border)] bg-[var(--rc-bg-secondary)] px-3 py-2 text-xs text-[var(--rc-text-secondary)]">
                    Requires recent re-verification before updating your RoadCode handle.
                  </p>
                ) : (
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
                )}
                <div className="flex justify-end pt-1">
                  <Button type="submit" variant="outline" loading={usernameMutation.isPending}>
                    Update Username
                  </Button>
                </div>
              </form>
            </CardContent>
          </Card>

          {/* Change / Set Password */}
          {user?.hasPassword === false && clerkEnabled ? (
            <ClerkPasswordCard roadcodeUsername={user.username} />
          ) : (
            <Card className="border-[var(--rc-border)] shadow-soft">
              <CardHeader>
                <div className="flex items-center gap-3">
                  <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-[var(--rc-wash)] text-[var(--rc-primary)]">
                    <KeyRound className="h-5 w-5" />
                  </div>
                  <div>
                    <CardTitle>Change Password</CardTitle>
                    <CardDescription>
                      Signs you out on all other devices.
                    </CardDescription>
                  </div>
                </div>
              </CardHeader>
              <CardContent>
                {user?.hasPassword === false ? (
                  <div className="rounded-xl border border-[var(--rc-border)] bg-[var(--rc-bg-secondary)] p-4 text-sm text-[var(--rc-text-secondary)]">
                    This account signs in using{' '}
                    <strong className="text-[var(--rc-text)]">Email, Google, or GitHub</strong>{' '}
                    and does not have a separate RoadCode password. Manage your sign-in options directly in your connected account.
                  </div>
                ) : (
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
                    <span className="flex items-center gap-1.5 text-xs text-[var(--rc-text-secondary)]">
                      <Shield className="h-3.5 w-3.5 text-[var(--rc-success)]" />
                      {user?.clerkLinked ? 'Linked with Clerk OAuth.' : 'No email or phone linked.'}
                    </span>
                    <Button type="submit" variant="primary" loading={passwordMutation.isPending}>
                      Update Password
                    </Button>
                  </div>
                  </form>
                )}
              </CardContent>
            </Card>
          )}

          {/* Linked Sign-In Provider */}
          {user?.clerkLinked && user?.hasPassword !== false && (
            <Card className="border-[var(--rc-border)] shadow-soft lg:col-span-2">
              <CardHeader>
                <div className="flex items-center gap-3">
                  <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-[var(--rc-wash)] text-[var(--rc-primary)]">
                    <Link2Off className="h-5 w-5" />
                  </div>
                  <div>
                    <CardTitle>Connected Sign-In</CardTitle>
                    <CardDescription>
                      Your existing account is connected to an external sign-in. Unlinking signs out connected sessions and is only available if password sign-in is enabled for your account.
                    </CardDescription>
                  </div>
                </div>
              </CardHeader>
              <CardContent>
                {!canUnlinkClerk ? (
                  <p role="status" className="text-sm text-[var(--rc-text-secondary)]">
                    {unlinkPolicyQuery.isPending
                      ? 'Checking whether another sign-in method is available…'
                      : unlinkPolicyQuery.data?.reason ||
                        'Could not verify an alternative sign-in method. Keep your connected sign-in linked and try again later.'}
                  </p>
                ) : (
                  <form
                    onSubmit={(e) => {
                      e.preventDefault();
                      if (canUnlinkClerk) unlinkClerkMutation.mutate();
                    }}
                    className="flex flex-col gap-3 sm:flex-row sm:items-end"
                  >
                    <div className="flex-1">
                      <Label htmlFor="unlink-pass">Current RoadCode Password</Label>
                      <Input
                        id="unlink-pass"
                        type="password"
                        required
                        value={unlinkPassword}
                        onChange={(e) => setUnlinkPassword(e.target.value)}
                      />
                    </div>
                    <Button
                      type="submit"
                      variant="outline"
                      loading={unlinkClerkMutation.isPending}
                      disabled={!unlinkPassword}
                      className="border-[var(--rc-danger-border)] text-[var(--rc-danger-text)] hover:border-[var(--rc-error)] hover:bg-[var(--rc-danger-bg)]"
                    >
                      <Link2Off className="h-4 w-4" />
                      Unlink Clerk
                    </Button>
                  </form>
                )}
              </CardContent>
            </Card>
          )}
        </div>
      )}

      {/* Privacy & DPDP Rights */}
      {showPrivacy && <DpdpRightsCenter />}

      {/* Account Session / Logout */}
      <Card className="border-[var(--rc-border)] shadow-soft">
        <CardContent className="flex flex-col gap-4 py-5 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-[var(--rc-danger-bg)] text-[var(--rc-error)]">
              <LogOut className="h-5 w-5" />
            </div>
            <div>
              <h3 className="text-sm font-bold text-[var(--rc-text)]">
                Account Session
              </h3>
              <p className="text-xs text-[var(--rc-text-secondary)]">
                Sign out of your current session on this device.
              </p>
            </div>
          </div>
          <Button
            type="button"
            variant="outline"
            loading={loggingOut}
            onClick={handleLogout}
            className="border-[var(--rc-danger-border)] text-[var(--rc-danger-text)] hover:border-[var(--rc-error)] hover:bg-[var(--rc-danger-bg)]"
          >
            <LogOut className="h-4 w-4" />
            Log Out
          </Button>
        </CardContent>
      </Card>

      {/* Support & Issues */}
      <Card>
        <CardContent className="flex flex-wrap items-center justify-between gap-2 py-4 text-xs text-[var(--rc-text-secondary)]">
          <span>For any support or issues, reach out to our team:</span>
          <a
            href={`mailto:${PRIVACY_CONTACT.email}`}
            className="font-semibold text-[var(--rc-primary)] hover:text-[var(--rc-primary-hover)] hover:underline"
          >
            {PRIVACY_CONTACT.email}
          </a>
        </CardContent>
      </Card>
    </div>
  );
}
