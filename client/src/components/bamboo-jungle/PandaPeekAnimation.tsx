import { memo } from 'react';
import type { JunglePandaState, PeekVariant } from './types';

export interface PandaPeekPose {
  /** Translate X offset relative to the climbing anchor (positive = further tucked behind stalk) */
  offsetX: number;
  /** Head tilt in degrees */
  headRotate: number;
  /** Show peeking bamboo leaf edge gently brushed aside */
  brushLeaves: boolean;
  /** Show tiny eyes peeking between stalks */
  eyesWide: boolean;
}

/**
 * Resolves the subtle, organic peeking pose when the panda is tucked behind bamboo.
 */
export function getPandaPeekPose(
  state: JunglePandaState,
  peekVariant: PeekVariant,
): PandaPeekPose {
  if (state === 'CURSOR_SHY') {
    return { offsetX: 10, headRotate: -10, brushLeaves: false, eyesWide: false };
  }
  if (state !== 'PEEKING') {
    return { offsetX: 0, headRotate: 0, brushLeaves: false, eyesWide: false };
  }

  switch (peekVariant) {
    case 'ears':
      return { offsetX: 6, headRotate: -8, brushLeaves: false, eyesWide: false };
    case 'eyes':
      return { offsetX: 2, headRotate: -4, brushLeaves: true, eyesWide: true };
    case 'side-lean':
      return { offsetX: -3, headRotate: -14, brushLeaves: true, eyesWide: true };
    case 'half-face':
    default:
      return { offsetX: -1, headRotate: -9, brushLeaves: true, eyesWide: false };
  }
}

export interface PandaPeekIndicatorProps {
  state: JunglePandaState;
  peekVariant: PeekVariant;
  isReducedMotion: boolean;
}

/**
 * Lightweight decorative accent rendered alongside the panda during peek moments
 * (e.g. a subtle curiosity glint near the ears/eyes).
 */
export const PandaPeekAnimation = memo(function PandaPeekAnimation({
  state,
  peekVariant,
  isReducedMotion,
}: PandaPeekIndicatorProps) {
  if (state !== 'PEEKING' || isReducedMotion) return null;

  return (
    <g
      className="bj-peek-glint"
      aria-hidden="true"
      transform={peekVariant === 'side-lean' ? 'translate(8, 12)' : 'translate(12, 18)'}
    >
      <circle cx="0" cy="0" r="2.2" fill="#98CE88" opacity="0.75" />
      <circle cx="-5" cy="5" r="1.4" fill="#B4D8BC" opacity="0.55" />
    </g>
  );
});
