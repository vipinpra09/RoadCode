import { useAuth as useClerkAuth, useClerk, useReverification } from '@clerk/react';
import type { AuthUser } from '@roadcode/shared';
import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';
import { ApiError, apiRequest, setCsrfToken } from '../lib/api';
import { savePendingChallengeMeta } from '../lib/clerkConfig';
import { queryClient } from '../lib/queryClient';
import { useClerkConfig } from './useClerkConfig';

export interface LogoutResult {
  providerSignOutFailed: boolean;
}

type ReauthRunner = (fn: () => Promise<unknown>) => Promise<unknown>;

interface AuthContextValue {
  user: AuthUser | null;
  loading: boolean;
  authError: string | null;
  clerkSignOutFailed: boolean;
  refreshUser: () => Promise<void>;
  setUser: (user: AuthUser | null) => void;
  logout: () => Promise<LogoutResult>;
  getClerkToken: () => Promise<string | null>;
  clearClerkSession: () => Promise<void>;
  runWithClerkReauth?: <T>(fn: () => Promise<T>) => Promise<T>;
}

const AuthContext = createContext<AuthContextValue | null>(null);

function isUnauthenticatedError(err: unknown): boolean {
  return err instanceof ApiError && (err.status === 401 || err.status === 403);
}

function ClerkBridge({
  signOutRef,
  getTokenRef,
  reverifyRef,
}: {
  signOutRef: React.MutableRefObject<(() => Promise<void>) | null>;
  getTokenRef: React.MutableRefObject<(() => Promise<string | null>) | null>;
  reverifyRef: React.MutableRefObject<ReauthRunner | null>;
}) {
  const { signOut } = useClerk();
  const { getToken } = useClerkAuth();
  const runWithReverification = useReverification(async (fn: () => Promise<unknown>) => fn());

  useEffect(() => {
    signOutRef.current = async () => {
      // Pass a no-op callback so Clerk v6 skips its default full-page redirect
      // and re-emits the signed-out client state instead of leaving useAuth().isLoaded false.
      await signOut(() => undefined);
    };
    getTokenRef.current = async () => {
      return (await getToken().catch(() => null)) ?? null;
    };
    reverifyRef.current = (fn) => runWithReverification(fn);
    return () => {
      signOutRef.current = null;
      getTokenRef.current = null;
      reverifyRef.current = null;
    };
  }, [signOut, getToken, runWithReverification, signOutRef, getTokenRef, reverifyRef]);

  return null;
}

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const { enabled: clerkEnabled } = useClerkConfig();
  const [user, setUserState] = useState<AuthUser | null>(null);
  const [loading, setLoading] = useState(true);
  const [authError, setAuthError] = useState<string | null>(null);
  const [clerkSignOutFailed, setClerkSignOutFailed] = useState(false);
  const [retryingSignOut, setRetryingSignOut] = useState(false);
  const clerkSignOutRef = React.useRef<(() => Promise<void>) | null>(null);
  const clerkGetTokenRef = React.useRef<(() => Promise<string | null>) | null>(null);
  const clerkReverifyRef = React.useRef<ReauthRunner | null>(null);

  const setUser = useCallback((next: AuthUser | null) => {
    setUserState(next);
    if (next) setAuthError(null);
  }, []);

  const refreshUser = useCallback(async () => {
    setAuthError(null);
    const maxAttempts = 2;
    for (let attempt = 1; attempt <= maxAttempts; attempt++) {
      try {
        const data = await apiRequest<{ user: AuthUser; csrfToken?: string }>('/auth/me');
        setUserState(data.user);
        setAuthError(null);
        if (data.csrfToken) setCsrfToken(data.csrfToken);
        setLoading(false);
        return;
      } catch (err) {
        if (isUnauthenticatedError(err)) {
          setUserState(null);
          setCsrfToken(null);
          setAuthError(null);
          setLoading(false);
          return;
        }
        if (attempt < maxAttempts) {
          await new Promise((resolve) => setTimeout(resolve, 350));
          continue;
        }
        setAuthError(
          err instanceof Error && err.message
            ? err.message
            : 'Unable to reach RoadCode right now. Please try again.',
        );
        setLoading(false);
        return;
      }
    }
  }, []);

  useEffect(() => {
    void refreshUser();
  }, [refreshUser]);

  const getClerkToken = useCallback(async (): Promise<string | null> => {
    if (!clerkGetTokenRef.current) return null;
    return clerkGetTokenRef.current();
  }, []);

  const clearClerkSession = useCallback(async (): Promise<void> => {
    if (!clerkSignOutRef.current) {
      setClerkSignOutFailed(false);
      return;
    }
    try {
      await clerkSignOutRef.current();
      setClerkSignOutFailed(false);
    } catch (err) {
      setClerkSignOutFailed(true);
      throw err;
    }
  }, []);

  const runWithClerkReauth = useCallback(async <T,>(fn: () => Promise<T>): Promise<T> => {
    if (!clerkReverifyRef.current) return fn();
    return (await clerkReverifyRef.current(fn)) as T;
  }, []);

  const logout = useCallback(async (): Promise<LogoutResult> => {
    await apiRequest('/auth/logout', { method: 'POST' });
    savePendingChallengeMeta(null);
    setUserState(null);
    setAuthError(null);
    setCsrfToken(null);
    queryClient.clear();

    try {
      await clearClerkSession();
      return { providerSignOutFailed: false };
    } catch {
      return { providerSignOutFailed: true };
    }
  }, [clearClerkSession]);

  const handleRetryClerkSignOut = useCallback(async () => {
    setRetryingSignOut(true);
    try {
      await clearClerkSession();
    } catch {
      // Keep warning banner visible so the user can retry or close the browser.
    } finally {
      setRetryingSignOut(false);
    }
  }, [clearClerkSession]);

  return (
    <AuthContext.Provider
      value={{
        user,
        loading,
        authError,
        clerkSignOutFailed,
        refreshUser,
        setUser,
        logout,
        getClerkToken,
        clearClerkSession,
        runWithClerkReauth,
      }}
    >
      {clerkEnabled && (
        <ClerkBridge
          signOutRef={clerkSignOutRef}
          getTokenRef={clerkGetTokenRef}
          reverifyRef={clerkReverifyRef}
        />
      )}
      {clerkSignOutFailed && (
        <div
          role="alert"
          className="fixed inset-x-0 top-0 z-[60] flex flex-wrap items-center justify-center gap-3 border-b border-[var(--rc-warning-border)] bg-[var(--rc-warning-bg)] px-4 py-2.5 text-xs font-medium text-[var(--rc-warning-text)] shadow-sm"
        >
          <span>
            You are signed out of RoadCode, but your Clerk identity session could not be ended.
            If you are on a shared computer, retry sign-out or close your browser.
          </span>
          <div className="flex items-center gap-2">
            <button
              type="button"
              disabled={retryingSignOut}
              onClick={() => void handleRetryClerkSignOut()}
              className="rounded-md border border-[var(--rc-warning-border)] bg-[var(--rc-surface)] px-2.5 py-1 font-semibold text-[var(--rc-text)] hover:bg-[var(--rc-wash)] disabled:opacity-60"
            >
              {retryingSignOut ? 'Retrying…' : 'Retry sign-out'}
            </button>
            <button
              type="button"
              onClick={() => setClerkSignOutFailed(false)}
              className="rounded-md px-2 py-1 text-[var(--rc-warning-text)] underline hover:opacity-80"
            >
              Dismiss
            </button>
          </div>
        </div>
      )}
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used within AuthProvider');
  return ctx;
}
