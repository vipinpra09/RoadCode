import { HandleSSOCallback } from '@clerk/react';
import { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { AuthLayout } from '../components/auth/AuthLayout';
import { SeoHead } from '../components/seo/SeoHead';
import { useClerkConfig } from '../hooks/useClerkConfig';
import { hasActivePendingChallenge } from '../lib/clerkConfig';

export function SsoCallbackPage() {
  const navigate = useNavigate();
  const { enabled: clerkEnabled, ready, restrictedPasswordLogin } = useClerkConfig();
  const [timedOut, setTimedOut] = useState(false);

  useEffect(() => {
    if (!ready || !clerkEnabled) return;
    const timer = setTimeout(() => setTimedOut(true), 12_000);
    return () => clearTimeout(timer);
  }, [ready, clerkEnabled]);

  const handleAfterAuth = () => {
    const pending = !restrictedPasswordLogin && hasActivePendingChallenge();
    if (pending) {
      navigate('/verify-clerk', { replace: true });
      return;
    }
    navigate('/onboarding', { replace: true });
  };

  return (
    <AuthLayout
      pandaState={timedOut ? 'error' : 'idle'}
      compactForm
      showcaseTitle={timedOut ? 'Verification took too long' : 'Completing verification…'}
      showcaseSubtitle="Zuno is securely confirming your identity with RoadCode."
    >
      <SeoHead
        title="Verifying · RoadCode"
        description="Completing OAuth sign-in."
        canonicalPath="/sso-callback"
        robots="noindex, nofollow"
      />
      {!ready ? (
        <div className="flex flex-col items-center justify-center space-y-4 py-8 text-center">
          <div className="h-9 w-9 animate-spin rounded-full border-2 border-[var(--rc-primary)] border-t-transparent" />
          <p className="text-sm text-[var(--rc-text-secondary)]">Loading verification…</p>
        </div>
      ) : !clerkEnabled ? (
        <div className="space-y-4 text-center">
          <h1 className="font-display text-xl font-bold text-[var(--rc-text)]">
            OAuth verification is unavailable
          </h1>
          <Link
            to="/login"
            className="inline-flex h-11 w-full items-center justify-center rounded-lg bg-[var(--rc-button)] px-4 text-sm font-semibold text-[var(--rc-button-text)] transition-colors hover:bg-[var(--rc-button-hover)]"
          >
            Return to Sign In
          </Link>
        </div>
      ) : (
        <div className="flex flex-col items-center justify-center space-y-4 py-8 text-center">
          {!timedOut ? (
            <>
              <div
                role="status"
                aria-label="Completing sign-in"
                className="h-9 w-9 animate-spin rounded-full border-2 border-[var(--rc-primary)] border-t-transparent"
              />
              <h1 className="font-display text-xl font-bold text-[var(--rc-text)]">
                Completing sign-in…
              </h1>
              <p className="max-w-xs text-sm text-[var(--rc-text-secondary)]">
                Please wait while we finish verifying your account.
              </p>
            </>
          ) : (
            <>
              <h1 className="font-display text-xl font-bold text-[var(--rc-text)]">
                Could not complete sign-in
              </h1>
              <p className="max-w-xs text-sm text-[var(--rc-text-secondary)]">
                The verification link may have expired or been cancelled. Please try signing in again.
              </p>
              <Link
                to="/login"
                className="inline-flex h-11 w-full items-center justify-center rounded-lg bg-[var(--rc-button)] px-4 text-sm font-semibold text-[var(--rc-button-text)] transition-colors hover:bg-[var(--rc-button-hover)]"
              >
                Return to Sign In
              </Link>
            </>
          )}
          {!timedOut && (
            <HandleSSOCallback
              navigateToApp={handleAfterAuth}
              navigateToSignIn={() => navigate('/login', { replace: true })}
              navigateToSignUp={() => navigate('/onboarding?clerkStep=complete', { replace: true })}
            />
          )}
        </div>
      )}
    </AuthLayout>
  );
}
