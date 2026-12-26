export interface MoveIntent {
  x: number; // [-1, 1] strafe (+1 right)
  z: number; // [-1, 1] forward (+1 forward)
  sprint: boolean;
  jump: boolean;
}

export function clamp(v: number, min: number, max: number): number {
  return v < min ? min : v > max ? max : v;
}

export function smoothstep(edge0: number, edge1: number, x: number): number {
  const t = clamp((x - edge0) / (edge1 - edge0), 0, 1);
  return t * t * (3 - 2 * t);
}

export function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * t;
}

/** Frame-rate independent exponential smoothing. */
export function damp(current: number, target: number, lambda: number, dt: number): number {
  return lerp(current, target, 1 - Math.exp(-lambda * dt));
}

/** Wraps angle difference into [-PI, PI] so turning across +/-PI never spins ~360 deg. */
export function wrapAngleDelta(current: number, target: number): number {
  let diff = ((target - current + Math.PI) % (Math.PI * 2)) - Math.PI;
  if (diff < -Math.PI) diff += Math.PI * 2;
  return diff;
}

/** Frame-rate independent shortest-angle yaw damping. */
export function dampAngle(current: number, target: number, lambda: number, dt: number): number {
  const diff = wrapAngleDelta(current, target);
  return current + diff * (1 - Math.exp(-lambda * dt));
}

/**
 * Projects 2D movement intent onto the camera's XZ forward/right basis.
 * Preserves analog joystick magnitude in [0, 1] while capping diagonal speed at 1.0.
 */
export function projectCameraRelativeXZ(
  intentX: number,
  intentZ: number,
  camForwardX: number,
  camForwardZ: number,
): { x: number; z: number; magnitude: number } {
  const len = Math.hypot(intentX, intentZ);
  if (len < 1e-4) {
    return { x: 0, z: 0, magnitude: 0 };
  }
  const scale = len > 1 ? 1 / len : 1;
  const fLen = Math.hypot(camForwardX, camForwardZ);
  const fx = fLen > 1e-5 ? camForwardX / fLen : 0;
  const fz = fLen > 1e-5 ? camForwardZ / fLen : -1;
  // Right = normalize(forward x worldUp(0,1,0)) = (-fz, fx)
  const rx = -fz;
  const rz = fx;
  const mx = intentX * scale;
  const mz = intentZ * scale;
  return {
    x: fx * mz + rx * mx,
    z: fz * mz + rz * mx,
    magnitude: Math.min(len, 1),
  };
}

/** Distance from point P(px, pz) to segment AB(ax, az)-(bx, bz). */
export function distToSegmentSq(
  px: number,
  pz: number,
  ax: number,
  az: number,
  bx: number,
  bz: number,
): number {
  const abx = bx - ax;
  const abz = bz - az;
  const apx = px - ax;
  const apz = pz - az;
  const abLenSq = abx * abx + abz * abz;
  if (abLenSq <= 1e-6) {
    return apx * apx + apz * apz;
  }
  const t = clamp((apx * abx + apz * abz) / abLenSq, 0, 1);
  const cx = ax + abx * t;
  const cz = az + abz * t;
  const dx = px - cx;
  const dz = pz - cz;
  return dx * dx + dz * dz;
}

export function distToPolyline(px: number, pz: number, points: ReadonlyArray<{ x: number; z: number }>): number {
  let bestSq = Infinity;
  for (let i = 0; i < points.length - 1; i++) {
    const dSq = distToSegmentSq(px, pz, points[i].x, points[i].z, points[i + 1].x, points[i + 1].z);
    if (dSq < bestSq) bestSq = dSq;
  }
  return Math.sqrt(bestSq);
}
