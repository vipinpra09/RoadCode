import { useAuth as useClerkAuth, useClerk } from '@clerk/react';
import type { AuthUser } from '@roadcode/shared';
import { AlertTriangle, Clock, ShieldCheck, X } from 'lucide-react';
import { useCallback, useEffect, useRef, useState } from 'react';
import { Link, Navigate, useNavigate } from 'react-router-dom';
import { AuthLayout } from '../components/auth/AuthLayout';
import { OAuthButtons } from '../components/auth/OAuthButtons';
import { useClerkAuthReady } from '../components/auth/useClerkAuthReady';
import { SeoHead } from '../components/seo/SeoHead';
import { Button } from '../components/ui/button';
import { useAuth } from '../hooks/useAuth';
import { useClerkConfig } from '../hooks/useClerkConfig';
import { useToast } from '../hooks/useToast';
import { apiRequest, setCsrfToken } from '../lib/api';
import {
  loadPendingChallengeMeta,
  savePendingChallengeMeta,
  type PendingChallengeMeta,
} from '../lib/clerkConfig';

function VerifyClerkInner() {
  const { isLoaded, isSignedIn, getToken } = useClerkAuth();
  const clerk = useClerk();
  const { clerkReady, clerkStatus } = useClerkAuthReady(clerk, isLoaded);
  const { setUser, clearClerkSession } = useAuth();
  const { toast } = useToast();
  const navigate = useNavigate();

  const [meta, setMeta] = useState<PendingChallengeMeta | null>(() => loadPendingChallengeMeta());
  const [error, setError] = useState<string | null>(null);
  const [verifying, setVerifying] = useState(false);
  const [secondsLeft, setSecondsLeft] = useState<number>(600);
  const attemptedAutoRef = useRef(false);

  useEffect(() => {
    if (!meta?.challengeExpiresAt) return;
    const update = () => {
      const diff = Math.max(
        0,
        Math.floor((new Date(meta.challengeExpiresAt).getTime() - Date.now()) / 1000),
      );
      setSecondsLeft(diff);
    };
    update();
    const timer = setInterval(update, 1000);
    return () => clearInterval(timer);
  }, [meta?.challengeExpiresAt]);

  const completeVerification = useCallback(async () => {
    setVerifying(true);
    setError(null);
    try {
      const token = await getToken();
      if (!token) {
        setError('Could not retrieve your verification session. Please try again.');
        setVerifying(false);
        return;
      }
      const data = await apiRequest<{
        user: AuthUser;
        linkedNow: boolean;
        csrfToken: string;
      }>('/auth/clerk/verify-challenge', {
        method: 'POST',
        headers: { Authorization: `Bearer ${token}` },
      });

      savePendingChallengeMeta(null);
      setCsrfToken(data.csrfToken);
      setUser(data.user);
      toast({
        variant: 'success',
        title: data.linkedNow ? 'Account linked & verified!' : `Welcome back, ${data.user.name || data.user.username}!`,
        description: data.linkedNow
          ? 'Your RoadCode account is now linked for faster future sign-ins.'
          : undefined,
      });
      navigate('/dashboard', { replace: true });
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : 'Verification failed. Please retry or cancel and sign in again.',
      );
      setVerifying(false);
    }
  }, [getToken, navigate, setUser, toast]);

  useEffect(() => {
    if (!clerkReady || !isSignedIn || !meta || Date.parse(meta.challengeExpiresAt) <= Date.now() || attemptedAutoRef.current) return;
    attemptedAutoRef.current = true;
    void completeVerification();
  }, [clerkReady, isSignedIn, meta, completeVerification]);

  const handleCancel = async () => {
    try {
      await apiRequest('/auth/clerk/cancel-challenge', { method: 'POST' });
    } catch {
      // Clear local state regardless
    }
    savePendingChallengeMeta(null);
    setMeta(null);
    if (isSignedIn) {
      try {
        await clearClerkSession();
      } catch {
        // AuthProvider displays the persistent retry banner when Clerk sign-out fails.
      }
    }
    navigate('/login', { replace: true });
  };

  const handleSwitchAccount = async () => {
    setError(null);
    attemptedAutoRef.current = false;
    try {
      await clearClerkSession();
    } catch {
      setError('Could not end the current sign-in session. Use the retry banner above or reload.');
    }
  };

  const expired = meta !== null && secondsLeft === 0;
  const mins = Math.floor(secondsLeft / 60);
  const secs = String(secondsLeft % 60).padStart(2, '0');

  return (
    <AuthLayout
      pandaState={error || expired ? 'error' : verifying ? 'success' : 'idle'}
      compactForm
      showcaseTitle="One more verification step."
      showcaseSubtitle="Confirm your identity with Google or GitHub to protect your existing RoadCode account."
    >
      <SeoHead
        title="Verify Identity · RoadCode"
        description="Complete verification to sign in to your existing RoadCode account."
        canonicalPath="/verify-clerk"
        robots="noindex, nofollow"
      />

      {!meta ? (
        <div className="space-y-4 text-center">
          <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-xl bg-[var(--rc-warning-bg)] text-[var(--rc-warning-text)]">
            <AlertTriangle className="h-6 w-6" aria-hidden="true" />
          </div>
          <h1 className="font-display text-xl font-bold text-[var(--rc-text)]">
            No pending verification
          </h1>
          <p className="text-sm text-[var(--rc-text-secondary)]">
            Please start by entering your RoadCode username and password or signing in with Google or GitHub.
          </p>
          <Link
            to="/login"
            className="inline-flex h-11 w-full items-center justify-center rounded-lg bg-[var(--rc-button)] px-4 text-sm font-semibold text-[var(--rc-button-text)] transition-colors hover:bg-[var(--rc-button-hover)]"
          >
            Return to Sign In
          </Link>
        </div>
      ) : (
        <div className="space-y-5">
          <div>
            <div className="mb-3 inline-flex items-center gap-1.5 rounded-full border border-[var(--rc-success-border)] bg-[var(--rc-success-bg)] px-3 py-1 text-xs font-medium text-[var(--rc-success-text)]">
              <ShieldCheck className="size-3.5" aria-hidden="true" />
              Password verified for {meta.maskedUsername}
            </div>
            <h1 className="font-display text-2xl font-bold leading-tight tracking-tight text-[var(--rc-text)]">
              {meta.alreadyLinked ? 'Confirm your linked identity' : 'Link your sign-in account'}
            </h1>
            <p className="mt-1.5 text-sm leading-relaxed text-[var(--rc-text-secondary)]">
              {meta.alreadyLinked
                ? 'Your RoadCode account is linked to a verified provider. Complete verification with the same Google or GitHub account.'
                : 'Complete one-time verification with Google or GitHub to link your existing RoadCode account. All your roadmaps, notes, and progress stay intact.'}
            </p>
          </div>

          <div
            className={`flex items-center gap-2 rounded-xl border px-3.5 py-2.5 text-xs font-medium ${
              expired
                ? 'border-[var(--rc-danger-border)] bg-[var(--rc-danger-bg)] text-[var(--rc-danger-text)]'
                : 'border-[var(--rc-border)] bg-[var(--rc-bg-secondary)] text-[var(--rc-text-secondary)]'
            }`}
          >
            <Clock className="h-4 w-4 shrink-0" aria-hidden="true" />
            {expired
              ? 'This verification challenge has expired. Please cancel and sign in again.'
              : `Verification challenge expires in ${mins}:${secs}`}
          </div>

          {error && (
            <div
              role="alert"
              className="rounded-xl border border-[var(--rc-danger-border)] bg-[var(--rc-danger-bg)] px-3.5 py-2.5 text-sm text-[var(--rc-danger-text)]"
            >
              {error}
            </div>
          )}

          {!clerkReady && clerkStatus === 'error' ? (
            <div role="alert" className="space-y-3 rounded-xl border border-[var(--rc-danger-border)] bg-[var(--rc-danger-bg)] p-4 text-sm text-[var(--rc-danger-text)]">
              <p>Verification couldn&apos;t load. Please reload the page and try again.</p>
              <Button type="button" variant="outline" size="sm" onClick={() => window.location.reload()}>
                Reload page
              </Button>
            </div>
          ) : !clerkReady ? (
            <div className="flex items-center justify-center gap-3 rounded-xl border border-[var(--rc-border)] bg-[var(--rc-wash)] py-6 text-sm font-medium text-[var(--rc-text)]">
              <div className="h-5 w-5 animate-spin rounded-full border-2 border-[var(--rc-primary)] border-t-transparent" />
              Loading verification…
            </div>
          ) : verifying ? (
            <div className="flex items-center justify-center gap-3 rounded-xl border border-[var(--rc-border)] bg-[var(--rc-wash)] py-6 text-sm font-medium text-[var(--rc-text)]">
              <div className="h-5 w-5 animate-spin rounded-full border-2 border-[var(--rc-primary)] border-t-transparent" />
              Verifying with RoadCode…
            </div>
          ) : isSignedIn && !expired ? (
            <div className="space-y-2.5">
              <Button
                type="button"
                className="h-11 w-full font-semibold"
                onClick={() => void completeVerification()}
              >
                <ShieldCheck className="h-4 w-4" aria-hidden="true" />
                Complete Verification
              </Button>
              <Button
                type="button"
                variant="outline"
                className="h-10 w-full text-xs"
                onClick={() => void handleSwitchAccount()}
              >
                Use a different Google or GitHub account
              </Button>
            </div>
          ) : (
            <OAuthButtons
              redirectUrl="/verify-clerk"
              labelPrefix="Verify"
              disabled={expired}
              onError={setError}
            />
          )}

          <div className="flex items-center justify-between border-t border-[var(--rc-border)] pt-4">
            <Button
              type="button"
              variant="ghost"
              size="sm"
              onClick={() => void handleCancel()}
              className="text-[var(--rc-text-secondary)]"
            >
              <X className="h-4 w-4" aria-hidden="true" />
              Cancel &amp; return to login
            </Button>
          </div>
        </div>
      )}
    </AuthLayout>
  );
}

export function VerifyClerkPage() {
  const { enabled: clerkEnabled, ready, restrictedPasswordLogin } = useClerkConfig();
  if (!ready) {
    return (
      <AuthLayout pandaState="idle" compactForm>
        <div className="flex flex-col items-center justify-center gap-3 py-8 text-center">
          <div className="h-8 w-8 animate-spin rounded-full border-2 border-[var(--rc-primary)] border-t-transparent" />
          <p className="text-sm text-[var(--rc-text-secondary)]">Loading verification…</p>
        </div>
      </AuthLayout>
    );
  }
  if (restrictedPasswordLogin) return <Navigate to="/login" replace />;
  if (!clerkEnabled) {
    return (
      <AuthLayout pandaState="idle" compactForm>
        <div className="space-y-4 text-center">
          <h1 className="font-display text-xl font-bold text-[var(--rc-text)]">
            Verification is not enabled
          </h1>
          <Link
            to="/login"
            className="inline-flex h-11 w-full items-center justify-center rounded-lg bg-[var(--rc-button)] px-4 text-sm font-semibold text-[var(--rc-button-text)] transition-colors hover:bg-[var(--rc-button-hover)]"
          >
            Return to Sign In
          </Link>
        </div>
      </AuthLayout>
    );
  }
  return <VerifyClerkInner />;
}
