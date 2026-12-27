import * as THREE from 'three';
import { SeededRng } from '../core/random';

function createCanvas(size = 256): [HTMLCanvasElement, CanvasRenderingContext2D] {
  const c = document.createElement('canvas');
  c.width = size;
  c.height = size;
  const ctx = c.getContext('2d')!;
  return [c, ctx];
}

/** Soft radial glow sprite for fireflies, pollen, splash mist, and Zuno hearts/sparkles. */
export function createGlowSpriteTexture(): THREE.CanvasTexture {
  const [canvas, ctx] = createCanvas(128);
  const grad = ctx.createRadialGradient(64, 64, 2, 64, 64, 62);
  grad.addColorStop(0, 'rgba(255, 255, 255, 1)');
  grad.addColorStop(0.28, 'rgba(255, 255, 235, 0.85)');
  grad.addColorStop(0.65, 'rgba(255, 240, 175, 0.25)');
  grad.addColorStop(1, 'rgba(255, 255, 255, 0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 128, 128);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/** Stylized wooden plank texture for bridge, cabin, and treehouse. */
export function createWoodTexture(): THREE.CanvasTexture {
  const [canvas, ctx] = createCanvas(256);
  ctx.fillStyle = '#8b5e3c';
  ctx.fillRect(0, 0, 256, 256);
  const plankCount = 6;
  const h = 256 / plankCount;
  for (let i = 0; i < plankCount; i++) {
    const shade = (i % 2 === 0 ? 10 : -8) + Math.sin(i * 2.1) * 7;
    ctx.fillStyle = `rgb(${139 + shade}, ${94 + shade * 0.7}, ${60 + shade * 0.5})`;
    ctx.fillRect(0, i * h + 1, 256, h - 2);
    // subtle grain lines
    ctx.strokeStyle = 'rgba(60, 35, 18, 0.2)';
    ctx.lineWidth = 1.5;
    for (let g = 0; g < 6; g++) {
      const gy = i * h + 6 + g * 6;
      ctx.beginPath();
      ctx.moveTo(0, gy);
      ctx.bezierCurveTo(85, gy + Math.sin(g + i) * 3, 170, gy - Math.cos(g) * 3, 256, gy);
      ctx.stroke();
    }
    // plank seam
    ctx.fillStyle = 'rgba(48, 28, 14, 0.45)';
    ctx.fillRect(0, (i + 1) * h - 2, 256, 2);
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/** Stylized soft stone texture for fountain, arch, and secret gate. */
export function createStoneTexture(): THREE.CanvasTexture {
  const [canvas, ctx] = createCanvas(256);
  ctx.fillStyle = '#9aa1a8';
  ctx.fillRect(0, 0, 256, 256);
  for (let row = 0; row < 8; row++) {
    const y = row * 32;
    const offset = row % 2 === 0 ? 0 : 24;
    for (let col = -1; col < 5; col++) {
      const x = col * 64 + offset;
      const tone = 148 + ((row * 17 + col * 29) % 24);
      ctx.fillStyle = `rgb(${tone}, ${tone + 3}, ${tone + 7})`;
      ctx.fillRect(x + 2, y + 2, 60, 28);
    }
  }
  // Subtle moss flecks
  ctx.fillStyle = 'rgba(84, 128, 76, 0.16)';
  for (let i = 0; i < 40; i++) {
    const mx = (i * 53) % 256;
    const my = (i * 97) % 256;
    ctx.beginPath();
    ctx.arc(mx, my, 4 + (i % 5), 0, Math.PI * 2);
    ctx.fill();
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/** Hand-painted wooden welcome sign texture at Entrance Garden. */
export function createWelcomeSignTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 256;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = '#6c472c';
  ctx.fillRect(0, 0, 512, 256);
  ctx.strokeStyle = '#d4a36a';
  ctx.lineWidth = 10;
  ctx.strokeRect(12, 12, 488, 232);

  ctx.fillStyle = '#fff5e1';
  ctx.font = 'bold 40px sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('ROADCODE GARDEN', 256, 86);

  ctx.fillStyle = '#a7f3d0';
  ctx.font = '600 24px sans-serif';
  ctx.fillText('Explore with Zuno!', 256, 134);

  ctx.fillStyle = '#fde68a';
  ctx.font = '20px sans-serif';
  ctx.fillText('← Waterfall   ·   Treehouse ↑   ·   Bamboo →', 256, 192);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/** Subtle stylized fur grain bump/roughness variation for Zuno's coat. */
export function createSoftFurTexture(baseHex: string, tintHex: string): THREE.CanvasTexture {
  const [canvas, ctx] = createCanvas(256);
  ctx.fillStyle = baseHex;
  ctx.fillRect(0, 0, 256, 256);
  ctx.strokeStyle = tintHex;
  ctx.lineWidth = 2;
  for (let i = 0; i < 240; i++) {
    const x = (i * 47) % 256;
    const y = (i * 83) % 256;
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.lineTo(x + ((i % 3) - 1) * 2.5, y + 7 + (i % 5));
    ctx.stroke();
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/** Small, tileable greyscale microdetail multiplies biome vertex colours. */
export function createGroundDetailTexture(seed: number): THREE.DataTexture {
  const size = 128;
  const rng = new SeededRng(seed + 183);
  const pixels = new Uint8Array(size * size * 4);
  for (let z = 0; z < size; z++) {
    for (let x = 0; x < size; x++) {
      const i = (z * size + x) * 4;
      const broad = Math.sin(x * Math.PI / 16) * Math.cos(z * Math.PI / 16);
      const value = Math.round(223 + broad * 10 + rng.range(-19, 19));
      pixels[i] = pixels[i + 1] = pixels[i + 2] = value;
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
