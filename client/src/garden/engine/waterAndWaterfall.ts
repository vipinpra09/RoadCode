import * as THREE from 'three';
import type { WorldPalette } from '../core/palette';
import { WATER_LEVEL, WORLD_LANDMARKS } from '../core/worldLayout';
import { createGlowSpriteTexture } from './textures';

export interface WaterAndWaterfallBundle {
  group: THREE.Group;
  applyPalette: (palette: WorldPalette) => void;
  update: (elapsed: number) => void;
  dispose: () => void;
}

/**
 * Stylized animated pond water shader (zero extra render-target pass!)
 * plus cascading waterfall ribbon & rising splash mist particles.
 */
export function createWaterAndWaterfall(): WaterAndWaterfallBundle {
  const group = new THREE.Group();
  group.name = 'WaterAndWaterfall';

  // 1. Pond Water Surface
  const waterGeo = new THREE.PlaneGeometry(24, 18, 36, 28);
  waterGeo.rotateX(-Math.PI / 2);

  const waterUniforms = {
    uTime: { value: 0 },
    uShallow: { value: new THREE.Color('#5ad6e2') },
    uDeep: { value: new THREE.Color('#1d7698') },
    uFoam: { value: new THREE.Color('#eafaff') },
    uSky: { value: new THREE.Color('#b7e4ff') },
  };

  const waterMat = new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    uniforms: waterUniforms,
    vertexShader: /* glsl */ `
      uniform float uTime;
      varying vec2 vUv;
      varying float vWave;
      varying vec3 vWorld;
      void main() {
        vUv = uv;
        vec3 p = position;
        float w1 = sin(p.x * 0.9 + uTime * 1.45) * 0.04;
        float w2 = cos(p.z * 1.15 - uTime * 1.15) * 0.035;
        p.y += w1 + w2;
        vWave = (w1 + w2) * 10.0;
        vWorld = (modelMatrix * vec4(p, 1.0)).xyz;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.0);
      }
    `,
    fragmentShader: /* glsl */ `
      uniform float uTime;
      uniform vec3 uShallow;
      uniform vec3 uDeep;
      uniform vec3 uFoam;
      uniform vec3 uSky;
      varying vec2 vUv;
      varying float vWave;
      varying vec3 vWorld;
      void main() {
        vec2 c = (vUv - 0.5) * 2.0;
        float radial = length(c);
        vec3 col = mix(uDeep, uShallow, smoothstep(0.25, 0.92, radial));
        // Subtle animated glint ripples
        float ripple = sin((vUv.x * 22.0 + vUv.y * 14.0) - uTime * 2.4) * 0.5 + 0.5;
        float ripple2 = sin((vUv.x * 13.0 - vUv.y * 18.0) + uTime * 1.8) * 0.5 + 0.5;
        float glint = smoothstep(0.84, 0.99, ripple * ripple2);
        col = mix(col, uFoam, glint * 0.55 + smoothstep(0.55, 0.85, radial) * 0.14);
        // View-dependent sky reflection, without a second scene render.
        vec3 viewDir = normalize(cameraPosition - vWorld);
        vec3 normal = normalize(vec3(0.10 * cos(vWorld.x * 1.5 + uTime), 1.0,
          0.10 * sin(vWorld.z * 1.9 - uTime)));
        float fresnel = pow(1.0 - max(dot(viewDir, normal), 0.0), 3.0);
        col = mix(col, uSky, 0.08 + fresnel * 0.52);
        float shore = smoothstep(0.74, 0.92, radial) * (1.0 - smoothstep(0.94, 1.1, radial));
        col = mix(col, uFoam, shore * smoothstep(0.42, 0.85, ripple) * 0.42);
        col += vec3(0.06, 0.1, 0.12) * max(vWave, 0.0);
        gl_FragColor = vec4(col, 0.88 * (1.0 - smoothstep(0.96, 1.12, radial)));
      }
    `,
  });

  const pond = new THREE.Mesh(waterGeo, waterMat);
  pond.position.set(WORLD_LANDMARKS.pondCenter.x, WATER_LEVEL, WORLD_LANDMARKS.pondCenter.z);
  group.add(pond);

  // 2. Cascading Waterfall Ribbon down the west cliff
  const wfGeo = new THREE.PlaneGeometry(4.2, 8.6, 12, 24);
  // Gently bend the ribbon forward like a natural waterfall arc
  const wfPos = wfGeo.getAttribute('position') as THREE.BufferAttribute;
  for (let i = 0; i < wfPos.count; i++) {
    const v = (wfPos.getY(i) + 4.3) / 8.6; // 0 bottom .. 1 top
    wfPos.setZ(i, Math.sin(v * Math.PI * 0.7) * 0.95);
  }
  wfGeo.computeVertexNormals();

  const wfUniforms = {
    uTime: { value: 0 },
  };
  const wfMat = new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
    uniforms: wfUniforms,
    vertexShader: /* glsl */ `
      varying vec2 vUv;
      void main() {
        vUv = uv;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: /* glsl */ `
      uniform float uTime;
      varying vec2 vUv;
      void main() {
        float flow = vUv.y * 5.0 + uTime * 3.1;
        float streak1 = sin(vUv.x * 26.0 + sin(flow) * 0.6) * 0.5 + 0.5;
        float streak2 = sin(vUv.x * 42.0 - flow * 1.4) * 0.5 + 0.5;
        float foam = smoothstep(0.45, 0.92, streak1 * 0.65 + streak2 * 0.55);
        vec3 base = mix(vec3(0.32, 0.78, 0.94), vec3(0.92, 0.98, 1.0), foam);
        float bottomFoam = 1.0 - smoothstep(0.0, 0.22, vUv.y);
        float edgeFade = smoothstep(0.0, 0.14, vUv.x) * (1.0 - smoothstep(0.86, 1.0, vUv.x));
        base = mix(base, vec3(0.97, 0.99, 1.0), bottomFoam * 0.85);
        gl_FragColor = vec4(base, (0.68 + foam * 0.22) * edgeFade);
      }
    `,
  });
  const waterfall = new THREE.Mesh(wfGeo, wfMat);
  waterfall.position.set(-32.2, 3.65, -4.9);
  waterfall.rotation.y = 1.18;
  waterfall.rotation.x = 0.22;
  group.add(waterfall);

  // 3. Rising Splash Mist at waterfall base (1 Points draw call)
  const mistCount = 54;
  const mistPos = new Float32Array(mistCount * 3);
  const mistSeed = new Float32Array(mistCount);
  for (let i = 0; i < mistCount; i++) {
    mistSeed[i] = i / mistCount;
    mistPos[i * 3] = -31.2 + Math.sin(i * 3.7) * 2.2;
    mistPos[i * 3 + 1] = WATER_LEVEL + 0.2;
    mistPos[i * 3 + 2] = -4.5 + Math.cos(i * 2.9) * 1.8;
  }
  const mistGeo = new THREE.BufferGeometry();
  mistGeo.setAttribute('position', new THREE.BufferAttribute(mistPos, 3));
  mistGeo.setAttribute('aSeed', new THREE.BufferAttribute(mistSeed, 1));
  const mistTex = createGlowSpriteTexture();
  const mistMat = new THREE.PointsMaterial({
    map: mistTex,
    color: '#e6f7ff',
    size: 2.4,
    transparent: true,
    opacity: 0.48,
    depthWrite: false,
  });
  const mist = new THREE.Points(mistGeo, mistMat);
  group.add(mist);

  // Small decorative lily pads on the pond
  const lilyGeo = new THREE.CylinderGeometry(0.45, 0.45, 0.03, 10, 1, false, 0.25, Math.PI * 1.85);
  const lilyMat = new THREE.MeshStandardMaterial({ color: '#3f8f4e', roughness: 0.72 });
  const lilyPositions = [
    [-20.5, 2.2], [-18.2, -1.8], [-27.2, 2.5], [-26.0, -5.8], [-19.4, -4.6], [-23.8, 3.6],
  ];
  const lilies = new THREE.InstancedMesh(lilyGeo, lilyMat, lilyPositions.length);
  const dummy = new THREE.Object3D();
  lilyPositions.forEach(([lx, lz], i) => {
    dummy.position.set(lx, WATER_LEVEL + 0.04, lz);
    dummy.rotation.y = i * 1.4;
    const sc = 0.8 + (i % 3) * 0.25;
    dummy.scale.set(sc, 1, sc);
    dummy.updateMatrix();
    lilies.setMatrixAt(i, dummy.matrix);
  });
  lilies.instanceMatrix.needsUpdate = true;
  group.add(lilies);

  return {
    group,
    applyPalette: (palette) => {
      waterUniforms.uShallow.value.set(palette.waterShallow);
      waterUniforms.uDeep.value.set(palette.waterDeep);
      waterUniforms.uSky.value.set(palette.skyHorizon);
    },
    update: (elapsed) => {
      waterUniforms.uTime.value = elapsed;
      wfUniforms.uTime.value = elapsed;
      const attr = mistGeo.getAttribute('position') as THREE.BufferAttribute;
      const arr = attr.array as Float32Array;
      for (let i = 0; i < mistCount; i++) {
        const phase = (elapsed * 0.55 + mistSeed[i] * 3.1) % 1;
        arr[i * 3 + 1] = WATER_LEVEL + 0.1 + phase * 2.5;
      }
      attr.needsUpdate = true;
    },
    dispose: () => {
      waterGeo.dispose();
      waterMat.dispose();
      wfGeo.dispose();
      wfMat.dispose();
      mistGeo.dispose();
      mistMat.dispose();
      mistTex.dispose();
      lilyGeo.dispose();
      lilyMat.dispose();
    },
  };
}
