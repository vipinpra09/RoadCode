import { useAuth as useClerkAuth, useClerk, useReverification, useUser } from '@clerk/react';
import { isReverificationCancelledError } from '@clerk/react/errors';
import { Check, KeyRound, Shield } from 'lucide-react';
import { useMemo, useState } from 'react';
import { useToast } from '../../hooks/useToast';
import {
  extractClerkErrorMessage,
  getPasswordChecks,
  readClerkPasswordPolicy,
} from '../auth/clerkAuthHelpers';
import { PasswordInput } from '../auth/PasswordInput';
import { useClerkAuthReady } from '../auth/useClerkAuthReady';
import { Button } from '../ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '../ui/card';
import { Label } from '../ui/input';

interface PasswordUpdateParams {
  newPassword: string;
  currentPassword?: string;
  signOutOfOtherSessions: boolean;
}

export interface ClerkPasswordCardProps {
  roadcodeUsername?: string;
}

export function ClerkPasswordCard({ roadcodeUsername }: ClerkPasswordCardProps = {}) {
  const clerk = useClerk();
  const { isLoaded, isSignedIn } = useClerkAuth();
  const { user: clerkUser } = useUser();
  const { clerkReady, clerkStatus } = useClerkAuthReady(clerk, isLoaded);
  const { toast } = useToast();

  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmNewPassword, setConfirmNewPassword] = useState('');
  const [showCurrent, setShowCurrent] = useState(false);
  const [showNew, setShowNew] = useState(false);
  const [showConfirm, setShowConfirm] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [syncingUsername, setSyncingUsername] = useState(false);

  const hasPassword = Boolean(clerkUser?.passwordEnabled);
  const clerkUsername = clerkUser?.username ?? null;
  const clerkEmail = clerkUser?.primaryEmailAddress?.emailAddress ?? null;
  const normalizedRoadcodeUsername = roadcodeUsername?.trim() || '';
  const usernameDiffers = Boolean(
    clerkUser &&
      normalizedRoadcodeUsername &&
      (!clerkUsername || clerkUsername.toLowerCase() !== normalizedRoadcodeUsername.toLowerCase()),
  );

  const passwordPolicy = useMemo(
    () => readClerkPasswordPolicy(clerkReady ? clerk : null),
    [clerk, clerkReady],
  );
  const passwordChecks = useMemo(
    () => getPasswordChecks(newPassword, passwordPolicy),
    [newPassword, passwordPolicy],
  );
  const firstUnmetCheck = passwordChecks.find((check) => !check.ok) ?? null;

  const updatePassword = useReverification(
    async (
      reverification,
      currentUser: NonNullable<typeof clerkUser>,
      params: PasswordUpdateParams,
    ) => (reverification?.passwordReset ? currentUser.reload() : currentUser.updatePassword(params)),
    {
      passReverificationResult: true,
      prefill: (_currentUser, params) => ({
        passwordReset: {
          newPassword: params.newPassword,
          signOutOfOtherSessions: params.signOutOfOtherSessions,
        },
      }),
    },
  );

  const updateSignInUsername = useReverification(
    async (currentUser: NonNullable<typeof clerkUser>, nextUsername: string) =>
      currentUser.update({ username: nextUsername }),
  );

  const handleSyncUsername = async () => {
    if (!clerkUser || !isSignedIn || !normalizedRoadcodeUsername) return;
    setError(null);
    setSyncingUsername(true);
    try {
      await updateSignInUsername(clerkUser, normalizedRoadcodeUsername);
      await clerkUser.reload();
      toast({
        variant: 'success',
        title: 'Sign-in username updated',
        description: `You can now sign in using ${normalizedRoadcodeUsername}.`,
      });
    } catch (err) {
      if (isReverificationCancelledError(err)) {
        setError('Verification was cancelled. Your sign-in username was not changed.');
      } else {
        setError(
          extractClerkErrorMessage(
            err,
            'Could not update your sign-in username. It may already be taken or invalid.',
          ),
        );
      }
    } finally {
      setSyncingUsername(false);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    if (!clerkUser || !isSignedIn) {
      setError('Your sign-in session is not active. Please sign out and sign in again.');
      return;
    }
    if (hasPassword && !currentPassword) {
      setError('Enter your current password.');
      return;
    }
    if (firstUnmetCheck) {
      setError(`Password requirement not met: ${firstUnmetCheck.label}.`);
      return;
    }
    if (newPassword !== confirmNewPassword) {
      setError('Passwords do not match.');
      return;
    }

    setSubmitting(true);
    try {
      const params: PasswordUpdateParams = {
        newPassword,
        signOutOfOtherSessions: true,
        ...(hasPassword ? { currentPassword } : {}),
      };
      const updated = await updatePassword(clerkUser, params);
      const refreshed =
        updated && typeof updated.passwordEnabled === 'boolean'
          ? updated
          : await clerkUser.reload();
      if (refreshed?.passwordEnabled === false) {
        setError(
          'Password sign-in was not enabled on this account. Please try again or use Forgot password? on the login page.',
        );
        return;
      }
      setCurrentPassword('');
      setNewPassword('');
      setConfirmNewPassword('');
      setShowCurrent(false);
      setShowNew(false);
      setShowConfirm(false);
      const loginHint = [clerkUsername, clerkEmail].filter(Boolean).join(' or ');
      toast({
        variant: 'success',
        title: hasPassword ? 'Password updated' : 'Password set',
        description: hasPassword
          ? 'Your sign-in password was updated and other devices were signed out.'
          : loginHint
            ? `Sign in using ${loginHint} with your new password.`
            : 'You can now sign in with your password or continue using Google or GitHub.',
      });
    } catch (err) {
      if (isReverificationCancelledError(err)) {
        setError('Verification was cancelled. Your password was not changed.');
      } else {
        setError(extractClerkErrorMessage(err, 'Could not update your password. Please try again.'));
      }
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <Card className="border-[var(--rc-border)] shadow-soft">
      <CardHeader>
        <div className="flex items-center gap-3">
          <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-[var(--rc-wash)] text-[var(--rc-primary)]">
            <KeyRound className="h-5 w-5" />
          </div>
          <div>
            <CardTitle>{hasPassword ? 'Change Password' : 'Set Password'}</CardTitle>
            <CardDescription>
              {hasPassword
                ? 'Update your sign-in password. Signs you out on all other devices.'
                : 'Add a Clerk password for your sign-in email or username, in addition to Google, GitHub, or an email code.'}
            </CardDescription>
          </div>
        </div>
      </CardHeader>
      <CardContent>
        {!clerkReady && clerkStatus === 'error' ? (
          <div
            role="alert"
            className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[var(--rc-danger-border)] bg-[var(--rc-danger-bg)] p-3.5 text-xs text-[var(--rc-danger-text)]"
          >
            <span>Could not load password settings. Please reload the page and try again.</span>
            <Button type="button" variant="outline" size="sm" onClick={() => window.location.reload()}>
              Reload page
            </Button>
          </div>
        ) : !clerkReady ? (
          <p role="status" className="text-sm text-[var(--rc-text-secondary)]">
            Loading password settings…
          </p>
        ) : !isSignedIn || !clerkUser ? (
          <div className="rounded-xl border border-[var(--rc-border)] bg-[var(--rc-bg-secondary)] p-4 text-sm text-[var(--rc-text-secondary)]">
            Your sign-in session isn&apos;t active in this tab. Sign out and sign back in to{' '}
            {hasPassword ? 'change' : 'set'} your password, or use{' '}
            <strong className="text-[var(--rc-text)]">Forgot password?</strong> on the login page.
          </div>
        ) : (
          <form onSubmit={handleSubmit} className="space-y-4" noValidate>
            <div className="space-y-1.5 rounded-xl border border-[var(--rc-border)] bg-[var(--rc-bg-secondary)] px-3.5 py-2.5 text-xs">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="text-[var(--rc-text-secondary)]">Password sign-in</span>
                <span
                  className={`font-semibold ${
                    hasPassword ? 'text-[var(--rc-success-text)]' : 'text-[var(--rc-text-secondary)]'
                  }`}
                >
                  {hasPassword ? 'Enabled' : 'Not set'}
                </span>
              </div>
              {clerkUsername && (
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="text-[var(--rc-text-secondary)]">Sign-in username</span>
                  <span className="font-mono font-semibold text-[var(--rc-text)]">{clerkUsername}</span>
                </div>
              )}
              {clerkEmail && (
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="text-[var(--rc-text-secondary)]">Sign-in email</span>
                  <span className="font-mono font-semibold text-[var(--rc-text)]">{clerkEmail}</span>
                </div>
              )}
            </div>

            {usernameDiffers && (
              <div className="space-y-2 rounded-xl border border-[var(--rc-warning-border)] bg-[var(--rc-warning-bg)] px-3.5 py-2.5 text-xs text-[var(--rc-warning-text)]">
                <p>
                  Your RoadCode handle (<strong>@{normalizedRoadcodeUsername}</strong>) is different
                  from your sign-in username (
                  <strong>{clerkUsername ? `@${clerkUsername}` : 'not set'}</strong>). Use your
                  sign-in username or email on the login page.
                </p>
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  loading={syncingUsername}
                  onClick={() => void handleSyncUsername()}
                >
                  {clerkUsername ? 'Update' : 'Set'} sign-in username to {normalizedRoadcodeUsername}
                </Button>
              </div>
            )}

            {error && (
              <div
                role="alert"
                className="rounded-xl border border-[var(--rc-danger-border)] bg-[var(--rc-danger-bg)] px-3.5 py-2.5 text-xs text-[var(--rc-danger-text)]"
              >
                {error}
              </div>
            )}

            {hasPassword && (
              <div>
                <Label htmlFor="clerk-cp-cur">Current Password</Label>
                <PasswordInput
                  id="clerk-cp-cur"
                  autoComplete="current-password"
                  visible={showCurrent}
                  onVisibilityChange={setShowCurrent}
                  value={currentPassword}
                  onChange={(e) => {
                    if (error) setError(null);
                    setCurrentPassword(e.target.value);
                  }}
                  required
                />
              </div>
            )}

            <div className="grid gap-4 sm:grid-cols-2">
              <div>
                <Label htmlFor="clerk-cp-new">New Password</Label>
                <PasswordInput
                  id="clerk-cp-new"
                  autoComplete="new-password"
                  visible={showNew}
                  onVisibilityChange={setShowNew}
                  value={newPassword}
                  onChange={(e) => {
                    if (error) setError(null);
                    setNewPassword(e.target.value);
                  }}
                  required
                />
              </div>
              <div>
                <Label htmlFor="clerk-cp-confirm">Confirm New Password</Label>
                <PasswordInput
                  id="clerk-cp-confirm"
                  autoComplete="new-password"
                  visible={showConfirm}
                  onVisibilityChange={setShowConfirm}
                  value={confirmNewPassword}
                  onChange={(e) => {
                    if (error) setError(null);
                    setConfirmNewPassword(e.target.value);
                  }}
                  required
                />
                {confirmNewPassword.length > 0 && (
                  <p
                    className={`mt-1 text-[11px] font-medium ${
                      newPassword === confirmNewPassword
                        ? 'text-[var(--rc-success-text)]'
                        : 'text-[var(--rc-danger-text)]'
                    }`}
                  >
                    {newPassword === confirmNewPassword ? 'Passwords match' : 'Passwords do not match'}
                  </p>
                )}
              </div>
            </div>

            <div className="grid grid-cols-2 gap-1.5">
              {passwordChecks.map((check) => (
                <div
                  key={check.label}
                  className={`flex items-center gap-1.5 text-[11px] ${
                    check.ok
                      ? 'font-medium text-[var(--rc-success-text)]'
                      : 'text-[var(--rc-text-secondary)]'
                  }`}
                >
                  <Check className="h-3 w-3 shrink-0" aria-hidden="true" />
                  <span>{check.label}</span>
                </div>
              ))}
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
              <span className="flex items-center gap-1.5 text-xs text-[var(--rc-text-secondary)]">
                <Shield className="h-3.5 w-3.5 text-[var(--rc-success)]" />
                May ask you to re-verify your identity.
              </span>
              <Button type="submit" variant="primary" loading={submitting}>
                {hasPassword ? 'Update Password' : 'Save Password'}
              </Button>
            </div>
          </form>
        )}
      </CardContent>
    </Card>
  );
}
