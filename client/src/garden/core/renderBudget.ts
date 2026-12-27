import type { QualityTier } from './types';

export const CHUNK_VIEW_RADIUS: Record<QualityTier, number> = {
  low: 1, medium: 2, high: 3, ultra: 3,
};

/** Clamp render resolution while leaving simulation and collision unchanged. */
export function nextRenderScale(current: number, fps: number): number {
  if (!Number.isFinite(fps) || fps <= 0) return current;
  if (fps < 28) return Math.max(0.6, current - 0.12);
  if (fps > 52) return Math.min(1, current + 0.06);
  return current;
}
