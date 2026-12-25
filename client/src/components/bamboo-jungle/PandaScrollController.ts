import { useCallback, useEffect, useRef, useState } from 'react';
import { BAMBOO_CELEBRATE_EVENT, getBambooTimeOfDay } from './preferences';
import type { BambooJungleSnapshot, JunglePandaState, PeekVariant, ScrollDirection } from './types';

// Lightweight module-level continuity so navigating between routes feels seamless
let persistedProgress = 0;
let persistedDirection: ScrollDirection = 'idle';

function readPrefersReducedMotion(): boolean {
  if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') {
    return false;
  }
  return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
}

function getScrollProgress(): { scrollY: number; maxScroll: number; progress: number } {
  const scrollY = window.scrollY || window.pageYOffset || 0;
  const docHeight = document.documentElement.scrollHeight;
  const viewHeight = window.innerHeight || 1;
  const maxScroll = Math.max(0, docHeight - viewHeight);
  const progress = maxScroll > 0 ? Math.min(1, Math.max(0, scrollY / maxScroll)) : 0;
  return { scrollY, maxScroll, progress };
}

const PEEK_VARIANTS: PeekVariant[] = ['eyes', 'ears', 'half-face', 'side-lean'];

function pickRandomPeek(previous: PeekVariant): PeekVariant {
  const pool = PEEK_VARIANTS.filter((v) => v !== previous);
  return pool[Math.floor(Math.random() * pool.length)] ?? 'eyes';
}

export interface UsePandaScrollControllerOptions {
  orientation?: 'vertical' | 'horizontal';
  disabled?: boolean;
}

/**
 * Drives 60fps scroll-reactive bamboo jungle transforms directly via DOM refs
 * while emitting only coarse state transitions to React to prevent unnecessary re-renders.
 */
export function usePandaScrollController(options: UsePandaScrollControllerOptions = {}) {
  const { orientation = 'vertical', disabled = false } = options;

  // High-frequency transform targets (mutated inside rAF, zero React re-renders)
  const rootRef = useRef<HTMLDivElement | null>(null);
  const pandaAnchorRef = useRef<HTMLDivElement | null>(null);
  const backLayerRef = useRef<HTMLDivElement | null>(null);
  const midLayerRef = useRef<HTMLDivElement | null>(null);
  const frontLayerRef = useRef<HTMLDivElement | null>(null);

  const [snapshot, setSnapshot] = useState<BambooJungleSnapshot>(() => ({
    state: 'HIDDEN',
    direction: persistedDirection,
    peekVariant: 'eyes',
    isReducedMotion: readPrefersReducedMotion(),
    isPageVisible: typeof document === 'undefined' ? true : document.visibilityState !== 'hidden',
    isAtBottom: false,
    isClimbing: false,
    timeOfDay: getBambooTimeOfDay(),
    shedLeafTick: 0,
  }));

  // Mutable ref mirroring coarse state so rAF/event handlers never need to re-bind
  const stateRef = useRef<JunglePandaState>('HIDDEN');
  const peekVariantRef = useRef<PeekVariant>('eyes');
  const directionRef = useRef<ScrollDirection>(persistedDirection);
  const reducedMotionRef = useRef<boolean>(snapshot.isReducedMotion);
  const pageVisibleRef = useRef<boolean>(snapshot.isPageVisible);
  const atBottomRef = useRef<boolean>(false);
  const actionTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const triggerTemporaryState = useCallback(
    (nextState: JunglePandaState, durationMs: number, bumpShed = false) => {
      if (actionTimerRef.current) {
        clearTimeout(actionTimerRef.current);
        actionTimerRef.current = null;
      }
      stateRef.current = nextState;
      setSnapshot((prev) => ({
        ...prev,
        state: nextState,
        isClimbing: false,
        shedLeafTick: bumpShed ? prev.shedLeafTick + 1 : prev.shedLeafTick,
      }));
      actionTimerRef.current = setTimeout(() => {
        if (stateRef.current === nextState) {
          stateRef.current = 'HIDDEN';
          setSnapshot((prev) => ({ ...prev, state: 'HIDDEN', isClimbing: false }));
        }
      }, durationMs);
    },
    [],
  );

  const triggerBoop = useCallback(() => {
    triggerTemporaryState('BOOP', 1600, true);
  }, [triggerTemporaryState]);

  const triggerCelebrate = useCallback(() => {
    triggerTemporaryState('CELEBRATING', 3200, true);
  }, [triggerTemporaryState]);

  useEffect(() => {
    if (disabled || typeof window === 'undefined') return;

    let rafId: number | null = null;
    let stopTimer: ReturnType<typeof setTimeout> | null = null;
    let hideTimer: ReturnType<typeof setTimeout> | null = null;
    let specialTimer: ReturnType<typeof setTimeout> | null = null;
    let peekIntervalTimer: ReturnType<typeof setTimeout> | null = null;
    let peekEndTimer: ReturnType<typeof setTimeout> | null = null;
    let bottomCooldown = false;
    let lastWaveAt = -Infinity;
    let lastShedAt = -Infinity;

    // Physics state
    const initial = getScrollProgress();
    let lastScrollY = initial.scrollY;
    let lastScrollTime = performance.now();
    let smoothVelocity = 0;
    let currentProgress = initial.maxScroll > 0 ? initial.progress : persistedProgress;
    let targetProgress = currentProgress;
    let currentYNorm = currentProgress;
    let yVelocity = 0;
    let climbPhase = 0;
    let leafSway = 0;
    let leafSwayVel = 0;
    let lookX = 0;
    let lookY = 0;
    let targetLookX = 0;
    let targetLookY = 0;
    let lastPointerX = 0;
    let lastPointerY = 0;
    let lastPointerTime = 0;
    let hasPointer = false;
    let lastFrameTime = performance.now();
    let isRunning = false;

    const commitSnapshot = (partial: Partial<BambooJungleSnapshot>) => {
      if (partial.state !== undefined) stateRef.current = partial.state;
      if (partial.peekVariant !== undefined) peekVariantRef.current = partial.peekVariant;
      if (partial.direction !== undefined) {
        directionRef.current = partial.direction;
        persistedDirection = partial.direction;
      }
      if (partial.isReducedMotion !== undefined) reducedMotionRef.current = partial.isReducedMotion;
      if (partial.isPageVisible !== undefined) pageVisibleRef.current = partial.isPageVisible;
      if (partial.isAtBottom !== undefined) atBottomRef.current = partial.isAtBottom;

      setSnapshot((prev) => {
        const next: BambooJungleSnapshot = {
          state: partial.state ?? prev.state,
          direction: partial.direction ?? prev.direction,
          peekVariant: partial.peekVariant ?? prev.peekVariant,
          isReducedMotion: partial.isReducedMotion ?? prev.isReducedMotion,
          isPageVisible: partial.isPageVisible ?? prev.isPageVisible,
          isAtBottom: partial.isAtBottom ?? prev.isAtBottom,
          timeOfDay: partial.timeOfDay ?? prev.timeOfDay,
          shedLeafTick: partial.shedLeafTick ?? prev.shedLeafTick,
          isClimbing:
            partial.isClimbing ??
            (stateRef.current === 'SCROLLING_DOWN' ||
              stateRef.current === 'SCROLLING_UP' ||
              stateRef.current === 'FAST_SCROLL'),
        };
        if (
          prev.state === next.state &&
          prev.direction === next.direction &&
          prev.peekVariant === next.peekVariant &&
          prev.isReducedMotion === next.isReducedMotion &&
          prev.isPageVisible === next.isPageVisible &&
          prev.isAtBottom === next.isAtBottom &&
          prev.isClimbing === next.isClimbing &&
          prev.shedLeafTick === next.shedLeafTick &&
          prev.timeOfDay === next.timeOfDay
        ) {
          return prev;
        }
        return next;
      });
    };

    const clearTimers = () => {
      if (stopTimer) {
        clearTimeout(stopTimer);
        stopTimer = null;
      }
      if (hideTimer) {
        clearTimeout(hideTimer);
        hideTimer = null;
      }
      if (specialTimer) {
        clearTimeout(specialTimer);
        specialTimer = null;
      }
      if (peekIntervalTimer) {
        clearTimeout(peekIntervalTimer);
        peekIntervalTimer = null;
      }
      if (peekEndTimer) {
        clearTimeout(peekEndTimer);
        peekEndTimer = null;
      }
    };

    const applyTransforms = (vh: number) => {
      const s = stateRef.current;
      const speedFactor = Math.min(1, Math.abs(smoothVelocity) / 1400);
      const tiltDeg =
        s === 'SCROLLING_DOWN'
          ? 4 + speedFactor * 4
          : s === 'SCROLLING_UP'
            ? -4 - speedFactor * 4
            : s === 'FAST_SCROLL'
              ? (directionRef.current === 'down' ? 7 : -7)
              : s === 'PEEKING'
                ? -6
                : s === 'BOTTOM_WAVE'
                  ? -3
                  : 0;

      const parallaxOffset = (currentProgress - 0.5) * -28;

      if (orientation === 'horizontal') {
        const containerWidth = rootRef.current?.clientWidth || window.innerWidth || 800;
        const pandaWidth = pandaAnchorRef.current?.offsetWidth || 72;
        const minX = 12;
        const maxX = Math.max(minX + 60, containerWidth - pandaWidth - 16);
        const pandaX = minX + currentYNorm * (maxX - minX);

        let targetShiftY = 20; // tucked low behind horizontal bamboo
        if (s === 'PEEKING') {
          targetShiftY = peekVariantRef.current === 'ears' ? 14 : 6;
        } else if (s === 'SCROLLING_DOWN' || s === 'SCROLLING_UP') {
          targetShiftY = -4;
        } else if (s === 'FAST_SCROLL') {
          targetShiftY = 0;
        } else if (s === 'STOPPED' || s === 'BITING_BAMBOO' || s === 'LEAF_CATCH') {
          targetShiftY = -2;
        } else if (s === 'BOTTOM_WAVE') {
          targetShiftY = -8;
        } else if (s === 'CURSOR_SHY') {
          targetShiftY = 24;
        }

        if (pandaAnchorRef.current) {
          const flipX = directionRef.current === 'up' ? -1 : 1;
          pandaAnchorRef.current.style.transform = `translate3d(${pandaX.toFixed(1)}px, ${targetShiftY}px, 0) scaleX(${flipX}) rotate(${tiltDeg.toFixed(1)}deg)`;
          pandaAnchorRef.current.style.setProperty('--bj-look-x', `${lookX.toFixed(2)}px`);
          pandaAnchorRef.current.style.setProperty('--bj-look-y', `${lookY.toFixed(2)}px`);
          pandaAnchorRef.current.style.setProperty('--bj-climb-sin', `${Math.sin(climbPhase).toFixed(3)}`);
        }

        if (backLayerRef.current) {
          backLayerRef.current.style.transform = `translate3d(${(parallaxOffset * 0.45).toFixed(1)}px, 0, 0)`;
        }
        if (midLayerRef.current) {
          midLayerRef.current.style.transform = `translate3d(${(parallaxOffset * 0.85).toFixed(1)}px, 0, 0)`;
        }
        if (frontLayerRef.current) {
          frontLayerRef.current.style.transform = `translate3d(${(parallaxOffset * 1.15).toFixed(1)}px, 0, 0)`;
        }
      } else {
        // Keep panda safely inside viewport and clear of bottom-right PandaMascot button
        const minY = Math.round(vh * 0.11);
        const maxY = Math.max(minY + 120, Math.round(vh * 0.72));
        const pandaY = minY + currentYNorm * (maxY - minY);

        // Subtle horizontal peek / emerge offset so panda lives inside the bamboo stalks
        let targetShiftX = 28; // tucked behind bamboo
        if (s === 'PEEKING') {
          targetShiftX =
            peekVariantRef.current === 'ears'
              ? 24
              : peekVariantRef.current === 'eyes'
                ? 18
                : 10;
        } else if (s === 'SCROLLING_DOWN' || s === 'SCROLLING_UP') {
          targetShiftX = -4;
        } else if (s === 'FAST_SCROLL') {
          targetShiftX = 2;
        } else if (s === 'STOPPED' || s === 'BITING_BAMBOO' || s === 'LEAF_CATCH') {
          targetShiftX = -2;
        } else if (s === 'BOTTOM_WAVE') {
          targetShiftX = -10;
        } else if (s === 'CURSOR_SHY') {
          targetShiftX = 30;
        }

        if (pandaAnchorRef.current) {
          pandaAnchorRef.current.style.transform = `translate3d(${targetShiftX}px, ${pandaY.toFixed(1)}px, 0) rotate(${tiltDeg.toFixed(1)}deg)`;
          pandaAnchorRef.current.style.setProperty('--bj-look-x', `${lookX.toFixed(2)}px`);
          pandaAnchorRef.current.style.setProperty('--bj-look-y', `${lookY.toFixed(2)}px`);
          pandaAnchorRef.current.style.setProperty('--bj-climb-sin', `${Math.sin(climbPhase).toFixed(3)}`);
        }

        // Subtle parallax on bamboo layers + velocity leaf sway
        if (backLayerRef.current) {
          backLayerRef.current.style.transform = `translate3d(0, ${(parallaxOffset * 0.45).toFixed(1)}px, 0)`;
        }
        if (midLayerRef.current) {
          midLayerRef.current.style.transform = `translate3d(0, ${(parallaxOffset * 0.85).toFixed(1)}px, 0)`;
        }
        if (frontLayerRef.current) {
          frontLayerRef.current.style.transform = `translate3d(0, ${(parallaxOffset * 1.15).toFixed(1)}px, 0)`;
        }
      }

      if (rootRef.current) {
        rootRef.current.style.setProperty('--bj-leaf-sway', `${leafSway.toFixed(2)}deg`);
      }
    };

    const scheduleRandomPeek = () => {
      if (peekIntervalTimer) clearTimeout(peekIntervalTimer);
      if (reducedMotionRef.current || !pageVisibleRef.current) return;

      const delay = 4200 + Math.random() * 5200;
      peekIntervalTimer = setTimeout(() => {
        if (stateRef.current !== 'HIDDEN' || !pageVisibleRef.current) {
          scheduleRandomPeek();
          return;
        }
        const nextPeek = pickRandomPeek(peekVariantRef.current);
        commitSnapshot({ state: 'PEEKING', peekVariant: nextPeek });
        ensureLoop();

        const duration = 1800 + Math.random() * 1400;
        peekEndTimer = setTimeout(() => {
          if (stateRef.current === 'PEEKING') {
            commitSnapshot({ state: 'HIDDEN' });
            ensureLoop();
          }
          scheduleRandomPeek();
        }, duration);
      }, delay);
    };

    const scheduleHideAfterStop = () => {
      if (hideTimer) clearTimeout(hideTimer);
      if (specialTimer) clearTimeout(specialTimer);

      // Occasionally trigger a delightful resting moment (bite bamboo or catch leaf)
      const roll = Math.random();
      if (roll < 0.32 && !reducedMotionRef.current && !atBottomRef.current) {
        specialTimer = setTimeout(() => {
          if (stateRef.current === 'STOPPED') {
            commitSnapshot({ state: 'BITING_BAMBOO' });
          }
        }, 900);
      } else if (roll < 0.56 && !reducedMotionRef.current && !atBottomRef.current) {
        specialTimer = setTimeout(() => {
          if (stateRef.current === 'STOPPED') {
            commitSnapshot({ state: 'LEAF_CATCH' });
          }
        }, 800);
      }

      hideTimer = setTimeout(() => {
        if (
          stateRef.current === 'STOPPED' ||
          stateRef.current === 'BITING_BAMBOO' ||
          stateRef.current === 'LEAF_CATCH' ||
          stateRef.current === 'BOTTOM_WAVE'
        ) {
          commitSnapshot({ state: 'HIDDEN', direction: 'idle' });
          ensureLoop();
          scheduleRandomPeek();
        }
      }, 3600);
    };

    const step = (now: number) => {
      const dt = Math.min(0.05, Math.max(0.001, (now - lastFrameTime) / 1000));
      lastFrameTime = now;

      // Spring-damper for panda vertical position
      const stiffness = reducedMotionRef.current ? 40 : 12;
      const damping = reducedMotionRef.current ? 12 : 6.2;
      const force = (targetProgress - currentYNorm) * stiffness;
      yVelocity += (force - yVelocity * damping) * dt;
      currentYNorm = Math.min(1, Math.max(0, currentYNorm + yVelocity * dt));

      // Smooth progress for background parallax
      currentProgress += (targetProgress - currentProgress) * Math.min(1, dt * 7);

      // Decay scroll velocity
      smoothVelocity *= Math.pow(0.04, dt);
      if (Math.abs(smoothVelocity) < 8) smoothVelocity = 0;

      // Advance climb phase smoothly with velocity
      if (
        stateRef.current === 'SCROLLING_DOWN' ||
        stateRef.current === 'SCROLLING_UP' ||
        stateRef.current === 'FAST_SCROLL'
      ) {
        climbPhase += Math.max(1.8, Math.abs(smoothVelocity) / 220) * dt * 4.2;
      }

      // Spring-damper for leaf sway driven by scroll velocity
      const targetSway = Math.max(-9, Math.min(9, smoothVelocity / 180));
      leafSwayVel += ((targetSway - leafSway) * 32 - leafSwayVel * 6.5) * dt;
      leafSway += leafSwayVel * dt;

      // Smooth cursor look damping
      lookX += (targetLookX - lookX) * Math.min(1, dt * 9);
      lookY += (targetLookY - lookY) * Math.min(1, dt * 9);

      applyTransforms(window.innerHeight || 800);

      const settled =
        Math.abs(targetProgress - currentYNorm) < 0.001 &&
        Math.abs(yVelocity) < 0.001 &&
        Math.abs(leafSway) < 0.05 &&
        Math.abs(leafSwayVel) < 0.05 &&
        Math.abs(smoothVelocity) < 8 &&
        Math.abs(targetLookX - lookX) < 0.05 &&
        Math.abs(targetLookY - lookY) < 0.05;

      if (settled || !pageVisibleRef.current) {
        isRunning = false;
        rafId = null;
        return;
      }

      rafId = window.requestAnimationFrame(step);
    };

    const ensureLoop = () => {
      if (isRunning || !pageVisibleRef.current) return;
      isRunning = true;
      lastFrameTime = performance.now();
      rafId = window.requestAnimationFrame(step);
    };

    const onScroll = () => {
      if (!pageVisibleRef.current) return;

      const { scrollY, maxScroll, progress } = getScrollProgress();
      const now = performance.now();
      const dt = Math.max(0.016, (now - lastScrollTime) / 1000);
      const deltaY = scrollY - lastScrollY;
      lastScrollY = scrollY;
      lastScrollTime = now;

      if (Math.abs(deltaY) < 0.5 && maxScroll > 0) return;

      const instantVelocity = deltaY / dt;
      smoothVelocity = smoothVelocity * 0.55 + instantVelocity * 0.45;
      targetProgress = progress;
      persistedProgress = progress;

      const dir: ScrollDirection = deltaY > 0 ? 'down' : deltaY < 0 ? 'up' : directionRef.current;
      const isAtBottom = maxScroll > 120 && progress >= 0.96;

      if (reducedMotionRef.current) {
        currentYNorm = progress;
        currentProgress = progress;
        applyTransforms(window.innerHeight || 800);
        commitSnapshot({
          state: isAtBottom ? 'BOTTOM_WAVE' : 'STOPPED',
          direction: dir,
          isAtBottom,
          isClimbing: false,
        });
        return;
      }

      // Cancel any idle/peek timers while actively scrolling
      if (peekIntervalTimer) {
        clearTimeout(peekIntervalTimer);
        peekIntervalTimer = null;
      }
      if (peekEndTimer) {
        clearTimeout(peekEndTimer);
        peekEndTimer = null;
      }
      if (hideTimer) {
        clearTimeout(hideTimer);
        hideTimer = null;
      }
      if (specialTimer) {
        clearTimeout(specialTimer);
        specialTimer = null;
      }

      const absVel = Math.abs(smoothVelocity);
      let nextState: JunglePandaState;
      let shouldShed = false;
      if (isAtBottom && !bottomCooldown && now - lastWaveAt > 4500) {
        nextState = 'BOTTOM_WAVE';
        bottomCooldown = true;
        lastWaveAt = now;
      } else if (absVel > 1350) {
        nextState = 'FAST_SCROLL';
        if (now - lastShedAt > 1600) {
          shouldShed = true;
          lastShedAt = now;
        }
      } else if (dir === 'down') {
        nextState = 'SCROLLING_DOWN';
      } else {
        nextState = 'SCROLLING_UP';
      }

      if (!isAtBottom) {
        bottomCooldown = false;
      }

      if (shouldShed) {
        setSnapshot((prev) => ({
          ...prev,
          state: nextState,
          direction: dir,
          isAtBottom,
          isClimbing: nextState === 'FAST_SCROLL',
          shedLeafTick: prev.shedLeafTick + 1,
        }));
        stateRef.current = nextState;
        directionRef.current = dir;
        atBottomRef.current = isAtBottom;
      } else {
        commitSnapshot({
          state: nextState,
          direction: dir,
          isAtBottom,
        });
      }

      ensureLoop();

      if (stopTimer) clearTimeout(stopTimer);
      stopTimer = setTimeout(() => {
        if (atBottomRef.current) {
          commitSnapshot({ state: 'BOTTOM_WAVE', direction: 'idle' });
        } else {
          commitSnapshot({ state: 'STOPPED', direction: 'idle' });
        }
        ensureLoop();
        scheduleHideAfterStop();
      }, 240);
    };

    const onPointerMove = (e: PointerEvent) => {
      if (reducedMotionRef.current || !pageVisibleRef.current || !pandaAnchorRef.current) return;
      // Ignore coarse touch pointers so scrolling on mobile doesn't trigger shy/look
      if (e.pointerType === 'touch') return;

      const now = performance.now();
      const rect = pandaAnchorRef.current.getBoundingClientRect();
      const cx = rect.left + rect.width * 0.5;
      const cy = rect.top + rect.height * 0.45;
      const dx = e.clientX - cx;
      const dy = e.clientY - cy;
      const dist = Math.hypot(dx, dy);

      if (hasPointer) {
        const pdt = Math.max(0.016, (now - lastPointerTime) / 1000);
        const speed = Math.hypot(e.clientX - lastPointerX, e.clientY - lastPointerY) / pdt;

        // If cursor lunges toward the panda quickly, it ducks shyly behind the bamboo
        if (
          dist < 135 &&
          speed > 1100 &&
          stateRef.current !== 'CURSOR_SHY' &&
          stateRef.current !== 'SCROLLING_DOWN' &&
          stateRef.current !== 'SCROLLING_UP' &&
          stateRef.current !== 'FAST_SCROLL'
        ) {
          commitSnapshot({ state: 'CURSOR_SHY' });
          ensureLoop();
          if (hideTimer) clearTimeout(hideTimer);
          hideTimer = setTimeout(() => {
            if (stateRef.current === 'CURSOR_SHY') {
              commitSnapshot({ state: 'PEEKING', peekVariant: 'eyes' });
              ensureLoop();
              peekEndTimer = setTimeout(() => {
                if (stateRef.current === 'PEEKING') {
                  commitSnapshot({ state: 'HIDDEN' });
                  ensureLoop();
                }
                scheduleRandomPeek();
              }, 1600);
            }
          }, 1200);
        }
      }

      lastPointerX = e.clientX;
      lastPointerY = e.clientY;
      lastPointerTime = now;
      hasPointer = true;

      if (dist < 320) {
        const strength = 1 - dist / 320;
        targetLookX = Math.max(-3.8, Math.min(3.8, (dx / 120) * 3.8 * strength));
        targetLookY = Math.max(-2.6, Math.min(2.6, (dy / 120) * 2.6 * strength));
      } else {
        targetLookX = 0;
        targetLookY = 0;
      }

      ensureLoop();
    };

    const onVisibilityChange = () => {
      const visible = document.visibilityState !== 'hidden';
      commitSnapshot({ isPageVisible: visible });
      if (!visible) {
        if (rafId !== null) {
          window.cancelAnimationFrame(rafId);
          rafId = null;
          isRunning = false;
        }
        clearTimers();
      } else {
        scheduleRandomPeek();
        ensureLoop();
      }
    };

    const onResize = () => {
      applyTransforms(window.innerHeight || 800);
    };

    // Listen to prefers-reduced-motion changes live
    let mq: MediaQueryList | null = null;
    const onMotionChange = (ev: MediaQueryListEvent) => {
      commitSnapshot({ isReducedMotion: ev.matches });
      if (ev.matches) {
        clearTimers();
        if (stateRef.current === 'HIDDEN' || stateRef.current === 'PEEKING') {
          commitSnapshot({ state: 'PEEKING', peekVariant: 'half-face' });
        }
      } else {
        scheduleRandomPeek();
      }
      applyTransforms(window.innerHeight || 800);
    };

    if (typeof window.matchMedia === 'function') {
      mq = window.matchMedia('(prefers-reduced-motion: reduce)');
      if (typeof mq.addEventListener === 'function') {
        mq.addEventListener('change', onMotionChange);
      }
    }

    // Initial paint position
    applyTransforms(window.innerHeight || 800);
    if (!reducedMotionRef.current) {
      scheduleRandomPeek();
    }

    const onCelebrate = () => {
      if (!reducedMotionRef.current && pageVisibleRef.current) {
        triggerCelebrate();
      }
    };

    window.addEventListener('scroll', onScroll, { passive: true });
    window.addEventListener('pointermove', onPointerMove, { passive: true });
    window.addEventListener('resize', onResize, { passive: true });
    window.addEventListener(BAMBOO_CELEBRATE_EVENT, onCelebrate);
    document.addEventListener('visibilitychange', onVisibilityChange);

    return () => {
      clearTimers();
      if (actionTimerRef.current) clearTimeout(actionTimerRef.current);
      if (rafId !== null) window.cancelAnimationFrame(rafId);
      window.removeEventListener('scroll', onScroll);
      window.removeEventListener('pointermove', onPointerMove);
      window.removeEventListener('resize', onResize);
      window.removeEventListener(BAMBOO_CELEBRATE_EVENT, onCelebrate);
      document.removeEventListener('visibilitychange', onVisibilityChange);
      if (mq && typeof mq.removeEventListener === 'function') {
        mq.removeEventListener('change', onMotionChange);
      }
    };
  }, [disabled, orientation, triggerCelebrate]);

  return {
    rootRef,
    pandaAnchorRef,
    backLayerRef,
    midLayerRef,
    frontLayerRef,
    snapshot,
    triggerBoop,
    triggerCelebrate,
  };
}
