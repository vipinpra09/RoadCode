/**
 * Uniform spatial hash grid for 2D swept circle collision & AI obstacle avoidance.
 * Zero per-frame heap allocations using monotonic query stamps (physics-collision skill).
 */
export interface CircleCollider {
  id: number;
  x: number;
  z: number;
  radius: number;
  tag: 'tree' | 'bamboo' | 'rock' | 'building' | 'fountain' | 'gate' | 'boundary';
  enabled: boolean;
  queryStamp: number;
}

export class SpatialCircleGrid {
  private readonly cells = new Map<number, CircleCollider[]>();
  private readonly all: CircleCollider[] = [];
  private stamp = 0;
  private nextId = 1;
  private readonly queryScratch: CircleCollider[] = [];

  constructor(private readonly cellSize = 4) {}

  private key(cx: number, cz: number): number {
    // Pack integer cell coords into a unique safe JS number
    return (cx + 2048) * 4096 + (cz + 2048);
  }

  add(
    x: number,
    z: number,
    radius: number,
    tag: CircleCollider['tag'] = 'tree',
  ): CircleCollider {
    const col: CircleCollider = {
      id: this.nextId++,
      x,
      z,
      radius,
      tag,
      enabled: true,
      queryStamp: 0,
    };
    this.all.push(col);
    const x0 = Math.floor((x - radius) / this.cellSize);
    const x1 = Math.floor((x + radius) / this.cellSize);
    const z0 = Math.floor((z - radius) / this.cellSize);
    const z1 = Math.floor((z + radius) / this.cellSize);
    for (let cz = z0; cz <= z1; cz++) {
      for (let cx = x0; cx <= x1; cx++) {
        const k = this.key(cx, cz);
        let list = this.cells.get(k);
        if (!list) {
          list = [];
          this.cells.set(k, list);
        }
        list.push(col);
      }
    }
    return col;
  }

  setTagEnabled(tag: CircleCollider['tag'], enabled: boolean): void {
    for (let i = 0; i < this.all.length; i++) {
      if (this.all[i].tag === tag) {
        this.all[i].enabled = enabled;
      }
    }
  }

  getAll(): readonly CircleCollider[] {
    return this.all;
  }

  query(minX: number, minZ: number, maxX: number, maxZ: number, out = this.queryScratch): CircleCollider[] {
    out.length = 0;
    this.stamp++;
    const x0 = Math.floor(minX / this.cellSize);
    const x1 = Math.floor(maxX / this.cellSize);
    const z0 = Math.floor(minZ / this.cellSize);
    const z1 = Math.floor(maxZ / this.cellSize);
    for (let cz = z0; cz <= z1; cz++) {
      for (let cx = x0; cx <= x1; cx++) {
        const list = this.cells.get(this.key(cx, cz));
        if (!list) continue;
        for (let i = 0; i < list.length; i++) {
          const c = list[i];
          if (c.enabled && c.queryStamp !== this.stamp) {
            c.queryStamp = this.stamp;
            out.push(c);
          }
        }
      }
    }
    return out;
  }

  /**
   * Resolves horizontal circle movement (dx, dz) against nearby solid footprints
   * with iterative wall sliding & depenetration so diagonal contacts glide smoothly.
   */
  resolveMove(
    x: number,
    z: number,
    dx: number,
    dz: number,
    radius: number,
  ): { x: number; z: number; collided: boolean } {
    let nx = x + dx;
    let nz = z + dz;
    let collided = false;

    const pad = radius + 0.5;
    const candidates = this.query(
      Math.min(x, nx) - pad,
      Math.min(z, nz) - pad,
      Math.max(x, nx) + pad,
      Math.max(z, nz) + pad,
    );

    const iterations = 3;
    for (let iter = 0; iter < iterations; iter++) {
      let pushed = false;
      for (let i = 0; i < candidates.length; i++) {
        const c = candidates[i];
        const minDist = radius + c.radius;
        const ox = nx - c.x;
        const oz = nz - c.z;
        const distSq = ox * ox + oz * oz;
        if (distSq < minDist * minDist) {
          collided = true;
          pushed = true;
          const dist = Math.sqrt(distSq);
          if (dist > 1e-5) {
            const overlap = minDist - dist;
            nx += (ox / dist) * overlap;
            nz += (oz / dist) * overlap;
          } else {
            nx += minDist;
          }
        }
      }
      if (!pushed) break;
    }

    return { x: nx, z: nz, collided };
  }

  /**
   * Computes a smooth steering avoidance vector for Zuno so the panda gracefully
   * curves around trees, rocks, buildings, and the fountain without getting stuck.
   */
  computeAvoidanceSteering(
    x: number,
    z: number,
    radius: number,
    lookAhead = 2.6,
  ): { ax: number; az: number } {
    const r = radius + lookAhead;
    const candidates = this.query(x - r, z - r, x + r, z + r);
    let ax = 0;
    let az = 0;
    for (let i = 0; i < candidates.length; i++) {
      const c = candidates[i];
      const safeDist = radius + c.radius + 1.15;
      const dx = x - c.x;
      const dz = z - c.z;
      const dSq = dx * dx + dz * dz;
      if (dSq > 1e-5 && dSq < safeDist * safeDist) {
        const d = Math.sqrt(dSq);
        const weight = (safeDist - d) / safeDist;
        ax += (dx / d) * weight * weight * 3.0;
        az += (dz / d) * weight * weight * 3.0;
      }
    }
    return { ax, az };
  }
}
