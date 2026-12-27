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

/** Keep a camera boom on the player's side of the entrance arch when it
 * would pass through the crossbeam. Returns a normalized boom length. */
export function entranceArchCameraScale(
  pivotX: number, pivotZ: number, cameraX: number, cameraZ: number,
  archX: number, archZ: number,
): number {
  const dz = cameraZ - pivotZ;
  if (Math.abs(dz) < 0.001) return 1;
  const t = (archZ - pivotZ) / dz;
  if (t <= 0 || t >= 1) return 1;
  const x = pivotX + (cameraX - pivotX) * t;
  if (Math.abs(x - archX) > 3.9) return 1;
  return Math.max(0.12, t - 0.065);
}
