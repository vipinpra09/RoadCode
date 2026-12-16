import { useMutation, useQuery } from '@tanstack/react-query';
import type { AuthUser, Difficulty } from '@zuno/shared';
import { KeyRound, Moon, Save, Shield, Sliders, Sun, User } from 'lucide-react';
import { useEffect, useState } from 'react';
import { Button } from '../components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '../components/ui/card';
import { Input, Label, Select } from '../components/ui/input';
import { useAuth } from '../hooks/useAuth';
import { useTheme } from '../hooks/useTheme';
import { useToast } from '../hooks/useToast';
import { apiRequest } from '../lib/api';
import { queryClient } from '../lib/queryClient';
import { DpdpRightsCenter } from '../components/privacy/DpdpRightsCenter';

export function SettingsPage() {
  const { user, setUser } = useAuth();
  const { theme, setTheme } = useTheme();
  const { toast } = useToast();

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

  return (
    <div className="mx-auto max-w-4xl space-y-6">
      <div>
        <h2 className="text-2xl font-bold text-navy-900 dark:text-slate-100">
          Account &amp; Preferences
        </h2>
        <p className="text-sm text-slate-500 dark:text-slate-400">
          Manage your appearance, username, password, and personalized learning targets.
        </p>
      </div>

      {/* Appearance (Day & Night Mode) */}
      <Card>
        <CardHeader>
          <div className="flex items-center gap-2">
            {theme === 'dark' ? (
              <Moon className="h-5 w-5 text-violet-400" />
            ) : (
              <Sun className="h-5 w-5 text-amber-500" />
            )}
            <CardTitle>Appearance Theme</CardTitle>
          </div>
          <CardDescription>
            Switch between crisp Day Mode and the dark Your True Study Companion Night Mode.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <div className="grid gap-3 sm:grid-cols-2">
            <button
              type="button"
              onClick={() => setTheme('light')}
              className={`flex items-center gap-3 rounded-xl border-2 p-3.5 text-left transition ${
                theme === 'light'
                  ? 'border-blue-600 bg-blue-50/70 text-navy-900 dark:bg-blue-500/15 dark:text-white'
                  : 'border-slate-200 hover:border-slate-300 dark:border-slate-700/80 dark:hover:border-slate-600'
              }`}
            >
              <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-amber-100 text-amber-600">
                <Sun className="h-5 w-5" />
              </div>
              <div>
                <p className="text-sm font-bold">Day Mode</p>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  White-first high-contrast workspace
                </p>
              </div>
            </button>

            <button
              type="button"
              onClick={() => setTheme('dark')}
              className={`flex items-center gap-3 rounded-xl border-2 p-3.5 text-left transition ${
                theme === 'dark'
                  ? 'border-violet-500 bg-violet-50/70 text-navy-900 dark:bg-violet-500/15 dark:text-white'
                  : 'border-slate-200 hover:border-slate-300 dark:border-slate-700/80 dark:hover:border-slate-600'
              }`}
            >
              <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-slate-800 text-violet-300">
                <Moon className="h-5 w-5" />
              </div>
              <div>
                <p className="text-sm font-bold">Night Mode</p>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  Deep slate Your True Study Companion dark theme
                </p>
              </div>
            </button>
          </div>
        </CardContent>
      </Card>

      {/* Learning Preferences */}
      <Card>
        <CardHeader>
          <div className="flex items-center gap-2">
            <Sliders className="h-5 w-5 text-blue-600" />
            <CardTitle>Learning Preferences</CardTitle>
          </div>
          <CardDescription>
            Zuno AI uses these defaults when generating study plans and roadmaps.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <form
            onSubmit={(e) => {
              e.preventDefault();
              prefsMutation.mutate();
            }}
            className="space-y-4"
          >
            <div className="grid gap-4 sm:grid-cols-2">
              <div>
                <Label htmlFor="set-goal">Daily Study Goal (minutes)</Label>
                <Input
                  id="set-goal"
                  type="number"
                  min={10}
                  max={720}
                  value={dailyGoalMinutes}
                  onChange={(e) => setDailyGoalMinutes(Number(e.target.value) || 60)}
                />
              </div>
              <div>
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
              </div>
            </div>
            <div>
              <Label htmlFor="set-style">Learning Style</Label>
              <Input
                id="set-style"
                value={learningStyle}
                onChange={(e) => setLearningStyle(e.target.value)}
                placeholder="e.g. Project-first with concise theory"
              />
            </div>
            <div className="flex justify-end">
              <Button type="submit" variant="gradient" loading={prefsMutation.isPending}>
                <Save className="h-4 w-4" />
                Save Preferences
              </Button>
            </div>
          </form>
        </CardContent>
      </Card>

      {/* Profile Name */}
      <Card>
        <CardHeader>
          <div className="flex items-center gap-2">
            <User className="h-5 w-5 text-blue-600" />
            <CardTitle>Profile</CardTitle>
          </div>
          <CardDescription>
            Your display name shown in your profile and personalized dashboard greetings.
          </CardDescription>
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
            <div className="flex justify-end">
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

      {/* Change Username */}
      <Card>
        <CardHeader>
          <div className="flex items-center gap-2">
            <User className="h-5 w-5 text-blue-600" />
            <CardTitle>Change Username</CardTitle>
          </div>
          <CardDescription>
            Usernames are 3–20 characters (letters, numbers, underscores) and uniquely
            checked case-insensitively.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <form
            onSubmit={(e) => {
              e.preventDefault();
              usernameMutation.mutate();
            }}
            className="grid gap-4 sm:grid-cols-2"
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
            <div className="sm:col-span-2 flex justify-end">
              <Button type="submit" variant="outline" loading={usernameMutation.isPending}>
                Update Username
              </Button>
            </div>
          </form>
        </CardContent>
      </Card>

      {/* Change Password */}
      <Card>
        <CardHeader>
          <div className="flex items-center gap-2">
            <KeyRound className="h-5 w-5 text-violet-600" />
            <CardTitle>Change Password</CardTitle>
          </div>
          <CardDescription>
            Passwords are hashed using Argon2id. Changing your password revokes all
            other active sessions.
          </CardDescription>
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
            <div className="flex items-center justify-between pt-2">
              <span className="flex items-center gap-1.5 text-xs text-slate-500">
                <Shield className="h-3.5 w-3.5" />
                No email or phone number is linked to your account.
              </span>
              <Button type="submit" variant="primary" loading={passwordMutation.isPending}>
                Update Password
              </Button>
            </div>
          </form>
        </CardContent>
      </Card>

      <DpdpRightsCenter />
    </div>
  );
}
