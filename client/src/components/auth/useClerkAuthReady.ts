import { useEffect, useState } from 'react';
import { isClerkAuthReady, type ClerkClientLike } from './clerkAuthHelpers';

interface SubscribableClerkLike extends ClerkClientLike {
  status?: string;
  on?: (event: 'status', listener: (payload: string) => void) => void;
  off?: (event: 'status', listener: (payload: string) => void) => void;
  addListener?: (
    listener: (resources: unknown) => void,
    options?: { skipInitialEmit?: boolean },
  ) => (() => void) | void;
}

/**
 * Tracks Clerk auth readiness across both `useAuth().isLoaded` and direct
 * `clerk.on('status')` / `clerk.addListener` updates so auth forms unlock
 * automatically once ClerkJS finishes loading or exits a sign-out transition.
 */
export function useClerkAuthReady(
  clerk: SubscribableClerkLike | null | undefined,
  isLoaded: boolean,
): { clerkReady: boolean; clerkStatus: string | undefined } {
  const [, setTick] = useState(0);
  const [observedStatus, setObservedStatus] = useState<string | undefined>(clerk?.status);
  const clerkReady = isClerkAuthReady(isLoaded, clerk);

  useEffect(() => {
    if (!clerk) return;

    const currentStatus = clerk.status;
    setObservedStatus((prev) => (prev === currentStatus ? prev : currentStatus));

    const syncReady = () => {
      setTick((prev) => prev + 1);
    };

    const handleStatus = (nextStatus: string) => {
      setObservedStatus(nextStatus);
      syncReady();
    };

    let unsubscribed = false;
    let unsubscribeResources: (() => void) | void;

    if (typeof clerk.on === 'function') {
      clerk.on('status', handleStatus);
    }
    if (typeof clerk.addListener === 'function') {
      unsubscribeResources = clerk.addListener(syncReady, { skipInitialEmit: true });
    }

    // Re-check immediately in case Clerk finished loading between render and effect.
    if (isClerkAuthReady(isLoaded, clerk) !== clerkReady) {
      syncReady();
    }

    return () => {
      if (unsubscribed) return;
      unsubscribed = true;
      if (typeof clerk.off === 'function') {
        clerk.off('status', handleStatus);
      }
      if (typeof unsubscribeResources === 'function') {
        unsubscribeResources();
      }
    };
  }, [clerk, clerkReady, isLoaded]);

  return {
    clerkReady,
    clerkStatus: clerk?.status ?? observedStatus,
  };
}
