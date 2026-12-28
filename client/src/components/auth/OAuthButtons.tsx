import { useSignIn } from '@clerk/react';
import { useCallback, useEffect, useRef, useState } from 'react';
import { Button } from '../ui/button';

type OAuthStrategy = 'oauth_google' | 'oauth_github';

function GoogleIcon() {
  return (
    <svg className="h-4 w-4 shrink-0" viewBox="0 0 24 24" aria-hidden="true">
      <path
        fill="#4285F4"
        d="M23.49 12.27c0-.79-.07-1.54-.19-2.27H12v4.51h6.47c-.29 1.48-1.14 2.73-2.4 3.58v3h3.86c2.26-2.09 3.56-5.17 3.56-8.82z"
      />
      <path
        fill="#34A853"
        d="M12 24c3.24 0 5.95-1.08 7.93-2.91l-3.86-3c-1.08.72-2.45 1.16-4.07 1.16-3.13 0-5.78-2.11-6.73-4.96H1.29v3.09C3.26 21.3 7.31 24 12 24z"
      />
      <path
        fill="#FBBC05"
        d="M5.27 14.29c-.25-.72-.38-1.49-.38-2.29s.14-1.57.38-2.29V6.62H1.29C.47 8.24 0 10.06 0 12s.47 3.76 1.29 5.38l3.98-3.09z"
      />
      <path
        fill="#EA4335"
        d="M12 4.75c1.77 0 3.35.61 4.6 1.8l3.42-3.42C17.95 1.19 15.24 0 12 0 7.31 0 3.26 2.7 1.29 6.62l3.98 3.09c.95-2.85 3.6-4.96 6.73-4.96z"
      />
    </svg>
  );
}

function GitHubIcon() {
  return (
    <svg className="h-4 w-4 shrink-0 fill-current" viewBox="0 0 24 24" aria-hidden="true">
      <path d="M12 .297c-6.63 0-12 5.373-12 12 0 5.303 3.438 9.8 8.205 11.385.6.113.82-.258.82-.577 0-.285-.01-1.04-.015-2.04-3.338.724-4.042-1.61-4.042-1.61C4.422 18.07 3.633 17.7 3.633 17.7c-1.087-.744.084-.729.084-.729 1.205.084 1.838 1.236 1.838 1.236 1.07 1.835 2.809 1.305 3.495.998.108-.776.417-1.305.76-1.605-2.665-.3-5.466-1.332-5.466-5.93 0-1.31.465-2.38 1.235-3.22-.135-.303-.54-1.523.105-3.176 0 0 1.005-.322 3.3 1.23.96-.267 1.98-.399 3-.405 1.02.006 2.04.138 3 .405 2.28-1.552 3.285-1.23 3.285-1.23.645 1.653.24 2.873.12 3.176.765.84 1.23 1.91 1.23 3.22 0 4.61-2.805 5.625-5.475 5.92.42.36.81 1.096.81 2.22 0 1.606-.015 2.896-.015 3.286 0 .315.21.69.825.57C20.565 22.092 24 17.592 24 12.297c0-6.627-5.373-12-12-12" />
    </svg>
  );
}

export interface OAuthButtonsProps {
  redirectUrl: string;
  disabled?: boolean;
  onError?: (message: string) => void;
  labelPrefix?: 'Continue' | 'Verify';
}

export function OAuthButtons({
  redirectUrl,
  disabled = false,
  onError,
  labelPrefix = 'Continue',
}: OAuthButtonsProps) {
  const { signIn } = useSignIn();
  const [loadingProvider, setLoadingProvider] = useState<OAuthStrategy | null>(null);
  const [pendingAfterReset, setPendingAfterReset] = useState<OAuthStrategy | null>(null);
  const resetSafetyRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const clearSafetyTimer = useCallback(() => {
    if (resetSafetyRef.current) {
      clearTimeout(resetSafetyRef.current);
      resetSafetyRef.current = null;
    }
  }, []);

  useEffect(() => {
    return () => clearSafetyTimer();
  }, [clearSafetyTimer]);

  const scheduleSafetyReset = useCallback(() => {
    clearSafetyTimer();
    resetSafetyRef.current = setTimeout(() => {
      setPendingAfterReset(null);
      setLoadingProvider(null);
      onError?.('Sign-in redirect did not start. Please try again.');
    }, 10_000);
  }, [clearSafetyTimer, onError]);

  const runSso = useCallback(
    async (strategy: OAuthStrategy) => {
      if (!signIn) {
        clearSafetyTimer();
        setLoadingProvider(null);
        onError?.('Authentication provider is still loading. Please try again.');
        return;
      }
      try {
        const origin = window.location.origin;
        const { error } = await signIn.sso({
          strategy,
          redirectCallbackUrl: new URL('/sso-callback', origin).toString(),
          redirectUrl: new URL(redirectUrl, origin).toString(),
        });
        if (error) {
          clearSafetyTimer();
          onError?.(error.message || 'Could not start OAuth sign-in. Please try again.');
          setLoadingProvider(null);
        }
      } catch (err) {
        clearSafetyTimer();
        onError?.(err instanceof Error ? err.message : 'OAuth sign-in failed.');
        setLoadingProvider(null);
      }
    },
    [clearSafetyTimer, onError, redirectUrl, signIn],
  );

  // After signIn.reset() replaces the expired/cancelled attempt with a fresh one, kick off SSO.
  useEffect(() => {
    if (!pendingAfterReset || !signIn) return;
    if (signIn.id) return;
    const strategy = pendingAfterReset;
    setPendingAfterReset(null);
    void runSso(strategy);
  }, [pendingAfterReset, runSso, signIn]);

  const startOAuth = async (strategy: OAuthStrategy) => {
    if (!signIn) {
      onError?.('Authentication provider is still loading. Please try again.');
      return;
    }
    setLoadingProvider(strategy);
    scheduleSafetyReset();

    // Work around @clerk/clerk-js leaving expired/cancelled OAuth attempts in `client.signIn`:
    // when `signIn.id` already exists with no redirect URL, `signIn.sso()` silently no-ops.
    if (signIn.id) {
      setPendingAfterReset(strategy);
      try {
        await signIn.reset();
      } catch {
        // If reset throws, clear pending state and fall back to running SSO directly
        setPendingAfterReset(null);
        await runSso(strategy);
      }
      return;
    }

    await runSso(strategy);
  };

  return (
    <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
      <Button
        type="button"
        variant="outline"
        disabled={disabled || loadingProvider !== null}
        loading={loadingProvider === 'oauth_google'}
        onClick={() => void startOAuth('oauth_google')}
        className="h-11 w-full font-medium"
      >
        <GoogleIcon />
        <span>{labelPrefix} with Google</span>
      </Button>
      <Button
        type="button"
        variant="outline"
        disabled={disabled || loadingProvider !== null}
        loading={loadingProvider === 'oauth_github'}
        onClick={() => void startOAuth('oauth_github')}
        className="h-11 w-full font-medium"
      >
        <GitHubIcon />
        <span>{labelPrefix} with GitHub</span>
      </Button>
    </div>
  );
}
