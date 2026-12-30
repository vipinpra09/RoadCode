import * as THREE from 'three';
import { SeededRng } from '../core/random';

function createCanvas(size = 256): [HTMLCanvasElement, CanvasRenderingContext2D] {
  const c = document.createElement('canvas');
  c.width = size;
  c.height = size;
  const ctx = c.getContext('2d')!;
  return [c, ctx];
}

/** Soft radial glow sprite for fireflies, pollen, lantern halos, and sparkles. */
export function createGlowSpriteTexture(): THREE.CanvasTexture {
  const [canvas, ctx] = createCanvas(128);
  const grad = ctx.createRadialGradient(64, 64, 1, 64, 64, 62);
  grad.addColorStop(0, 'rgba(255, 255, 255, 1)');
  grad.addColorStop(0.22, 'rgba(255, 250, 224, 0.85)');
  grad.addColorStop(0.55, 'rgba(255, 224, 156, 0.28)');
  grad.addColorStop(1, 'rgba(255, 255, 255, 0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 128, 128);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/** Billowing soft cloud-puff sprite for waterfall mist and chimney smoke. */
export function createMistPuffTexture(): THREE.CanvasTexture {
  const [canvas, ctx] = createCanvas(128);
  ctx.clearRect(0, 0, 128, 128);
  const lobes: Array<[number, number, number, number]> = [
    [64, 64, 48, 0.48],
    [48, 60, 34, 0.34],
    [82, 62, 32, 0.32],
    [64, 48, 30, 0.28],
    [60, 78, 32, 0.26],
  ];
  for (const [cx, cy, r, a] of lobes) {
    const grad = ctx.createRadialGradient(cx, cy, 2, cx, cy, r);
    grad.addColorStop(0, `rgba(244, 252, 255, ${a})`);
    grad.addColorStop(0.55, `rgba(220, 244, 248, ${a * 0.45})`);
    grad.addColorStop(1, 'rgba(220, 244, 248, 0)');
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.arc(cx, cy, r, 0, Math.PI * 2);
    ctx.fill();
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/** Delicate tapered blossom petal alpha sprite (replaces flat square petals). */
export function createSoftPetalTexture(): THREE.CanvasTexture {
  const [canvas, ctx] = createCanvas(128);
  ctx.clearRect(0, 0, 128, 128);
  ctx.save();
  ctx.translate(64, 64);
  ctx.rotate(-0.2);
  ctx.beginPath();
  ctx.moveTo(0, -48);
  ctx.bezierCurveTo(38, -28, 36, 26, 0, 48);
  ctx.bezierCurveTo(-18, 38, -32, 10, -24, -18);
  ctx.bezierCurveTo(-18, -34, -8, -42, 0, -48);
  ctx.closePath();
  const grad = ctx.createLinearGradient(0, -48, 0, 48);
  grad.addColorStop(0, 'rgba(255, 245, 248, 0.98)');
  grad.addColorStop(0.45, 'rgba(239, 168, 186, 0.96)');
  grad.addColorStop(1, 'rgba(217, 118, 148, 0.85)');
  ctx.fillStyle = grad;
  ctx.fill();
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.35)';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(0, -34);
  ctx.quadraticCurveTo(4, 0, 0, 38);
  ctx.stroke();
  ctx.restore();
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/** Soft drooping feathery bamboo leaf-spray cutout texture (graceful downward arches). */
export function createBambooLeafCardTexture(): THREE.CanvasTexture {
  const [canvas, ctx] = createCanvas(256);
  ctx.clearRect(0, 0, 256, 256);
  // Subtle branching horizontal twigs
  ctx.strokeStyle = '#3d6931';
  ctx.lineWidth = 4;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(128, 224);
  ctx.quadraticCurveTo(124, 150, 128, 72);
  ctx.moveTo(128, 124);
  ctx.quadraticCurveTo(78, 128, 42, 168);
  ctx.moveTo(128, 124);
  ctx.quadraticCurveTo(178, 128, 214, 168);
  ctx.stroke();

  const leaves: Array<[number, number, number, number, number, string]> = [
    [128, 102, -1.9, 108, 22, '#5a9b46'],
    [128, 102, 1.9, 108, 22, '#5a9b46'],
    [128, 108, -2.35, 114, 24, '#6dad53'],
    [128, 108, 2.35, 114, 24, '#6dad53'],
    [128, 118, -2.75, 108, 22, '#4f8f3e'],
    [128, 118, 2.75, 108, 22, '#4f8f3e'],
    [128, 86, -1.25, 102, 22, '#7bc25c'],
    [128, 86, 1.25, 102, 22, '#7bc25c'],
    [128, 74, -0.78, 88, 20, '#89cf6a'],
    [128, 74, 0.78, 88, 20, '#89cf6a'],
    [128, 66, -0.24, 72, 18, '#9cd879'],
    [128, 66, 0.24, 72, 18, '#91cf6e'],
    [92, 134, -2.55, 92, 20, '#65a84e'],
    [164, 134, 2.55, 92, 20, '#65a84e'],
  ];

  for (const [ox, oy, ang, len, wid, color] of leaves) {
    ctx.save();
    ctx.translate(ox, oy);
    ctx.rotate(ang);
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.bezierCurveTo(-wid, -len * 0.28, -wid * 0.78, -len * 0.76, 0, -len);
    ctx.bezierCurveTo(wid * 0.78, -len * 0.76, wid, -len * 0.28, 0, 0);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = 'rgba(222, 250, 186, 0.36)';
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.moveTo(0, -4);
    ctx.lineTo(0, -len * 0.85);
    ctx.stroke();
    ctx.restore();
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/** Soft feathered ground contact shadow decal (no hard grey disc). */
export function createContactShadowTexture(): THREE.CanvasTexture {
  const [canvas, ctx] = createCanvas(128);
  const grad = ctx.createRadialGradient(64, 64, 6, 64, 64, 60);
  grad.addColorStop(0, 'rgba(14, 30, 24, 0.55)');
  grad.addColorStop(0.45, 'rgba(14, 30, 24, 0.25)');
  grad.addColorStop(1, 'rgba(14, 30, 24, 0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 128, 128);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/** Warm stylized cedar wooden plank texture with knots, grain & beveled seams. */
export function createWoodTexture(): THREE.CanvasTexture {
  const [canvas, ctx] = createCanvas(256);
  const rng = new SeededRng(3091);
  ctx.fillStyle = '#8b603e';
  ctx.fillRect(0, 0, 256, 256);
  const plankCount = 6;
  const h = 256 / plankCount;
  for (let i = 0; i < plankCount; i++) {
    const shade = (i % 2 === 0 ? 11 : -8) + rng.range(-6, 6);
    const r = Math.round(142 + shade);
    const g = Math.round(97 + shade * 0.72);
    const b = Math.round(62 + shade * 0.52);
    ctx.fillStyle = `rgb(${r},${g},${b})`;
    ctx.fillRect(0, i * h + 1, 256, h - 2);

    // Subtle sunlit top bevel on each plank
    ctx.fillStyle = 'rgba(255, 226, 184, 0.14)';
    ctx.fillRect(0, i * h + 2, 256, 4);

    // Grain strokes
    ctx.strokeStyle = 'rgba(64, 36, 18, 0.2)';
    ctx.lineWidth = 1.4;
    for (let gIdx = 0; gIdx < 7; gIdx++) {
      const gy = i * h + 5 + gIdx * 5.6;
      ctx.beginPath();
      ctx.moveTo(0, gy);
      ctx.bezierCurveTo(85, gy + Math.sin(gIdx + i) * 3.2, 170, gy - Math.cos(gIdx + i) * 2.5, 256, gy);
      ctx.stroke();
    }
    // Occasional wood knot
    if (i % 2 === 0) {
      const kx = rng.range(48, 210);
      const ky = i * h + h * 0.5;
      ctx.fillStyle = 'rgba(72, 42, 22, 0.26)';
      ctx.beginPath();
      ctx.ellipse(kx, ky, 9, 4.2, 0.08, 0, Math.PI * 2);
      ctx.fill();
    }
    // Plank seam shadow
    ctx.fillStyle = 'rgba(42, 24, 12, 0.5)';
    ctx.fillRect(0, (i + 1) * h - 2, 256, 2.5);
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/** Stylized vertical tree bark with warm sunlit ridges & subtle lower moss hints. */
export function createBarkTexture(): THREE.CanvasTexture {
  const [canvas, ctx] = createCanvas(256);
  const rng = new SeededRng(9123);
  ctx.fillStyle = '#5c402c';
  ctx.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 64; i++) {
    const x = rng.range(0, 256);
    const w = rng.range(3, 12);
    const light = rng.chance(0.45);
    ctx.fillStyle = light ? 'rgba(138, 102, 72, 0.34)' : 'rgba(44, 28, 18, 0.38)';
    ctx.beginPath();
    ctx.moveTo(x, 0);
    ctx.quadraticCurveTo(x + rng.range(-6, 6), 128, x + rng.range(-3, 3), 256);
    ctx.lineWidth = w;
    ctx.strokeStyle = ctx.fillStyle;
    ctx.stroke();
  }
  // Subtle moss flecks
  ctx.fillStyle = 'rgba(72, 118, 72, 0.22)';
  for (let i = 0; i < 36; i++) {
    ctx.beginPath();
    ctx.ellipse(rng.range(0, 256), rng.range(160, 256), rng.range(5, 16), rng.range(4, 12), 0, 0, Math.PI * 2);
    ctx.fill();
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/** Overlapping warm cedar/terracotta roof shingle texture. */
export function createRoofShingleTexture(): THREE.CanvasTexture {
  const [canvas, ctx] = createCanvas(256);
  const rng = new SeededRng(5209);
  ctx.fillStyle = '#6f3a2a';
  ctx.fillRect(0, 0, 256, 256);
  const rows = 8;
  const cols = 6;
  const rh = 256 / rows;
  const cw = 256 / cols;
  for (let r = 0; r < rows; r++) {
    const offset = (r % 2) * cw * 0.5;
    for (let c = -1; c <= cols; c++) {
      const x = c * cw + offset;
      const y = r * rh;
      const tone = rng.range(-16, 18);
      ctx.fillStyle = `rgb(${Math.round(156 + tone)}, ${Math.round(78 + tone * 0.55)}, ${Math.round(58 + tone * 0.45)})`;
      ctx.beginPath();
      ctx.roundRect(x + 2, y + 1, cw - 3, rh - 2, [0, 0, 6, 6]);
      ctx.fill();
      // Subtle highlight edge
      ctx.fillStyle = 'rgba(255, 218, 178, 0.16)';
      ctx.fillRect(x + 4, y + 3, cw - 7, 4);
      // Drop shadow under shingle lip
      ctx.fillStyle = 'rgba(38, 16, 10, 0.36)';
      ctx.fillRect(x + 2, y + rh - 4, cw - 3, 4);
    }
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/** Stylized sculpted ashlar stone texture matching Sanctuary stone #8C94A0 with mortar AO and moss. */
export function createStoneTexture(): THREE.CanvasTexture {
  const [canvas, ctx] = createCanvas(256);
  const rng = new SeededRng(4417);
  ctx.fillStyle = '#5f6771';
  ctx.fillRect(0, 0, 256, 256);
  for (let row = 0; row < 8; row++) {
    const y = row * 32;
    const offset = row % 2 === 0 ? 0 : 28;
    for (let col = -1; col < 5; col++) {
      const x = col * 64 + offset;
      const tone = 132 + rng.range(-14, 18);
      ctx.fillStyle = `rgb(${Math.round(tone)}, ${Math.round(tone + 6)}, ${Math.round(tone + 13)})`;
      ctx.beginPath();
      ctx.roundRect(x + 2.5, y + 2.5, 59, 27, 5);
      ctx.fill();
      ctx.fillStyle = 'rgba(255, 255, 255, 0.12)';
      ctx.fillRect(x + 6, y + 5, 50, 4);
    }
  }
  // Soft painterly moss flecks
  for (let i = 0; i < 42; i++) {
    ctx.fillStyle = i % 2 === 0 ? 'rgba(66, 118, 72, 0.24)' : 'rgba(104, 148, 86, 0.18)';
    ctx.beginPath();
    ctx.ellipse(rng.range(0, 256), rng.range(0, 256), rng.range(4, 12), rng.range(3, 8), rng.range(0, 3), 0, Math.PI * 2);
    ctx.fill();
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/** Hand-painted sanctuary welcome sign texture at Entrance Garden. */
export function createWelcomeSignTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 256;
  const ctx = canvas.getContext('2d')!;
  const bg = ctx.createLinearGradient(0, 0, 0, 256);
  bg.addColorStop(0, '#5a3c26');
  bg.addColorStop(1, '#3e291b');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, 512, 256);

  // Subtle plank lines
  ctx.fillStyle = 'rgba(24, 14, 8, 0.28)';
  ctx.fillRect(0, 84, 512, 3);
  ctx.fillRect(0, 170, 512, 3);

  ctx.strokeStyle = '#d9b578';
  ctx.lineWidth = 8;
  ctx.strokeRect(14, 14, 484, 228);

  // Tiny leaf accents
  ctx.fillStyle = '#91b965';
  ctx.beginPath();
  ctx.ellipse(52, 52, 16, 8, -0.5, 0, Math.PI * 2);
  ctx.fill();
  ctx.beginPath();
  ctx.ellipse(460, 52, 16, 8, 0.5, 0, Math.PI * 2);
  ctx.fill();

  ctx.fillStyle = '#fff5de';
  ctx.font = 'bold 42px Georgia, serif';
  ctx.textAlign = 'center';
  ctx.fillText('ROADCODE GARDEN', 256, 88);

  ctx.fillStyle = '#a8e6b4';
  ctx.font = '600 24px sans-serif';
  ctx.fillText('Enchanted Bamboo Sanctuary · with Zuno', 256, 136);

  ctx.fillStyle = '#ffd89c';
  ctx.font = '600 20px sans-serif';
  ctx.fillText('← Waterfall   ·   Treehouse ↑   ·   Bamboo →', 256, 198);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/** Plush directional stylized fur texture for Zuno and wildlife coats. */
export function createSoftFurTexture(baseHex: string, tintHex: string, spotHex?: string): THREE.CanvasTexture {
  const [canvas, ctx] = createCanvas(256);
  const rng = new SeededRng(7331);
  ctx.fillStyle = baseHex;
  ctx.fillRect(0, 0, 256, 256);
  if (spotHex) {
    ctx.fillStyle = spotHex;
    for (let i = 0; i < 14; i++) {
      ctx.beginPath();
      ctx.ellipse(rng.range(0, 256), rng.range(0, 256), rng.range(10, 28), rng.range(7, 20), rng.range(0, Math.PI), 0, Math.PI * 2);
      ctx.fill();
    }
  }
  ctx.strokeStyle = tintHex;
  ctx.lineWidth = 2;
  ctx.lineCap = 'round';
  for (let i = 0; i < 320; i++) {
    const x = rng.range(0, 256);
    const y = rng.range(0, 256);
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.lineTo(x + rng.range(-3.2, 3.2), y + rng.range(6, 13));
    ctx.stroke();
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/** Woven emerald sanctuary rug texture for Zuno's personal home. */
export function createWovenRugTexture(): THREE.CanvasTexture {
  const [canvas, ctx] = createCanvas(256);
  ctx.fillStyle = '#25604d';
  ctx.fillRect(0, 0, 256, 256);
  const ring = (r: number, color: string, width: number) => {
    ctx.strokeStyle = color;
    ctx.lineWidth = width;
    ctx.beginPath();
    ctx.arc(128, 128, r, 0, Math.PI * 2);
    ctx.stroke();
  };
  ring(112, '#ffd89c', 8);
  ring(94, '#6dad53', 10);
  ring(68, '#183d32', 14);
  ring(42, '#efa8ba', 8);
  ctx.fillStyle = '#ffd89c';
  ctx.beginPath();
  ctx.arc(128, 128, 18, 0, Math.PI * 2);
  ctx.fill();
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/** Seamless painterly organic meadow microdetail texture (multiplies vertex biome colors). */
export function createGroundDetailTexture(seed: number): THREE.DataTexture {
  const size = 256;
  const rng = new SeededRng(seed + 183);
  const pixels = new Uint8Array(size * size * 4);
  const p1 = (2 * Math.PI) / size;
  for (let z = 0; z < size; z++) {
    for (let x = 0; x < size; x++) {
      const i = (z * size + x) * 4;
      // Seamless toroidal multi-frequency brushstroke variation
      const u = x * p1;
      const v = z * p1;
      const macro =
        Math.sin(u * 2 + 0.4) * Math.cos(v * 2 - 0.3) * 11 +
        Math.sin(u * 5 - v * 3) * 7 +
        Math.cos(u * 7 + v * 6) * 5;
      const bladeDapple =
        Math.sin(u * 19 + Math.sin(v * 11) * 1.3) * Math.cos(v * 23) * 6;
      const micro = rng.range(-8, 8);
      const value = Math.max(175, Math.min(255, Math.round(226 + macro + bladeDapple + micro)));
      pixels[i] = value;
      pixels[i + 1] = Math.min(255, value + 2);
      pixels[i + 2] = Math.max(168, value - 2);
      pixels[i + 3] = 255;
    }
  }
  const texture = new THREE.DataTexture(pixels, size, size);
  texture.wrapS = texture.wrapT = THREE.RepeatWrapping;
  texture.magFilter = THREE.LinearFilter;
  texture.minFilter = THREE.LinearMipmapLinearFilter;
  texture.generateMipmaps = true;
  texture.needsUpdate = true;
  return texture;
}
