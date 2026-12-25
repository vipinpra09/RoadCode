import * as THREE from 'three';

function makeCanvas(width: number, height: number): [HTMLCanvasElement, CanvasRenderingContext2D] {
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    throw new Error('Could not create 2D canvas for procedural texture');
  }
  return [canvas, ctx];
}

export interface ProceduralTextureSet {
  stonePath: THREE.CanvasTexture;
  bambooBark: THREE.CanvasTexture;
  woodBridge: THREE.CanvasTexture;
  mossRock: THREE.CanvasTexture;
  water: THREE.CanvasTexture;
  dispose: () => void;
}

/**
 * Generates lightweight procedural PBR textures on offscreen canvases (zero image downloads).
 */
export function createProceduralTextures(): ProceduralTextureSet {
  // 1. Ancient mossy flagstone path
  const [stoneCanvas, sCtx] = makeCanvas(256, 256);
  sCtx.fillStyle = '#8b7355';
  sCtx.fillRect(0, 0, 256, 256);

  // Subtle earth grain
  for (let i = 0; i < 650; i++) {
    const x = Math.random() * 256;
    const y = Math.random() * 256;
    const r = 1 + Math.random() * 3;
    sCtx.fillStyle =
      Math.random() > 0.5 ? 'rgba(255,245,220,0.08)' : 'rgba(40,28,16,0.12)';
    sCtx.fillRect(x, y, r, r);
  }

  // Flagstone grid with slight bevels
  const rows = 4;
  const cols = 3;
  const cellW = 256 / cols;
  const cellH = 256 / rows;
  for (let r = 0; r < rows; r++) {
    const offsetX = r % 2 === 0 ? 0 : cellW * 0.5;
    for (let c = -1; c <= cols; c++) {
      const x = c * cellW + offsetX + 3;
      const y = r * cellH + 3;
      const shade = 138 + Math.floor((Math.sin(r * 7 + c * 13) * 0.5 + 0.5) * 32);
      sCtx.fillStyle = `rgb(${shade}, ${shade - 14}, ${shade - 32})`;
      sCtx.fillRect(x, y, cellW - 6, cellH - 6);
      // Top highlight lip
      sCtx.fillStyle = 'rgba(255,250,235,0.18)';
      sCtx.fillRect(x, y, cellW - 6, 4);
      // Bottom shadow lip
      sCtx.fillStyle = 'rgba(20,16,12,0.22)';
      sCtx.fillRect(x, y + cellH - 10, cellW - 6, 4);
    }
  }
  // Moss along outer edges
  sCtx.fillStyle = 'rgba(34, 139, 64, 0.42)';
  for (let i = 0; i < 24; i++) {
    sCtx.beginPath();
    sCtx.arc(Math.random() > 0.5 ? Math.random() * 24 : 232 + Math.random() * 24, Math.random() * 256, 6 + Math.random() * 12, 0, Math.PI * 2);
    sCtx.fill();
  }
  const stonePath = new THREE.CanvasTexture(stoneCanvas);
  stonePath.wrapS = THREE.RepeatWrapping;
  stonePath.wrapT = THREE.RepeatWrapping;
  stonePath.repeat.set(1, 3);
  stonePath.colorSpace = THREE.SRGBColorSpace;

  // 2. Fibrous bamboo bark with node rings
  const [barkCanvas, bCtx] = makeCanvas(128, 256);
  const bGrad = bCtx.createLinearGradient(0, 0, 128, 0);
  bGrad.addColorStop(0, '#14532d');
  bGrad.addColorStop(0.35, '#4ade80');
  bGrad.addColorStop(0.7, '#16a34a');
  bGrad.addColorStop(1, '#0f3d21');
  bCtx.fillStyle = bGrad;
  bCtx.fillRect(0, 0, 128, 256);

  for (let i = 0; i < 120; i++) {
    bCtx.fillStyle = Math.random() > 0.5 ? 'rgba(255,255,255,0.08)' : 'rgba(5,46,22,0.12)';
    bCtx.fillRect(Math.random() * 128, 0, 1 + Math.random() * 2, 256);
  }
  // Horizontal node rings
  for (const ny of [64, 128, 192]) {
    bCtx.fillStyle = '#0a2e18';
    bCtx.fillRect(0, ny - 3, 128, 6);
    bCtx.fillStyle = 'rgba(220,252,231,0.45)';
    bCtx.fillRect(0, ny + 3, 128, 3);
  }
  const bambooBark = new THREE.CanvasTexture(barkCanvas);
  bambooBark.wrapS = THREE.RepeatWrapping;
  bambooBark.wrapT = THREE.RepeatWrapping;
  bambooBark.colorSpace = THREE.SRGBColorSpace;

  // 3. Suspended timber bridge planks
  const [woodCanvas, wCtx] = makeCanvas(256, 256);
  wCtx.fillStyle = '#78350f';
  wCtx.fillRect(0, 0, 256, 256);
  for (let r = 0; r < 6; r++) {
    const y = r * (256 / 6);
    const tone = 115 + (r % 2) * 18;
    wCtx.fillStyle = `rgb(${tone + 20}, ${Math.round(tone * 0.6)}, ${Math.round(tone * 0.25)})`;
    wCtx.fillRect(2, y + 3, 252, 256 / 6 - 6);
    for (let g = 0; g < 18; g++) {
      wCtx.fillStyle = 'rgba(40,18,6,0.15)';
      wCtx.fillRect(0, y + 4 + Math.random() * 32, 256, 1.5);
    }
  }
  const woodBridge = new THREE.CanvasTexture(woodCanvas);
  woodBridge.wrapS = THREE.RepeatWrapping;
  woodBridge.wrapT = THREE.RepeatWrapping;
  woodBridge.repeat.set(1, 3);
  woodBridge.colorSpace = THREE.SRGBColorSpace;

  // 4. Mossy granite boulder texture
  const [rockCanvas, rCtx] = makeCanvas(128, 128);
  rCtx.fillStyle = '#64748b';
  rCtx.fillRect(0, 0, 128, 128);
  for (let i = 0; i < 380; i++) {
    rCtx.fillStyle = Math.random() > 0.5 ? 'rgba(255,255,255,0.1)' : 'rgba(15,23,42,0.16)';
    rCtx.fillRect(Math.random() * 128, Math.random() * 128, 3, 3);
  }
  rCtx.fillStyle = 'rgba(34,197,94,0.45)';
  for (let i = 0; i < 12; i++) {
    rCtx.beginPath();
    rCtx.arc(Math.random() * 128, Math.random() * 48, 8 + Math.random() * 14, 0, Math.PI * 2);
    rCtx.fill();
  }
  const mossRock = new THREE.CanvasTexture(rockCanvas);
  mossRock.colorSpace = THREE.SRGBColorSpace;

  // 5. Shimmering water crossing texture
  const [waterCanvas, wtCtx] = makeCanvas(128, 128);
  const wGrad = wtCtx.createLinearGradient(0, 0, 128, 128);
  wGrad.addColorStop(0, '#0284c7');
  wGrad.addColorStop(0.5, '#06b6d4');
  wGrad.addColorStop(1, '#0e7490');
  wtCtx.fillStyle = wGrad;
  wtCtx.fillRect(0, 0, 128, 128);
  wtCtx.fillStyle = 'rgba(207, 250, 254, 0.35)';
  for (let i = 0; i < 16; i++) {
    wtCtx.fillRect(Math.random() * 100, i * 8, 22 + Math.random() * 26, 2);
  }
  const water = new THREE.CanvasTexture(waterCanvas);
  water.wrapS = THREE.RepeatWrapping;
  water.wrapT = THREE.RepeatWrapping;
  water.colorSpace = THREE.SRGBColorSpace;

  return {
    stonePath,
    bambooBark,
    woodBridge,
    mossRock,
    water,
    dispose: () => {
      stonePath.dispose();
      bambooBark.dispose();
      woodBridge.dispose();
      mossRock.dispose();
      water.dispose();
    },
  };
}
