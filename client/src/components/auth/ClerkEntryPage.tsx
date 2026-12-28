import { useState } from 'react';
import { Link } from 'react-router-dom';
import { useClerkConfig } from '../../hooks/useClerkConfig';
import { SeoHead } from '../seo/SeoHead';
import { AuthLayout } from './AuthLayout';
import { OAuthButtons } from './OAuthButtons';

export function ClerkEntryPage({ signup = false }: { signup?: boolean }) {
  const { enabled, ready } = useClerkConfig();
  const [error, setError] = useState<string | null>(null);
  const title = signup ? 'Create your RoadCode account' : 'Sign in to RoadCode';

  return (
    <AuthLayout pandaState={error ? 'error' : 'idle'} compactForm>
      <SeoHead
        title={`${title} · RoadCode`}
        description="Use Google or GitHub to access your RoadCode workspace."
        canonicalPath={signup ? '/register' : '/login'}
        robots="noindex, follow"
      />
      <h1 className="font-display text-2xl font-bold text-[var(--rc-text)]">{title}</h1>
      <p className="mb-5 mt-2 text-sm text-[var(--rc-text-secondary)]">
        {signup ? 'Continue with Google or GitHub, then choose your RoadCode username.' : 'Continue with Google or GitHub.'}
      </p>
      {error && <p role="alert" className="mb-3 text-sm text-[var(--rc-danger-text)]">{error}</p>}
      {!ready && <p role="status" className="text-sm">Loading sign-in…</p>}
      {ready && enabled && <OAuthButtons redirectUrl="/onboarding" onError={setError} />}
      {ready && !enabled && <p role="alert" className="text-sm">Sign-in is temporarily unavailable. Please reload and try again.</p>}
      <p className="mt-6 text-center text-sm text-[var(--rc-text-secondary)]">
        <Link className="font-semibold underline" to={signup ? '/login' : '/register'}>
          {signup ? 'Back to sign in' : 'Create an account'}
        </Link>
        {' · '}
        <Link className="underline" to="/privacy">Privacy notice</Link>
      </p>
    </AuthLayout>
  );
}
