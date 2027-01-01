import { useCallback, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useClerkConfig } from '../../hooks/useClerkConfig';
import { SeoHead } from '../seo/SeoHead';
import { AuthLayout } from './AuthLayout';
import { ClerkEmailAuthForm, type ClerkEmailAuthMode } from './ClerkEmailAuthForm';
import { OAuthButtons } from './OAuthButtons';
import type { PandaState } from './PandaMascot';

export function ClerkEntryPage({ signup = false }: { signup?: boolean }) {
  const { enabled, ready } = useClerkConfig();
  const navigate = useNavigate();
  const [oauthError, setOauthError] = useState<string | null>(null);
  const [sessionBlocked, setSessionBlocked] = useState(false);
  const [pandaState, setPandaState] = useState<PandaState>('idle');
  const [lookProgress, setLookProgress] = useState(0.5);
  const [lookY, setLookY] = useState(0);

  const title = signup ? 'Create your RoadCode account' : 'Sign in to RoadCode';

  const handleModeChange = useCallback(
    (nextMode: ClerkEmailAuthMode, email?: string) => {
      setOauthError(null);
      navigate(nextMode === 'signup' ? '/register' : '/login', {
        state: email ? { email } : undefined,
      });
    },
    [navigate],
  );

  const handleLookChange = useCallback((progress: number, y: number) => {
    setLookProgress(progress);
    setLookY(y);
  }, []);

  const handleSessionBlockedChange = useCallback((blocked: boolean) => {
    setSessionBlocked(blocked);
    if (blocked) setOauthError(null);
  }, []);

  const effectivePandaState: PandaState = oauthError ? 'error' : pandaState;

  return (
    <AuthLayout
      pandaState={effectivePandaState}
      lookProgress={lookProgress}
      lookY={lookY}
      compactForm
      showcaseTitle={signup ? 'Verify once, learn steadily.' : 'Welcome back, learner.'}
      showcaseSubtitle={
        signup
          ? 'Verify your email with a one-time code, set your password, or continue with Google or GitHub.'
          : 'Sign in with your password, a one-time email code, Google, or GitHub.'
      }
    >
      <SeoHead
        title={`${title} · RoadCode`}
        description="Sign in or create your RoadCode account with email verification and password, Google, or GitHub."
        canonicalPath={signup ? '/register' : '/login'}
        robots="noindex, follow"
      />
      <h1 className="font-display text-2xl font-bold text-[var(--rc-text)]">{title}</h1>
      <p className="mb-5 mt-2 text-sm text-[var(--rc-text-secondary)]">
        {signup
          ? 'Verify your email with an OTP code, then set your password — or continue with Google or GitHub.'
          : 'Use your sign-in email or Clerk username and password, an email OTP code, Google, or GitHub.'}
      </p>
      {oauthError && !sessionBlocked && (
        <div
          role="alert"
          className="mb-4 rounded-xl border border-[var(--rc-danger-border)] bg-[var(--rc-danger-bg)] px-3.5 py-2.5 text-sm text-[var(--rc-danger-text)]"
        >
          {oauthError}
        </div>
      )}
      {!ready && (
        <p role="status" className="py-4 text-sm text-[var(--rc-text-secondary)]">
          Loading sign-in…
        </p>
      )}
      {ready && enabled && (
        <div className="space-y-4">
          <ClerkEmailAuthForm
            key={signup ? 'signup' : 'signin'}
            mode={signup ? 'signup' : 'signin'}
            onModeChange={handleModeChange}
            onPandaStateChange={setPandaState}
            onLookChange={handleLookChange}
            onSessionBlockedChange={handleSessionBlockedChange}
          />
          {!sessionBlocked && (
            <>
              <div className="relative flex items-center py-1">
                <div className="w-full border-t border-[var(--rc-border)]" />
                <span className="shrink-0 bg-[var(--rc-surface)] px-3 text-[11px] font-medium uppercase tracking-wider text-[var(--rc-text-secondary)]">
                  Or continue with
                </span>
                <div className="w-full border-t border-[var(--rc-border)]" />
              </div>
              <OAuthButtons
                redirectUrl="/onboarding"
                onError={(message) => setOauthError(message)}
              />
            </>
          )}
        </div>
      )}
      {ready && !enabled && (
        <p role="alert" className="text-sm text-[var(--rc-danger-text)]">
          Sign-in is temporarily unavailable. Please reload and try again.
        </p>
      )}
      <p className="mt-6 text-center text-sm text-[var(--rc-text-secondary)]">
        {signup ? 'Already have an account? ' : 'New to RoadCode? '}
        <Link className="font-semibold text-[var(--rc-primary)] underline" to={signup ? '/login' : '/register'}>
          {signup ? 'Sign in' : 'Create an account'}
        </Link>
        {' · '}
        <Link className="underline hover:text-[var(--rc-text)]" to="/privacy">
          Privacy notice
        </Link>
      </p>
    </AuthLayout>
  );
}
