import { ClerkProvider } from '@clerk/react';
import React, { createContext, useContext, useEffect, useState } from 'react';
import {
  hasSynchronousClerkConfig,
  readInitialClerkConfig,
  saveRuntimeClerkConfig,
  type ClerkRuntimeConfig,
} from '../lib/clerkConfig';

interface ClerkConfigContextValue extends ClerkRuntimeConfig {
  ready: boolean;
}

const ClerkConfigContext = createContext<ClerkConfigContextValue>({
  enabled: false,
  publishableKey: '',
  ready: true,
});

/**
 * Resolves Clerk configuration from build-time VITE_* vars, edge-injected
 * `<meta name="roadcode-clerk-pk">`, or `/api/v1/auth/config` at runtime.
 * Keeps Clerk enabled even when CI rebuilds the frontend without VITE_* vars.
 */
export function ClerkConfigProvider({ children }: { children: React.ReactNode }) {
  const [config, setConfig] = useState<ClerkConfigContextValue>(() => {
    const init = readInitialClerkConfig();
    return {
      ...init,
      ready: hasSynchronousClerkConfig() || init.enabled,
    };
  });

  useEffect(() => {
    if (hasSynchronousClerkConfig()) return;
    let active = true;
    fetch('/api/v1/auth/config', { credentials: 'include' })
      .then((res) => (res.ok ? res.json() : null))
      .then(
        (
          payload: {
            success?: boolean;
            data?: {
              clerkAuthEnabled?: boolean;
              clerkConfigured?: boolean;
              clerkPublishableKey?: string | null;
              restrictedPasswordLogin?: boolean;
            };
          } | null,
        ) => {
          if (!active) return;
          const pk = payload?.data?.clerkPublishableKey?.trim() ?? '';
          const enabled = Boolean(
            payload?.success &&
              payload.data?.clerkAuthEnabled &&
              payload.data?.clerkConfigured &&
              pk.startsWith('pk_'),
          );
          const next = { enabled, publishableKey: enabled ? pk : '', restrictedPasswordLogin: payload?.data?.restrictedPasswordLogin === true };
          saveRuntimeClerkConfig(next);
          setConfig({ ...next, ready: true });
        },
      )
      .catch(() => {
        if (!active) return;
        setConfig((prev) => ({ ...prev, ready: true }));
      });
    return () => {
      active = false;
    };
  }, []);

  const content =
    config.enabled && config.publishableKey ? (
      <ClerkProvider
        publishableKey={config.publishableKey}
        signInUrl="/login"
        signUpUrl="/register"
        signInFallbackRedirectUrl="/onboarding"
        signUpFallbackRedirectUrl="/onboarding"
      >
        {children}
      </ClerkProvider>
    ) : (
      children
    );

  return (
    <ClerkConfigContext.Provider value={config}>
      {content}
    </ClerkConfigContext.Provider>
  );
}

export function useClerkConfig(): ClerkConfigContextValue {
  return useContext(ClerkConfigContext);
}
