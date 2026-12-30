import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';

/** Normalizes geometry attributes while PRESERVING smooth vertex normals. */
function normalizeForMerge(raw: THREE.BufferGeometry): THREE.BufferGeometry {
  if (!raw.getAttribute('normal')) raw.computeVertexNormals();
  const g = raw.index ? raw.toNonIndexed() : raw.clone();
  if (!g.getAttribute('uv')) {
    const count = g.getAttribute('position').count;
    g.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(count * 2), 2));
  }
  for (const name of Object.keys(g.attributes)) {
    if (name !== 'position' && name !== 'normal' && name !== 'uv') {
      g.deleteAttribute(name);
    }
  }
  raw.dispose();
  return g;
}

export function safeMerge(parts: THREE.BufferGeometry[]): THREE.BufferGeometry {
  const normalized = parts.map(normalizeForMerge);
  const merged = mergeGeometries(normalized, false);
  normalized.forEach((g) => g.dispose());
  if (!merged) {
    throw new Error('Failed to merge procedural geometries');
  }
  // Keep smooth vertex normals computed before toNonIndexed() — do NOT flatten!
  return merged;
}

/** Add top-to-bottom vertex AO gradient colors for lush grounded foliage depth. */
export function applyVerticalAOColors(
  geo: THREE.BufferGeometry,
  bottomHex: number,
  topHex: number,
  minY: number,
  maxY: number,
): THREE.BufferGeometry {
  const pos = geo.getAttribute('position') as THREE.BufferAttribute;
  const colors = new Float32Array(pos.count * 3);
  const cBot = new THREE.Color(bottomHex);
  const cTop = new THREE.Color(topHex);
  const cTmp = new THREE.Color();
  const span = Math.max(0.001, maxY - minY);
  for (let i = 0; i < pos.count; i++) {
    const t = Math.max(0, Math.min(1, (pos.getY(i) - minY) / span));
    // Softly brighten top edge while shading canopy underside
    cTmp.copy(cBot).lerp(cTop, t * t * (3 - 2 * t));
    colors[i * 3] = cTmp.r;
    colors[i * 3 + 1] = cTmp.g;
    colors[i * 3 + 2] = cTmp.b;
  }
  geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  return geo;
}

/** Softly displaced rounded foliage puff (never a smooth sphere or raw icosahedron). */
function buildOrganicLobe(
  radius: number,
  detail: number,
  seedOffset: number,
  scaleX: number,
  scaleY: number,
  scaleZ: number,
): THREE.BufferGeometry {
  const geo = new THREE.SphereGeometry(radius, detail, Math.max(6, Math.round(detail * 0.72)));
  const pos = geo.getAttribute('position') as THREE.BufferAttribute;
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const y = pos.getY(i);
    const z = pos.getZ(i);
    const bump =
      1 +
      0.14 * Math.sin(x * 2.7 + seedOffset) * Math.cos(z * 2.5 - seedOffset * 0.6) +
      0.08 * Math.sin(y * 3.4 + z * 1.9 + seedOffset * 1.4);
    const flatBottom = y < 0 ? 0.78 : 1.0;
    pos.setXYZ(i, x * bump * scaleX, y * bump * scaleY * flatBottom, z * bump * scaleZ);
  }
  geo.computeVertexNormals();
  return geo;
}

/** Branching tapered oak/blossom trunk with flared root buttresses & 3 curved limbs. */
export function buildBranchingTreeTrunkGeo(height = 3.5): THREE.BufferGeometry {
  const parts: THREE.BufferGeometry[] = [];
  const mainCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(0, -0.22, 0),
    new THREE.Vector3(0.08, height * 0.35, -0.05),
    new THREE.Vector3(-0.04, height * 0.72, 0.06),
    new THREE.Vector3(0.05, height * 1.0, 0),
  ]);
  parts.push(buildTaperedTube(mainCurve, 8, 7, 0.42, 0.16));

  // Root flares anchoring the trunk organically into the soil
  for (let r = 0; r < 4; r++) {
    const a = (r / 4) * Math.PI * 2 + 0.35;
    const rc = new THREE.CatmullRomCurve3([
      new THREE.Vector3(Math.cos(a) * 0.16, 0.62, Math.sin(a) * 0.16),
      new THREE.Vector3(Math.cos(a) * 0.45, 0.18, Math.sin(a) * 0.45),
      new THREE.Vector3(Math.cos(a) * 0.78, -0.18, Math.sin(a) * 0.78),
    ]);
    parts.push(buildTaperedTube(rc, 5, 5, 0.19, 0.07));
  }

  // Three spreading branches carrying canopy lobes
  const branches: Array<[number, number, number, number]> = [
    [0.2, 2.1, 1.15, 0.9],
    [-0.95, 2.35, -0.75, 1.1],
    [0.85, 2.6, -0.82, 0.95],
  ];
  for (const [bx, by, bz, tipLift] of branches) {
    const bc = new THREE.CatmullRomCurve3([
      new THREE.Vector3(0, by - 0.55, 0),
      new THREE.Vector3(bx * 0.55, by + 0.2, bz * 0.55),
      new THREE.Vector3(bx, by + tipLift, bz),
    ]);
    parts.push(buildTaperedTube(bc, 5, 5, 0.16, 0.065));
  }
  return safeMerge(parts);
}

/** Tapered smooth curved tube along a CatmullRomCurve3 (single closed manifold). */
export function buildTaperedTube(
  curve: THREE.CatmullRomCurve3,
  tubularSegments: number,
  radialSegments: number,
  radiusStart: number,
  radiusEnd: number,
): THREE.BufferGeometry {
  const frames = curve.computeFrenetFrames(tubularSegments, false);
  const positions: number[] = [];
  const uvs: number[] = [];
  const indices: number[] = [];
  const p = new THREE.Vector3();
  const n = new THREE.Vector3();

  for (let i = 0; i <= tubularSegments; i++) {
    const t = i / tubularSegments;
    curve.getPointAt(t, p);
    const radius = radiusStart + (radiusEnd - radiusStart) * t;
    const N = frames.normals[i];
    const B = frames.binormals[i];
    for (let j = 0; j <= radialSegments; j++) {
      const v = (j / radialSegments) * Math.PI * 2;
      const sin = Math.sin(v);
      const cos = -Math.cos(v);
      n.x = cos * N.x + sin * B.x;
      n.y = cos * N.y + sin * B.y;
      n.z = cos * N.z + sin * B.z;
      n.normalize();
      positions.push(p.x + radius * n.x, p.y + radius * n.y, p.z + radius * n.z);
      uvs.push(j / radialSegments, t * 2);
    }
  }

  const stride = radialSegments + 1;
  for (let i = 0; i < tubularSegments; i++) {
    for (let j = 0; j < radialSegments; j++) {
      const a = i * stride + j;
      const b = (i + 1) * stride + j;
      const c = (i + 1) * stride + (j + 1);
      const d = i * stride + (j + 1);
      indices.push(a, b, d, b, c, d);
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

/** Multi-lobe irregular painterly deciduous/blossom canopy with smooth vertex AO colors. */
export function buildLayeredCanopyGeo(detail = 8): THREE.BufferGeometry {
  const parts: THREE.BufferGeometry[] = [];
  const specs: Array<[number, number, number, number, number, number, number, number]> = [
    [0, 4.35, 0, 1.55, 1.05, 1.12, 1.05, 1.3],
    [1.15, 3.75, 0.72, 1.15, 1.08, 0.92, 1.02, 2.7],
    [-1.18, 3.85, -0.58, 1.18, 1.05, 0.95, 1.0, 4.1],
    [0.58, 3.9, -1.05, 1.08, 1.04, 0.9, 1.08, 5.4],
    [-0.52, 4.65, 0.65, 1.02, 1.1, 0.88, 0.98, 6.9],
  ];
  for (const [x, y, z, r, sx, sy, sz, sd] of specs) {
    const g = buildOrganicLobe(r, detail, sd, sx, sy, sz);
    g.translate(x, y, z);
    parts.push(g);
  }
  const merged = safeMerge(parts);
  return applyVerticalAOColors(merged, 0x73847f, 0xffffff, 2.6, 5.6);
}

/** Layered tiered conifer/alpine pine canopy (Misty Mountains silhouette). */
export function buildPineCanopyGeo(): THREE.BufferGeometry {
  const parts: THREE.BufferGeometry[] = [];
  const tiers: Array<[number, number, number]> = [
    [1.95, 2.2, 2.55],
    [1.52, 1.95, 3.75],
    [1.12, 1.75, 4.85],
    [0.68, 1.45, 5.75],
  ];
  tiers.forEach(([r, h, y], idx) => {
    const cone = new THREE.ConeGeometry(r, h, 8, 2);
    const pos = cone.getAttribute('position') as THREE.BufferAttribute;
    for (let i = 0; i < pos.count; i++) {
      const py = pos.getY(i);
      const px = pos.getX(i);
      const pz = pos.getZ(i);
      const ang = Math.atan2(pz, px);
      const scallop = py < 0 ? 1 + 0.16 * Math.sin(ang * 5 + idx * 1.3) : 1;
      pos.setXYZ(i, px * scallop, py - Math.abs(Math.sin(ang * 4)) * (py < 0 ? 0.14 : 0), pz * scallop);
    }
    cone.translate(0, y, 0);
    parts.push(cone);
  });
  const merged = safeMerge(parts);
  return applyVerticalAOColors(merged, 0x62736d, 0xf2faf4, 1.4, 6.4);
}

/** Wild Savannah flat-topped umbrella Acacia trunk & layered canopy. */
export function buildAcaciaTrunkGeo(): THREE.BufferGeometry {
  const parts: THREE.BufferGeometry[] = [];
  const main = new THREE.CatmullRomCurve3([
    new THREE.Vector3(0, -0.2, 0),
    new THREE.Vector3(0.22, 1.5, 0.08),
    new THREE.Vector3(-0.08, 3.1, -0.05),
    new THREE.Vector3(0, 3.9, 0),
  ]);
  parts.push(buildTaperedTube(main, 7, 6, 0.34, 0.16));
  const limbs: Array<[number, number]> = [
    [1.65, 0.6], [-1.7, -0.45], [0.25, -1.6], [-0.4, 1.45],
  ];
  for (const [lx, lz] of limbs) {
    const c = new THREE.CatmullRomCurve3([
      new THREE.Vector3(0, 2.75, 0),
      new THREE.Vector3(lx * 0.55, 3.55, lz * 0.55),
      new THREE.Vector3(lx, 4.15, lz),
    ]);
    parts.push(buildTaperedTube(c, 4, 5, 0.14, 0.06));
  }
  return safeMerge(parts);
}

export function buildAcaciaCanopyGeo(): THREE.BufferGeometry {
  const parts: THREE.BufferGeometry[] = [];
  const pads: Array<[number, number, number, number, number]> = [
    [0, 4.35, 0, 2.6, 0.58],
    [1.65, 4.15, 0.62, 1.85, 0.45],
    [-1.7, 4.18, -0.48, 1.9, 0.46],
    [0.2, 4.25, -1.52, 1.65, 0.42],
    [-0.35, 4.1, 1.38, 1.55, 0.4],
  ];
  pads.forEach(([x, y, z, r, h], idx) => {
    const lobe = buildOrganicLobe(r, 9, idx * 2.1, 1.0, h / r, 0.92);
    lobe.translate(x, y, z);
    parts.push(lobe);
  });
  const merged = safeMerge(parts);
  return applyVerticalAOColors(merged, 0x82765c, 0xffffff, 3.6, 4.9);
}

/** Curved tropical coconut palm trunk + arched radiating fronds (Hidden Islands). */
export function buildPalmTrunkGeo(): THREE.BufferGeometry {
  const curve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(0, -0.2, 0),
    new THREE.Vector3(0.45, 1.8, 0.15),
    new THREE.Vector3(1.1, 3.7, 0.25),
    new THREE.Vector3(1.42, 5.2, 0.1),
  ]);
  return buildTaperedTube(curve, 10, 6, 0.3, 0.13);
}

export function buildPalmCrownGeo(): THREE.BufferGeometry {
  const parts: THREE.BufferGeometry[] = [];
  const origin = new THREE.Vector3(1.42, 5.18, 0.1);
  const fronds = 7;
  for (let i = 0; i < fronds; i++) {
    const ang = (i / fronds) * Math.PI * 2 + (i % 2) * 0.15;
    const len = 2.6 + (i % 2) * 0.45;
    const droop = i % 2 === 0 ? 1.15 : 0.72;
    const fGeo = new THREE.PlaneGeometry(0.75, len, 2, 5);
    fGeo.rotateX(-Math.PI / 2);
    fGeo.translate(0, 0, len * 0.5);
    const pos = fGeo.getAttribute('position') as THREE.BufferAttribute;
    for (let k = 0; k < pos.count; k++) {
      const z = pos.getZ(k);
      const t = z / len;
      const arch = Math.sin(t * Math.PI * 0.72) * 0.9 - t * t * droop;
      const taper = Math.sin(Math.min(1, t * 1.15) * Math.PI);
      const x = pos.getX(k) * (0.28 + taper * 0.92);
      const fold = -Math.abs(x) * 0.22;
      pos.setXYZ(k, x, arch + fold, z);
    }
    fGeo.rotateY(ang);
    fGeo.translate(origin.x, origin.y, origin.z);
    parts.push(fGeo);
  }
  const merged = safeMerge(parts);
  return applyVerticalAOColors(merged, 0x6f9468, 0xf2ffd9, 4.0, 6.2);
}

/** Tapered curved bamboo culm with built-in raised node ridges (1 geometry, zero torus draw call!). */
export function buildCurvedBambooCulmGeo(): THREE.BufferGeometry {
  const segsY = 18;
  const radSegs = 7;
  const positions: number[] = [];
  const uvs: number[] = [];
  const indices: number[] = [];
  const colors: number[] = [];
  const cNode = new THREE.Color('#c8de8e');
  const cStalk = new THREE.Color('#ffffff');
  const cRoot = new THREE.Color('#809c6a');
  const cTmp = new THREE.Color();

  for (let i = 0; i <= segsY; i++) {
    const t = Math.max(0, Math.min(1, i / segsY));
    const curveX = Math.pow(t, 1.8) * 0.38;
    const curveZ = Math.sin(t * 2.2) * 0.06;
    const baseR = 0.135 * (1 - t * 0.42);
    // Built-in culm nodes at 4 evenly spaced heights
    const nodePhase = (t * 5) % 1;
    const isNode = i > 0 && i < segsY && (nodePhase < 0.09 || nodePhase > 0.91);
    const r = baseR * (isNode ? 1.16 : 1.0);

    cTmp.copy(cRoot).lerp(cStalk, Math.min(1, t * 2.4));
    if (isNode) cTmp.lerp(cNode, 0.58);

    for (let j = 0; j <= radSegs; j++) {
      const a = (j / radSegs) * Math.PI * 2;
      positions.push(curveX + Math.cos(a) * r, t, curveZ + Math.sin(a) * r);
      uvs.push(j / radSegs, t * 4);
      colors.push(cTmp.r, cTmp.g, cTmp.b);
    }
  }
  const stride = radSegs + 1;
  for (let i = 0; i < segsY; i++) {
    for (let j = 0; j < radSegs; j++) {
      const a = i * stride + j;
      const b = (i + 1) * stride + j;
      const c = (i + 1) * stride + (j + 1);
      const d = i * stride + (j + 1);
      indices.push(a, d, b, b, d, c);
    }
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

/** Crossed drooping leaf-fan cluster for feathered bamboo foliage (alpha-tested card). */
export function buildBambooSprigClusterGeo(): THREE.BufferGeometry {
  const parts: THREE.BufferGeometry[] = [];
  for (let i = 0; i < 3; i++) {
    const plane = new THREE.PlaneGeometry(1.95, 1.55, 2, 2);
    plane.translate(0, 0.42, 0);
    const pos = plane.getAttribute('position') as THREE.BufferAttribute;
    for (let k = 0; k < pos.count; k++) {
      const x = pos.getX(k);
      const y = pos.getY(k);
      pos.setZ(k, pos.getZ(k) - (x * x * 0.22 + Math.max(0, y - 0.3) * 0.28));
    }
    plane.computeVertexNormals();
    plane.rotateX(0.42);
    plane.rotateY((i / 3) * Math.PI * 2 + 0.2);
    parts.push(plane);
  }
  return safeMerge(parts);
}

/** Lush multi-blade curved grass tuft (3 radiating arched blades, NaN-safe!). */
export function buildGrassTuftGeo(): THREE.BufferGeometry {
  const parts: THREE.BufferGeometry[] = [];
  const specs: Array<[number, number, number, number, number]> = [
    [0, 0.56, 0.145, 0.2, 0],
    [-0.1, 0.46, 0.13, -0.24, 2.05],
    [0.1, 0.5, 0.135, 0.22, 4.12],
  ];
  for (const [ox, h, w, lean, rotY] of specs) {
    const g = new THREE.PlaneGeometry(w, h, 1, 2);
    g.translate(0, h * 0.5, 0);
    const pos = g.getAttribute('position') as THREE.BufferAttribute;
    for (let i = 0; i < pos.count; i++) {
      const py = pos.getY(i);
      const t = Math.max(0, Math.min(1, py / h));
      const taper = 1 - Math.pow(t, 1.35);
      pos.setX(i, pos.getX(i) * taper);
      pos.setZ(i, t * t * lean);
    }
    g.computeVertexNormals();
    g.rotateY(rotY);
    g.translate(ox * 0.4, 0, ox * 0.2);
    parts.push(g);
  }
  return safeMerge(parts);
}

/** Radial fern frond rosette for lush forest understory & waterfall cliffs. */
export function buildFernRosetteGeo(): THREE.BufferGeometry {
  const parts: THREE.BufferGeometry[] = [];
  const fronds = 6;
  for (let i = 0; i < fronds; i++) {
    const len = 0.72 + (i % 2) * 0.18;
    const g = new THREE.PlaneGeometry(0.28, len, 1, 4);
    g.rotateX(-Math.PI / 2);
    g.translate(0, 0, len * 0.5);
    const pos = g.getAttribute('position') as THREE.BufferAttribute;
    for (let k = 0; k < pos.count; k++) {
      const z = pos.getZ(k);
      const t = z / len;
      const arch = Math.sin(t * Math.PI * 0.85) * 0.34 - t * t * 0.12;
      const wid = Math.sin(Math.min(1, t * 1.15) * Math.PI) * 1.15;
      pos.setXYZ(k, pos.getX(k) * wid, arch, z);
    }
    g.rotateY((i / fronds) * Math.PI * 2 + (i % 2) * 0.22);
    parts.push(g);
  }
  const merged = safeMerge(parts);
  return applyVerticalAOColors(merged, 0x4b7049, 0xd8f5a8, -0.05, 0.42);
}

/** Sculpted mossy boulder with smooth normals, flattened base & moss vertex colors (detail 1 = 4x fewer tris). */
export function buildSculptedRockGeo(seedOffset = 0, mossy = true): THREE.BufferGeometry {
  const geo = new THREE.IcosahedronGeometry(0.9, 1);
  const pos = geo.getAttribute('position') as THREE.BufferAttribute;
  for (let i = 0; i < pos.count; i++) {
    let x = pos.getX(i);
    let y = pos.getY(i);
    let z = pos.getZ(i);
    const strata = 0.08 * Math.sin(y * 5.2 + seedOffset);
    const ridge = 0.15 * Math.sin(x * 2.8 + seedOffset) * Math.cos(z * 2.4 - seedOffset);
    const scale = 1 + strata + ridge;
    x *= scale;
    z *= scale;
    y = y < -0.25 ? -0.25 + (y + 0.25) * 0.28 : y * (0.82 + ridge * 0.4);
    pos.setXYZ(i, x, y, z);
  }
  geo.computeVertexNormals();
  const norm = geo.getAttribute('normal') as THREE.BufferAttribute;
  const colors = new Float32Array(pos.count * 3);
  const cStone = new THREE.Color('#8c94a0');
  const cDark = new THREE.Color('#5a626c');
  const cMoss = new THREE.Color('#56854d');
  const cTmp = new THREE.Color();
  for (let i = 0; i < pos.count; i++) {
    const ny = norm.getY(i);
    const py = pos.getY(i);
    cTmp.copy(cDark).lerp(cStone, Math.max(0, Math.min(1, (py + 0.35) / 1.1)));
    if (mossy && ny > 0.56) {
      cTmp.lerp(cMoss, Math.min(1, (ny - 0.56) * 2.4) * 0.78);
    }
    colors[i * 3] = cTmp.r;
    colors[i * 3 + 1] = cTmp.g;
    colors[i * 3 + 2] = cTmp.b;
  }
  geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  return geo;
}

/** Layered rounded shrub bush geometry for path framing & clearings. */
export function buildShrubGeo(): THREE.BufferGeometry {
  const parts: THREE.BufferGeometry[] = [];
  const specs: Array<[number, number, number, number, number]> = [
    [0, 0.42, 0, 0.62, 1.0],
    [0.42, 0.3, 0.2, 0.44, 2.3],
    [-0.38, 0.32, -0.22, 0.46, 3.8],
    [0.12, 0.34, -0.36, 0.4, 5.1],
  ];
  for (const [x, y, z, r, sd] of specs) {
    const l = buildOrganicLobe(r, 6, sd, 1.08, 0.78, 1.02);
    l.translate(x, y, z);
    parts.push(l);
  }
  const merged = safeMerge(parts);
  return applyVerticalAOColors(merged, 0x5c7566, 0xffffff, 0.0, 0.92);
}

/** Clustered Enchanted Forest bioluminescent mushroom trio with smooth caps & cream stems. */
export function buildMushroomGeo(): THREE.BufferGeometry {
  const parts: THREE.BufferGeometry[] = [];
  const specs: Array<[number, number, number, number, number]> = [
    [0, 0, 0, 0.46, 0.3],
    [0.24, 0, 0.14, 0.3, 0.2],
    [-0.2, 0, -0.1, 0.24, 0.16],
  ];
  for (const [ox, oy, oz, h, r] of specs) {
    const stem = new THREE.CylinderGeometry(r * 0.2, r * 0.3, h, 6);
    stem.translate(ox, oy + h * 0.5, oz);
    const cap = new THREE.SphereGeometry(r, 10, 6, 0, Math.PI * 2, 0, Math.PI * 0.58);
    cap.scale(1.1, 0.64, 1.1);
    cap.translate(ox, oy + h * 0.92, oz);
    parts.push(stem, cap);
  }
  const merged = safeMerge(parts);
  return applyVerticalAOColors(merged, 0x2c4b52, 0xffffff, 0.05, 0.46);
}

/** Soft 3-cluster blossom crown for Grand Flower Valley arch & flowering trees. */
export function buildBlossomClusterGeo(): THREE.BufferGeometry {
  const parts: THREE.BufferGeometry[] = [];
  const offsets: Array<[number, number, number, number]> = [
    [0, 0, 0, 0.52],
    [0.42, 0.12, 0.18, 0.38],
    [-0.38, 0.08, -0.15, 0.42],
    [0.1, 0.28, -0.2, 0.32],
  ];
  offsets.forEach(([x, y, z, r], i) => {
    const l = buildOrganicLobe(r, 8, i * 1.9, 1.15, 0.74, 0.96);
    l.translate(x, y, z);
    parts.push(l);
  });
  const merged = safeMerge(parts);
  return applyVerticalAOColors(merged, 0xc77d94, 0xfff0f5, -0.3, 0.6);
}
