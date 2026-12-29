import { useAuth as useClerkAuth, useClerk } from '@clerk/react';
import type { AuthUser } from '@roadcode/shared';
import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';
import { apiRequest, setCsrfToken } from '../lib/api';
import { savePendingChallengeMeta } from '../lib/clerkConfig';
import { queryClient } from '../lib/queryClient';
import { useClerkConfig } from './useClerkConfig';

interface AuthContextValue {
  user: AuthUser | null;
  loading: boolean;
  refreshUser: () => Promise<void>;
  setUser: (user: AuthUser | null) => void;
  logout: () => Promise<void>;
  getClerkToken: () => Promise<string | null>;
  clearClerkSession: () => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | null>(null);

function ClerkBridge({
  signOutRef,
  getTokenRef,
}: {
  signOutRef: React.MutableRefObject<(() => Promise<void>) | null>;
  getTokenRef: React.MutableRefObject<(() => Promise<string | null>) | null>;
}) {
  const { signOut } = useClerk();
  const { getToken } = useClerkAuth();

  useEffect(() => {
    signOutRef.current = async () => {
      // Pass a no-op callback so Clerk v6 skips its default full-page redirect
      // and re-emits the signed-out client state instead of leaving useAuth().isLoaded false.
      await signOut(() => undefined).catch(() => undefined);
    };
    getTokenRef.current = async () => {
      return (await getToken().catch(() => null)) ?? null;
    };
    return () => {
      signOutRef.current = null;
      getTokenRef.current = null;
    };
  }, [signOut, getToken, signOutRef, getTokenRef]);

  return null;
}

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const { enabled: clerkEnabled } = useClerkConfig();
  const [user, setUser] = useState<AuthUser | null>(null);
  const [loading, setLoading] = useState(true);
  const clerkSignOutRef = React.useRef<(() => Promise<void>) | null>(null);
  const clerkGetTokenRef = React.useRef<(() => Promise<string | null>) | null>(null);

  const refreshUser = useCallback(async () => {
    try {
      const data = await apiRequest<{ user: AuthUser; csrfToken?: string }>('/auth/me');
      setUser(data.user);
      if (data.csrfToken) setCsrfToken(data.csrfToken);
    } catch {
      setUser(null);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    refreshUser();
  }, [refreshUser]);

  const getClerkToken = useCallback(async (): Promise<string | null> => {
    if (!clerkGetTokenRef.current) return null;
    return clerkGetTokenRef.current();
  }, []);

  const clearClerkSession = useCallback(async (): Promise<void> => {
    if (clerkSignOutRef.current) {
      await clerkSignOutRef.current();
    }
  }, []);

  const logout = useCallback(async () => {
    await apiRequest('/auth/logout', { method: 'POST' });
    await clearClerkSession();
    savePendingChallengeMeta(null);
    setUser(null);
    setCsrfToken(null);
    queryClient.clear();
  }, [clearClerkSession]);

  return (
    <AuthContext.Provider
      value={{ user, loading, refreshUser, setUser, logout, getClerkToken, clearClerkSession }}
    >
      {clerkEnabled && (
        <ClerkBridge signOutRef={clerkSignOutRef} getTokenRef={clerkGetTokenRef} />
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
