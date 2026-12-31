import { useAuth as useClerkAuth, useClerk, useReverification } from '@clerk/react';
import type { AuthUser } from '@roadcode/shared';
import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';
import { ApiError, apiRequest, setCsrfToken } from '../lib/api';
import { savePendingChallengeMeta } from '../lib/clerkConfig';
import { queryClient } from '../lib/queryClient';
import { startTrackingQueue } from '../components/roadmaps/youtube/studyTrackingQueue';
import { useClerkConfig } from './useClerkConfig';

export interface LogoutResult {
  providerSignOutFailed: boolean;
}

const CLERK_SIGNOUT_TIMEOUT_MS = 5_000;
const CLERK_LOAD_WAIT_MS = 3_000;

interface ClearClerkSessionOptions {
  requireClerkLoaded?: boolean;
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
  clearClerkSession: (options?: ClearClerkSessionOptions) => Promise<void>;
  runWithClerkReauth?: <T>(fn: () => Promise<T>) => Promise<T>;
}

const AuthContext = createContext<AuthContextValue | null>(null);

function isUnauthenticatedError(err: unknown): boolean {
  return err instanceof ApiError && (err.status === 401 || err.status === 403);
}

async function withTimeout<T>(promise: Promise<T>, ms: number, message: string): Promise<T> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  try {
    return await Promise.race([
      promise,
      new Promise<never>((_, reject) => {
        timer = setTimeout(() => reject(new Error(message)), ms);
      }),
    ]);
  } finally {
    if (timer !== undefined) clearTimeout(timer);
  }
}

interface ClerkSignOutTarget {
  loaded?: boolean;
  status?: string;
  on?: (event: 'status', listener: (status: string) => void) => void;
  off?: (event: 'status', listener: (status: string) => void) => void;
}

function waitForClerkLoaded(clerk: ClerkSignOutTarget, timeoutMs: number): Promise<boolean> {
  if (clerk.loaded) return Promise.resolve(true);
  if (clerk.status === 'error' || typeof clerk.on !== 'function' || typeof clerk.off !== 'function') {
    return Promise.resolve(false);
  }
  return new Promise((resolve) => {
    let settled = false;
    const finish = (ready: boolean) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      clerk.off?.('status', onStatus);
      resolve(ready);
    };
    const onStatus = (status: string) => {
      if (status === 'ready' || status === 'degraded') finish(true);
      else if (status === 'error') finish(false);
    };
    const timer = setTimeout(() => finish(Boolean(clerk.loaded)), timeoutMs);
    clerk.on?.('status', onStatus);
  });
}

function ClerkBridge({
  signOutRef,
  getTokenRef,
  reverifyRef,
}: {
  signOutRef: React.MutableRefObject<((options?: ClearClerkSessionOptions) => Promise<void>) | null>;
  getTokenRef: React.MutableRefObject<(() => Promise<string | null>) | null>;
  reverifyRef: React.MutableRefObject<ReauthRunner | null>;
}) {
  const clerk = useClerk();
  const { signOut } = clerk;
  const { getToken } = useClerkAuth();
  const runWithReverification = useReverification(async (fn: () => Promise<unknown>) => fn());

  useEffect(() => {
    signOutRef.current = async (options) => {
      const requireClerkLoaded = options?.requireClerkLoaded ?? true;
      if (typeof clerk.loaded === 'boolean' && !clerk.loaded) {
        const ready = await waitForClerkLoaded(clerk, CLERK_LOAD_WAIT_MS);
        if (!ready) {
          // Avoid calling IsomorphicClerk.signOut while unloaded, which silently
          // queues a stale sign-out in premountMethodCalls that replays later on /login.
          if (requireClerkLoaded) {
            throw new Error('Sign-in service could not finish loading to end your session.');
          }
          return;
        }
      }
      // Pass a no-op callback so Clerk v6 skips its default full-page redirect
      // and re-emits the signed-out client state instead of leaving useAuth().isLoaded false.
      await withTimeout(
        signOut(() => undefined),
        CLERK_SIGNOUT_TIMEOUT_MS,
        'Ending your sign-in session timed out.',
      );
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
  }, [clerk, signOut, getToken, runWithReverification, signOutRef, getTokenRef, reverifyRef]);

  return null;
}

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const { enabled: clerkEnabled } = useClerkConfig();
  const [user, setUserState] = useState<AuthUser | null>(null);
  useEffect(() => user?.id ? startTrackingQueue(user.id) : undefined, [user?.id]);
  const [loading, setLoading] = useState(true);
  const [authError, setAuthError] = useState<string | null>(null);
  const [clerkSignOutFailed, setClerkSignOutFailed] = useState(false);
  const [retryingSignOut, setRetryingSignOut] = useState(false);
  const clerkSignOutRef = React.useRef<((options?: ClearClerkSessionOptions) => Promise<void>) | null>(null);
  const clerkGetTokenRef = React.useRef<(() => Promise<string | null>) | null>(null);
  const clerkReverifyRef = React.useRef<ReauthRunner | null>(null);
  const authGeneration = React.useRef(0);
  const refreshController = React.useRef<AbortController | null>(null);

  const setUser = useCallback((next: AuthUser | null) => {
    authGeneration.current++;
    refreshController.current?.abort();
    setUserState(next);
    setLoading(false);
    if (next) {
      setAuthError(null);
      setClerkSignOutFailed(false);
    }
  }, []);

  const refreshUser = useCallback(async () => {
    refreshController.current?.abort();
    const controller = new AbortController();
    refreshController.current = controller;
    const generation = ++authGeneration.current;
    setAuthError(null);
    const maxAttempts = 2;
    for (let attempt = 1; attempt <= maxAttempts; attempt++) {
      try {
        const data = await apiRequest<{ user: AuthUser; csrfToken?: string }>('/auth/me', { signal: controller.signal });
        if (generation !== authGeneration.current) return;
        setUserState(data.user);
        setAuthError(null);
        if (data.csrfToken) setCsrfToken(data.csrfToken);
        setLoading(false);
        return;
      } catch (err) {
        if (generation !== authGeneration.current) return;
        if (isUnauthenticatedError(err)) {
          queryClient.clear();
          setUserState(null);
          setCsrfToken(null);
          setAuthError(null);
          setLoading(false);
          return;
        }
        if (attempt < maxAttempts) {
          await new Promise((resolve) => setTimeout(resolve, 350));
          if (generation !== authGeneration.current) return;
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

  const clearClerkSession = useCallback(async (options?: ClearClerkSessionOptions): Promise<void> => {
    if (!clerkSignOutRef.current) {
      setClerkSignOutFailed(false);
      return;
    }
    try {
      await clerkSignOutRef.current(options);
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
    authGeneration.current++;
    refreshController.current?.abort();

    // Finish Clerk sign-out (bounded by a short timeout) before clearing local
    // user state so /login does not mount mid-signOut while Clerk resets isLoaded.
    let providerSignOutFailed = false;
    try {
      await clearClerkSession({ requireClerkLoaded: Boolean(user?.clerkLinked) });
    } catch {
      providerSignOutFailed = true;
    }

    savePendingChallengeMeta(null);
    setUserState(null);
    setAuthError(null);
    setCsrfToken(null);
    queryClient.clear();
    return { providerSignOutFailed };
  }, [clearClerkSession, user?.clerkLinked]);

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
            You are signed out of RoadCode, but your sign-in session could not be ended.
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
