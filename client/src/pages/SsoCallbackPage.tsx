import { HandleSSOCallback } from '@clerk/react';
import { useNavigate } from 'react-router-dom';
import { AuthLayout } from '../components/auth/AuthLayout';
import { SeoHead } from '../components/seo/SeoHead';
import { loadPendingChallengeMeta } from '../lib/clerkConfig';

export function SsoCallbackPage() {
  const navigate = useNavigate();

  const handleAfterAuth = () => {
    const pending = loadPendingChallengeMeta();
    if (pending) {
      navigate('/verify-clerk', { replace: true });
      return;
    }
    navigate('/onboarding', { replace: true });
  };

  return (
    <AuthLayout
      pandaState="idle"
      compactForm
      showcaseTitle="Completing verification…"
      showcaseSubtitle="Zuno is securely confirming your identity with RoadCode."
    >
      <SeoHead
        title="Verifying · RoadCode"
        description="Completing OAuth sign-in."
        canonicalPath="/sso-callback"
        robots="noindex, nofollow"
      />
      <div className="flex flex-col items-center justify-center space-y-4 py-8 text-center">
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
        <HandleSSOCallback
          navigateToApp={handleAfterAuth}
          navigateToSignIn={() => navigate('/login', { replace: true })}
          navigateToSignUp={() => navigate('/onboarding', { replace: true })}
        />
      </div>
    </AuthLayout>
  );
}
