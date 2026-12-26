import { useEffect, useRef } from 'react';
import { Hand, ArrowUp, Zap } from 'lucide-react';
import type { MobileInputState } from '../engine/GardenEngine';

interface MobileControlsProps {
  input: MobileInputState;
  onJump: () => void;
  onInteract: () => void;
  hasInteract: boolean;
}

/**
 * Conflict-free multi-touch controls using the Pointer Events API (mobile-controls skill).
 * - Independent pointerId tracking
 * - setPointerCapture wrapped safely
 * - pointercancel / blur / visibilitychange safety reset
 * - Compositor-only translate3d knob movement (zero per-frame React re-renders)
 */
export function MobileControls({
  input,
  onJump,
  onInteract,
  hasInteract,
}: MobileControlsProps) {
  const padRef = useRef<HTMLDivElement | null>(null);
  const knobRef = useRef<HTMLDivElement | null>(null);
  const activeMoveId = useRef<number | null>(null);

  useEffect(() => {
    const pad = padRef.current;
    if (!pad) return;

    const deadzone = 0.1;

    const resetMove = () => {
      activeMoveId.current = null;
      input.moveX = 0;
      input.moveZ = 0;
      if (knobRef.current) {
        knobRef.current.style.transform = 'translate3d(0px, 0px, 0)';
      }
    };

    const updateFromClient = (clientX: number, clientY: number) => {
      const rect = pad.getBoundingClientRect();
      const radius = rect.width * 0.5;
      let dx = clientX - (rect.left + radius);
      let dy = clientY - (rect.top + radius);
      const dist = Math.hypot(dx, dy);
      const maxPull = radius * 0.72;
      if (dist > maxPull) {
        const s = maxPull / dist;
        dx *= s;
        dy *= s;
      }
      if (knobRef.current) {
        knobRef.current.style.transform = `translate3d(${dx}px, ${dy}px, 0)`;
      }
      const nx = dx / maxPull;
      const ny = dy / maxPull;
      if (Math.hypot(nx, ny) < deadzone) {
        input.moveX = 0;
        input.moveZ = 0;
      } else {
        input.moveX = nx;
        input.moveZ = -ny;
      }
    };

    const onDown = (e: PointerEvent) => {
      if (activeMoveId.current !== null) return;
      e.stopPropagation();
      e.preventDefault();
      activeMoveId.current = e.pointerId;
      try {
        pad.setPointerCapture(e.pointerId);
      } catch {
        // Ignore synthetic event errors
      }
      updateFromClient(e.clientX, e.clientY);
    };
    const onMove = (e: PointerEvent) => {
      if (e.pointerId !== activeMoveId.current) return;
      e.stopPropagation();
      e.preventDefault();
      updateFromClient(e.clientX, e.clientY);
    };
    const onUp = (e: PointerEvent) => {
      if (e.pointerId === activeMoveId.current) {
        e.stopPropagation();
        resetMove();
      }
    };
    const onSafetyReset = () => {
      resetMove();
      input.sprint = false;
    };

    pad.addEventListener('pointerdown', onDown);
    pad.addEventListener('pointermove', onMove);
    pad.addEventListener('pointerup', onUp);
    pad.addEventListener('pointercancel', onSafetyReset);
    window.addEventListener('blur', onSafetyReset);
    document.addEventListener('visibilitychange', onSafetyReset);

    return () => {
      pad.removeEventListener('pointerdown', onDown);
      pad.removeEventListener('pointermove', onMove);
      pad.removeEventListener('pointerup', onUp);
      pad.removeEventListener('pointercancel', onSafetyReset);
      window.removeEventListener('blur', onSafetyReset);
      document.removeEventListener('visibilitychange', onSafetyReset);
      onSafetyReset();
    };
  }, [input]);

  return (
    <div className="pointer-events-none fixed inset-0 z-30 select-none touch-none">
      {/* Left virtual joystick */}
      <div
        className="pointer-events-auto absolute bottom-[max(1.5rem,env(safe-area-inset-bottom))] left-[max(1.25rem,env(safe-area-inset-left))]"
      >
        <div
          ref={padRef}
          aria-label="Movement Joystick"
          className="relative flex size-28 items-center justify-center rounded-full border border-white/25 bg-slate-950/35 backdrop-blur-md"
        >
          <div className="size-16 rounded-full border border-white/15 bg-white/5" />
          <div
            ref={knobRef}
            className="absolute size-12 rounded-full border border-emerald-300/60 bg-emerald-400/75 shadow-lg will-change-transform"
          />
        </div>
      </div>

      {/* Right action buttons */}
      <div className="pointer-events-auto absolute bottom-[max(1.5rem,env(safe-area-inset-bottom))] right-[max(1.25rem,env(safe-area-inset-right))] flex flex-col items-end gap-3">
        {hasInteract && (
          <button
            type="button"
            onPointerDown={(e) => {
              e.stopPropagation();
              onInteract();
            }}
            aria-label="Interact"
            className="flex size-14 items-center justify-center rounded-full border border-amber-300/60 bg-amber-400/85 text-slate-950 shadow-xl backdrop-blur-md active:scale-95"
          >
            <Hand className="size-6" />
          </button>
        )}
        <div className="flex items-center gap-3">
          <button
            type="button"
            onPointerDown={(e) => {
              e.stopPropagation();
              input.sprint = true;
            }}
            onPointerUp={() => {
              input.sprint = false;
            }}
            onPointerCancel={() => {
              input.sprint = false;
            }}
            aria-label="Hold to Sprint"
            className="flex size-12 items-center justify-center rounded-full border border-white/25 bg-slate-950/45 text-emerald-300 shadow-lg backdrop-blur-md active:bg-emerald-500/70 active:text-slate-950"
          >
            <Zap className="size-5" />
          </button>
          <button
            type="button"
            onPointerDown={(e) => {
              e.stopPropagation();
              onJump();
            }}
            aria-label="Jump"
            className="flex size-16 items-center justify-center rounded-full border border-white/30 bg-white/20 text-white shadow-xl backdrop-blur-md active:scale-95 active:bg-emerald-400/80 active:text-slate-950"
          >
            <ArrowUp className="size-7" />
          </button>
        </div>
      </div>
    </div>
  );
}
