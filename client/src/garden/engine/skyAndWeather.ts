import * as THREE from 'three';
import type { WorldPalette } from '../core/palette';
import { SeededRng } from '../core/random';

export interface SkyAndWeatherRig {
  group: THREE.Group;
  applyPalette: (palette: WorldPalette, fogMultiplier: number, rainOpacity: number) => void;
  update: (dt: number, elapsed: number, playerX: number, playerZ: number) => void;
  dispose: () => void;
}

export function createSkyAndWeather(rainCount: number): SkyAndWeatherRig {
  const group = new THREE.Group();
  group.name = 'SkyAndWeather';

  // 1. Gradient Sky Dome Shader (expanded for massive open world)
  const skyGeo = new THREE.SphereGeometry(340, 32, 20);
  const skyUniforms = {
    uTopColor: { value: new THREE.Color('#4f9be8') },
    uMidColor: { value: new THREE.Color('#93cef5') },
    uHorizonColor: { value: new THREE.Color('#dff4ff') },
    uSunDir: { value: new THREE.Vector3(0.4, 0.6, 0.5).normalize() },
    uSunColor: { value: new THREE.Color('#fff6de') },
  };
  const skyMat = new THREE.ShaderMaterial({
    side: THREE.BackSide,
    depthWrite: false,
    uniforms: skyUniforms,
    vertexShader: /* glsl */ `
      varying vec3 vWorldDir;
      void main() {
        vec4 wp = modelMatrix * vec4(position, 1.0);
        vWorldDir = normalize(position);
        gl_Position = projectionMatrix * viewMatrix * wp;
      }
    `,
    fragmentShader: /* glsl */ `
      uniform vec3 uTopColor;
      uniform vec3 uMidColor;
      uniform vec3 uHorizonColor;
      uniform vec3 uSunDir;
      uniform vec3 uSunColor;
      varying vec3 vWorldDir;
      void main() {
        float h = clamp(vWorldDir.y, 0.0, 1.0);
        vec3 col = mix(uHorizonColor, uMidColor, smoothstep(0.0, 0.28, h));
        col = mix(col, uTopColor, smoothstep(0.22, 0.92, h));
        float sunAmt = max(dot(normalize(vWorldDir), normalize(uSunDir)), 0.0);
        col += uSunColor * pow(sunAmt, 16.0) * 0.35;
        col += uSunColor * smoothstep(0.9965, 0.9992, sunAmt) * 1.15;
        gl_FragColor = vec4(col, 1.0);
      }
    `,
  });
  const skyDome = new THREE.Mesh(skyGeo, skyMat);
  skyDome.frustumCulled = false;
  group.add(skyDome);

  // 2. Night Stars (1 draw call)
  const rng = new SeededRng(42077);
  const starCount = 340;
  const starPos = new Float32Array(starCount * 3);
  for (let i = 0; i < starCount; i++) {
    const theta = rng.range(0, Math.PI * 2);
    const phi = Math.acos(rng.range(0.18, 0.98));
    const r = 300;
    starPos[i * 3] = Math.sin(phi) * Math.cos(theta) * r;
    starPos[i * 3 + 1] = Math.cos(phi) * r;
    starPos[i * 3 + 2] = Math.sin(phi) * Math.sin(theta) * r;
  }
  const starGeo = new THREE.BufferGeometry();
  starGeo.setAttribute('position', new THREE.BufferAttribute(starPos, 3));
  const starMat = new THREE.PointsMaterial({
    color: '#eef6ff',
    size: 1.5,
    transparent: true,
    opacity: 0,
    depthWrite: false,
    sizeAttenuation: true,
  });
  const stars = new THREE.Points(starGeo, starMat);
  stars.frustumCulled = false;
  group.add(stars);

  // 3. Fluffy Stylized Clouds
  const cloudsGroup = new THREE.Group();
  const cloudGeo = new THREE.IcosahedronGeometry(1, 1);
  const cloudMat = new THREE.MeshStandardMaterial({
    color: '#ffffff',
    roughness: 0.95,
    metalness: 0,
    transparent: true,
    opacity: 0.88,
  });
  for (let i = 0; i < 18; i++) {
    const cluster = new THREE.Group();
    const angle = (i / 18) * Math.PI * 2 + rng.range(-0.2, 0.2);
    const dist = rng.range(60, 175);
    cluster.position.set(
      Math.cos(angle) * dist,
      rng.range(36, 58),
      Math.sin(angle) * dist,
    );
    const puffs = rng.int(3, 5);
    for (let p = 0; p < puffs; p++) {
      const m = new THREE.Mesh(cloudGeo, cloudMat);
      m.position.set((p - (puffs - 1) * 0.5) * 4.2, rng.range(-0.8, 1.4), rng.range(-1.8, 1.8));
      const sx = rng.range(3.6, 6.2);
      m.scale.set(sx, sx * rng.range(0.45, 0.65), sx * rng.range(0.65, 0.95));
      cluster.add(m);
    }
    cluster.userData.baseAngle = angle;
    cluster.userData.dist = dist;
    cluster.userData.speed = rng.range(0.004, 0.011);
    cloudsGroup.add(cluster);
  }
  group.add(cloudsGroup);

  // 4. Weather Rain Particle Sheet (1 draw call, follows player)
  const rainPos = new Float32Array(rainCount * 6);
  const rainSpeed = new Float32Array(rainCount);
  for (let i = 0; i < rainCount; i++) {
    const rx = rng.range(-26, 26);
    const ry = rng.range(0, 22);
    const rz = rng.range(-26, 26);
    rainSpeed[i] = rng.range(16, 24);
    const o = i * 6;
    rainPos[o] = rx;
    rainPos[o + 1] = ry;
    rainPos[o + 2] = rz;
    rainPos[o + 3] = rx - 0.14;
    rainPos[o + 4] = ry + 0.95;
    rainPos[o + 5] = rz - 0.08;
  }
  const rainGeo = new THREE.BufferGeometry();
  rainGeo.setAttribute('position', new THREE.BufferAttribute(rainPos, 3));
  const rainMat = new THREE.LineBasicMaterial({
    color: '#c8e6ff',
    transparent: true,
    opacity: 0,
    depthWrite: false,
  });
  const rainLines = new THREE.LineSegments(rainGeo, rainMat);
  rainLines.frustumCulled = false;
  group.add(rainLines);

  let targetTop = new THREE.Color('#4f9be8');
  let targetMid = new THREE.Color('#93cef5');
  let targetHorizon = new THREE.Color('#dff4ff');
  let targetSunColor = new THREE.Color('#fff6de');
  let targetSunDir = new THREE.Vector3(0.4, 0.6, 0.5).normalize();
  let targetStarOpacity = 0;
  let targetRainOpacity = 0;
  let targetCloudTint = new THREE.Color('#ffffff');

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
    targetRainOpacity = rainOpacity;
    targetCloudTint = new THREE.Color(
      palette.id === 'night'
        ? '#39496e'
        : palette.id === 'sunset'
          ? '#ffd4b8'
          : rainOpacity > 0.2
            ? '#cbd5e1'
            : '#ffffff',
    );
  };

  const update = (dt: number, elapsed: number, playerX: number, playerZ: number) => {
    const k = 1 - Math.exp(-2.8 * dt);
    skyUniforms.uTopColor.value.lerp(targetTop, k);
    skyUniforms.uMidColor.value.lerp(targetMid, k);
    skyUniforms.uHorizonColor.value.lerp(targetHorizon, k);
    skyUniforms.uSunColor.value.lerp(targetSunColor, k);
    skyUniforms.uSunDir.value.lerp(targetSunDir, k).normalize();

    starMat.opacity += (targetStarOpacity - starMat.opacity) * k;
    rainMat.opacity += (targetRainOpacity - rainMat.opacity) * (1 - Math.exp(-3.5 * dt));
    cloudMat.color.lerp(targetCloudTint, k);

    // Gentle cloud drift
    for (let i = 0; i < cloudsGroup.children.length; i++) {
      const c = cloudsGroup.children[i];
      const ang = (c.userData.baseAngle as number) + elapsed * (c.userData.speed as number);
      const dist = c.userData.dist as number;
      c.position.x = Math.cos(ang) * dist;
      c.position.z = Math.sin(ang) * dist;
    }

    // Rain falls around the player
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
        arr[o + 4] = y + 0.95;
      }
      attr.needsUpdate = true;
    }
  };

  const dispose = () => {
    skyGeo.dispose();
    skyMat.dispose();
    starGeo.dispose();
    starMat.dispose();
    cloudGeo.dispose();
    cloudMat.dispose();
    rainGeo.dispose();
    rainMat.dispose();
  };

  return { group, applyPalette, update, dispose };
}
