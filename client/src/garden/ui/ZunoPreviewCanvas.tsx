import { useEffect, useRef } from 'react';
import * as THREE from 'three';
import type { ZunoCustomization } from '../core/customization';
import { createZunoRig, type ZunoRig } from '../engine/zunoRig';

/**
 * Live rotating 3D preview of Zuno inside the Customization panel.
 * Completely independent tiny Three.js canvas with strict disposal on unmount.
 */
export function ZunoPreviewCanvas({ customization }: { customization: ZunoCustomization }) {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const rigRef = useRef<ZunoRig | null>(null);

  useEffect(() => {
    const el = mountRef.current;
    if (!el) return;

    const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    renderer.setSize(el.clientWidth || 260, el.clientHeight || 220);
    el.innerHTML = '';
    el.appendChild(renderer.domElement);

    const scene = new THREE.Scene();
    const camera = new THREE.PerspectiveCamera(40, (el.clientWidth || 260) / Math.max(1, el.clientHeight || 220), 0.1, 20);
    camera.position.set(0, 1.35, 3.15);
    camera.lookAt(0, 0.72, 0);

    const hemi = new THREE.HemisphereLight('#d8f0ff', '#5f7a58', 1.25);
    const key = new THREE.DirectionalLight('#fff6de', 2.0);
    key.position.set(2.5, 4, 3);
    const rim = new THREE.DirectionalLight('#a7f3d0', 0.85);
    rim.position.set(-2.5, 2, -2);
    scene.add(hemi, key, rim);

    const rig = createZunoRig();
    rig.applyCustomization(customization);
    scene.add(rig.group);
    rigRef.current = rig;

    let rafId = 0;
    let last = performance.now();
    let elapsed = 0;
    const loop = (now: number) => {
      rafId = requestAnimationFrame(loop);
      const dt = Math.min((now - last) / 1000, 0.05);
      last = now;
      elapsed += dt;
      rig.group.rotation.y = Math.sin(elapsed * 0.75) * 0.8 + elapsed * 0.35;
      rig.update(dt, elapsed, 'IDLE', 'happy', 0, null, false);
      renderer.render(scene, camera);
    };
    rafId = requestAnimationFrame(loop);

    return () => {
      cancelAnimationFrame(rafId);
      rig.dispose();
      rigRef.current = null;
      renderer.dispose();
    };
  }, []);

  useEffect(() => {
    rigRef.current?.applyCustomization(customization);
  }, [customization]);

  return (
    <div
      ref={mountRef}
      className="h-52 w-full overflow-hidden rounded-2xl border border-white/15 bg-gradient-to-b from-emerald-950/60 via-slate-900/70 to-slate-950/80"
    />
  );
}
