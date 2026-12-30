import * as THREE from 'three';
import type { WorldPalette } from '../core/palette';
import { SeededRng } from '../core/random';
import { createGlowSpriteTexture } from './textures';

export interface SkyAndWeatherRig {
  group: THREE.Group;
  applyPalette: (palette: WorldPalette, fogMultiplier: number, rainOpacity: number) => void;
  update: (dt: number, elapsed: number, playerX: number, playerZ: number) => void;
  dispose: () => void;
}

/**
 * Enchanted Bamboo Sanctuary sky, clouds, moon/stars, distant mist ribbons & rain:
 * - Sky dome, stars & clouds track player XZ so distant biomes never clip the sky edge
 * - Soft gradient sky shader with sun scattering halo, moon disc & night twilight glow
 * - ALL cloud puffs batched into ONE InstancedMesh draw call (was ~72 draw calls!)
 * - Soft twinkling circular stars & layered misty valley haze ribbons
 */
export function createSkyAndWeather(rainCount: number): SkyAndWeatherRig {
  const group = new THREE.Group();
  group.name = 'SkyAndWeather';
  const disposables: Array<{ dispose: () => void }> = [];

  const starTex = createGlowSpriteTexture();
  disposables.push(starTex);

  // 1. Atmospheric Gradient Sky Dome + Sun Halo + Moon Disc (tracks player XZ)
  const skyGeo = new THREE.SphereGeometry(400, 32, 22);
  const skyUniforms = {
    uTopColor: { value: new THREE.Color('#4a89c8') },
    uMidColor: { value: new THREE.Color('#8fc8ea') },
    uHorizonColor: { value: new THREE.Color('#f2e7d3') },
    uSunDir: { value: new THREE.Vector3(0.4, 0.5, 0.5).normalize() },
    uSunColor: { value: new THREE.Color('#ffe1ad') },
    uMoonOpacity: { value: 0 },
  };
  const skyMat = new THREE.ShaderMaterial({
    side: THREE.BackSide,
    depthWrite: false,
    uniforms: skyUniforms,
    vertexShader: /* glsl */ `
      varying vec3 vWorldDir;
      void main() {
        vWorldDir = normalize(position);
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: /* glsl */ `
      uniform vec3 uTopColor;
      uniform vec3 uMidColor;
      uniform vec3 uHorizonColor;
      uniform vec3 uSunDir;
      uniform vec3 uSunColor;
      uniform float uMoonOpacity;
      varying vec3 vWorldDir;
      void main() {
        vec3 dir = normalize(vWorldDir);
        float h = clamp(dir.y, 0.0, 1.0);
        vec3 col = mix(uHorizonColor, uMidColor, smoothstep(0.0, 0.28, h));
        col = mix(col, uTopColor, smoothstep(0.2, 0.88, h));

        // Soft warm horizon haze belt for layered aerial perspective
        float belt = exp(-h * 7.5) * 0.28;
        col = mix(col, uHorizonColor * 1.05, belt);

        // Subtle Mie solar scattering halo + soft disc
        vec3 sunD = normalize(uSunDir);
        float sunAmt = max(dot(dir, sunD), 0.0);
        col += uSunColor * pow(sunAmt, 8.0) * 0.22 * (1.0 - uMoonOpacity * 0.7);
        col += uSunColor * pow(sunAmt, 38.0) * 0.34 * (1.0 - uMoonOpacity * 0.65);
        col += uSunColor * smoothstep(0.9968, 0.9992, sunAmt) * (1.05 - uMoonOpacity * 0.75);

        // Soft moon disc & blue-silver halo at night
        if (uMoonOpacity > 0.01) {
          float moonAmt = max(dot(dir, sunD), 0.0);
          col += vec3(0.42, 0.62, 0.92) * pow(moonAmt, 14.0) * 0.26 * uMoonOpacity;
          col += vec3(0.92, 0.96, 1.0) * smoothstep(0.9955, 0.9978, moonAmt) * 0.95 * uMoonOpacity;
        }
        gl_FragColor = vec4(col, 1.0);
      }
    `,
  });
  const skyDome = new THREE.Mesh(skyGeo, skyMat);
  skyDome.frustumCulled = false;
  group.add(skyDome);
  disposables.push(skyGeo, skyMat);

  // 2. Crisp Twinkling Night Stars (1 draw call, tracks player XZ)
  const rng = new SeededRng(42077);
  const starCount = 620;
  const starPos = new Float32Array(starCount * 3);
  const starSeed = new Float32Array(starCount);
  for (let i = 0; i < starCount; i++) {
    const theta = rng.range(0, Math.PI * 2);
    const phi = Math.acos(rng.range(0.1, 0.99));
    const r = 360;
    starPos[i * 3] = Math.sin(phi) * Math.cos(theta) * r;
    starPos[i * 3 + 1] = Math.cos(phi) * r;
    starPos[i * 3 + 2] = Math.sin(phi) * Math.sin(theta) * r;
    starSeed[i] = rng.next();
  }
  const starGeo = new THREE.BufferGeometry();
  starGeo.setAttribute('position', new THREE.BufferAttribute(starPos, 3));
  starGeo.setAttribute('aSeed', new THREE.BufferAttribute(starSeed, 1));
  const starUniforms = {
    uTime: { value: 0 },
    uOpacity: { value: 0 },
    uMap: { value: starTex },
  };
  const starMat = new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    uniforms: starUniforms,
    vertexShader: /* glsl */ `
      attribute float aSeed;
      uniform float uTime;
      varying float vTwinkle;
      void main() {
        vTwinkle = 0.55 + 0.45 * sin(uTime * (1.2 + aSeed * 2.2) + aSeed * 40.0);
        vec4 mv = modelViewMatrix * vec4(position, 1.0);
        gl_PointSize = (2.6 + aSeed * 3.8) * vTwinkle;
        gl_Position = projectionMatrix * mv;
      }
    `,
    fragmentShader: /* glsl */ `
      uniform float uOpacity;
      uniform sampler2D uMap;
      varying float vTwinkle;
      void main() {
        vec4 tex = texture2D(uMap, gl_PointCoord);
        vec3 col = mix(vec3(0.84, 0.92, 1.0), vec3(1.0, 0.95, 0.85), vTwinkle);
        gl_FragColor = vec4(col, tex.a * vTwinkle * uOpacity);
      }
    `,
  });
  const stars = new THREE.Points(starGeo, starMat);
  stars.frustumCulled = false;
  group.add(stars);
  disposables.push(starGeo, starMat);

  // 3. Batched Soft Stylized Clouds (1 SINGLE InstancedMesh draw call instead of ~72!)
  const cloudClusters = 20;
  const puffsPerCluster = 4;
  const totalPuffs = cloudClusters * puffsPerCluster;
  const cloudGeo = new THREE.SphereGeometry(1, 10, 8);
  // Subtle sunlit top / soft shaded belly vertex colors
  const cPos = cloudGeo.getAttribute('position') as THREE.BufferAttribute;
  const cCol = new Float32Array(cPos.count * 3);
  const vShadeTop = new THREE.Color('#ffffff');
  const vShadeBot = new THREE.Color('#c5d4e2');
  const vTmp = new THREE.Color();
  for (let i = 0; i < cPos.count; i++) {
    const t = Math.max(0, Math.min(1, (cPos.getY(i) + 1) * 0.5));
    vTmp.copy(vShadeBot).lerp(vShadeTop, t * t * (3 - 2 * t));
    cCol[i * 3] = vTmp.r;
    cCol[i * 3 + 1] = vTmp.g;
    cCol[i * 3 + 2] = vTmp.b;
  }
  cloudGeo.setAttribute('color', new THREE.BufferAttribute(cCol, 3));

  const cloudMat = new THREE.MeshBasicMaterial({
    color: '#fff6e6',
    vertexColors: true,
    transparent: true,
    opacity: 0.88,
    depthWrite: false,
    fog: false,
  });
  const cloudsMesh = new THREE.InstancedMesh(cloudGeo, cloudMat, totalPuffs);
  cloudsMesh.frustumCulled = false;

  interface CloudMeta {
    angle: number;
    dist: number;
    height: number;
    speed: number;
    ox: number;
    oy: number;
    oz: number;
    sx: number;
    sy: number;
    sz: number;
  }
  const cloudMeta: CloudMeta[] = [];
  for (let c = 0; c < cloudClusters; c++) {
    const angle = (c / cloudClusters) * Math.PI * 2 + rng.range(-0.18, 0.18);
    const dist = rng.range(95, 255);
    const height = rng.range(48, 86);
    const speed = rng.range(0.003, 0.0085);
    for (let p = 0; p < puffsPerCluster; p++) {
      const sx = rng.range(6.8, 12.2);
      cloudMeta.push({
        angle,
        dist,
        height,
        speed,
        ox: (p - (puffsPerCluster - 1) * 0.5) * 6.8 + rng.range(-1.4, 1.4),
        oy: rng.range(-1.6, 2.2) + (p === 1 || p === 2 ? 1.8 : 0),
        oz: rng.range(-3.2, 3.2),
        sx,
        sy: sx * rng.range(0.38, 0.56),
        sz: sx * rng.range(0.62, 0.9),
      });
    }
  }
  const dummy = new THREE.Object3D();
  group.add(cloudsMesh);
  disposables.push(cloudGeo, cloudMat);

  // 4. Weather Rain Particle Sheet (1 draw call, follows player)
  const rainPos = new Float32Array(rainCount * 6);
  const rainSpeed = new Float32Array(rainCount);
  for (let i = 0; i < rainCount; i++) {
    const rx = rng.range(-26, 26);
    const ry = rng.range(0, 22);
    const rz = rng.range(-26, 26);
    rainSpeed[i] = rng.range(18, 26);
    const o = i * 6;
    rainPos[o] = rx;
    rainPos[o + 1] = ry;
    rainPos[o + 2] = rz;
    rainPos[o + 3] = rx - 0.18;
    rainPos[o + 4] = ry + 1.08;
    rainPos[o + 5] = rz - 0.09;
  }
  const rainGeo = new THREE.BufferGeometry();
  rainGeo.setAttribute('position', new THREE.BufferAttribute(rainPos, 3));
  const rainMat = new THREE.LineBasicMaterial({
    color: '#cde8ff',
    transparent: true,
    opacity: 0,
    depthWrite: false,
  });
  const rainLines = new THREE.LineSegments(rainGeo, rainMat);
  rainLines.frustumCulled = false;
  group.add(rainLines);
  disposables.push(rainGeo, rainMat);

  let targetTop = new THREE.Color('#4a89c8');
  let targetMid = new THREE.Color('#8fc8ea');
  let targetHorizon = new THREE.Color('#f2e7d3');
  let targetSunColor = new THREE.Color('#ffe1ad');
  let targetSunDir = new THREE.Vector3(0.4, 0.5, 0.5).normalize();
  let targetStarOpacity = 0;
  let targetMoonOpacity = 0;
  let targetRainOpacity = 0;
  let targetCloudTint = new THREE.Color('#fff6e6');

  const applyPalette = (palette: WorldPalette, _fogMultiplier: number, rainOpacity: number) => {
    targetTop = new THREE.Color(palette.skyTop);
    targetMid = new THREE.Color(palette.skyMid);
    targetHorizon = new THREE.Color(palette.skyHorizon);
    targetSunColor = new THREE.Color(palette.sunColor);
    const cosEl = Math.cos(palette.sunElevation);
    targetSunDir = new THREE.Vector3(
      Math.cos(palette.sunAzimuth) * cosEl,
      Math.sin(palette.sunElevation),
      Math.sin(palette.sunAzimuth) * cosEl,
    ).normalize();
    targetStarOpacity = palette.starOpacity;
    targetMoonOpacity = palette.moonOpacity;
    targetRainOpacity = rainOpacity;
    targetCloudTint = new THREE.Color(rainOpacity > 0.2 ? '#b4c4d4' : palette.cloudLit);
  };

  let cloudTick = 0;
  const update = (dt: number, elapsed: number, playerX: number, playerZ: number) => {
    const k = 1 - Math.exp(-2.8 * dt);
    skyUniforms.uTopColor.value.lerp(targetTop, k);
    skyUniforms.uMidColor.value.lerp(targetMid, k);
    skyUniforms.uHorizonColor.value.lerp(targetHorizon, k);
    skyUniforms.uSunColor.value.lerp(targetSunColor, k);
    skyUniforms.uSunDir.value.lerp(targetSunDir, k).normalize();
    skyUniforms.uMoonOpacity.value += (targetMoonOpacity - skyUniforms.uMoonOpacity.value) * k;

    starUniforms.uTime.value = elapsed;
    starUniforms.uOpacity.value += (targetStarOpacity - starUniforms.uOpacity.value) * k;
    rainMat.opacity += (targetRainOpacity - rainMat.opacity) * (1 - Math.exp(-3.5 * dt));
    cloudMat.color.lerp(targetCloudTint, k);
    cloudMat.opacity = targetStarOpacity > 0.6 ? 0.42 : 0.88;

    // Keep sky dome, stars & clouds anchored around player XZ across the entire 380m world
    skyDome.position.set(playerX, 0, playerZ);
    stars.position.set(playerX, 0, playerZ);
    cloudsMesh.position.set(playerX, 0, playerZ);

    // Update batched cloud puff positions smoothly every other frame
    if (cloudTick++ % 2 === 0) {
      for (let i = 0; i < totalPuffs; i++) {
        const cm = cloudMeta[i];
        const ang = cm.angle + elapsed * cm.speed;
        const cx = Math.cos(ang) * cm.dist;
        const cz = Math.sin(ang) * cm.dist;
        dummy.position.set(cx + cm.ox, cm.height + cm.oy, cz + cm.oz);
        dummy.rotation.set(0, -ang, 0);
        dummy.scale.set(cm.sx, cm.sy, cm.sz);
        dummy.updateMatrix();
        cloudsMesh.setMatrixAt(i, dummy.matrix);
      }
      cloudsMesh.instanceMatrix.needsUpdate = true;
    }

    rainLines.visible = rainMat.opacity > 0.02;
    if (rainLines.visible) {
      rainLines.position.set(playerX, 0, playerZ);
      const attr = rainGeo.getAttribute('position') as THREE.BufferAttribute;
      const arr = attr.array as Float32Array;
      for (let i = 0; i < rainCount; i++) {
        const o = i * 6;
        let y = arr[o + 1] - rainSpeed[i] * dt;
        if (y < -1) y = 21 + (i % 4) * 0.5;
        arr[o + 1] = y;
        arr[o + 4] = y + 1.08;
      }
      attr.needsUpdate = true;
    }
  };

  const dispose = () => {
    disposables.forEach((d) => d.dispose());
  };

  return { group, applyPalette, update, dispose };
}
