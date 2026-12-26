import * as THREE from 'three';

export interface PlayerRig {
  group: THREE.Group;
  update: (
    dt: number,
    elapsed: number,
    speed: number,
    sprinting: boolean,
    grounded: boolean,
    vy: number,
  ) => void;
  dispose: () => void;
}

/**
 * Stylized third-person adventure explorer rig with smooth procedural animation
 * (walk/run/sprint gait, scarf flutter, jump tuck, and breathing idle).
 */
export function createPlayerRig(): PlayerRig {
  const group = new THREE.Group();
  group.name = 'PlayerExplorer';

  const bodyRoot = new THREE.Group();
  group.add(bodyRoot);

  const skinMat = new THREE.MeshStandardMaterial({ color: '#f5cfa8', roughness: 0.72 });
  const tunicMat = new THREE.MeshStandardMaterial({ color: '#2563eb', roughness: 0.68 });
  const scarfMat = new THREE.MeshStandardMaterial({ color: '#34d399', roughness: 0.76 });
  const pantsMat = new THREE.MeshStandardMaterial({ color: '#334155', roughness: 0.85 });
  const bootMat = new THREE.MeshStandardMaterial({ color: '#5b3a24', roughness: 0.88 });
  const packMat = new THREE.MeshStandardMaterial({ color: '#d97706', roughness: 0.78 });
  const hatMat = new THREE.MeshStandardMaterial({ color: '#1e3a8a', roughness: 0.72 });
  const eyeMat = new THREE.MeshStandardMaterial({ color: '#111827', roughness: 0.2 });

  // Torso
  const torso = new THREE.Mesh(new THREE.CapsuleGeometry(0.32, 0.44, 6, 12), tunicMat);
  torso.position.y = 0.98;
  torso.castShadow = true;
  bodyRoot.add(torso);

  // Scarf + fluttering tail
  const scarfRing = new THREE.Mesh(new THREE.TorusGeometry(0.28, 0.085, 6, 14), scarfMat);
  scarfRing.position.y = 1.32;
  scarfRing.rotation.x = Math.PI / 2;
  bodyRoot.add(scarfRing);

  const scarfTail = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.07, 0.48), scarfMat);
  scarfTail.position.set(0.08, 1.24, -0.34);
  bodyRoot.add(scarfTail);

  // Explorer backpack
  const backpack = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.48, 0.26), packMat);
  backpack.position.set(0, 1.0, -0.32);
  backpack.castShadow = true;
  bodyRoot.add(backpack);

  // Head + Hat + Eyes
  const headGroup = new THREE.Group();
  headGroup.position.y = 1.62;
  const head = new THREE.Mesh(new THREE.SphereGeometry(0.29, 14, 12), skinMat);
  head.castShadow = true;
  const hatCap = new THREE.Mesh(new THREE.SphereGeometry(0.31, 14, 10, 0, Math.PI * 2, 0, Math.PI * 0.56), hatMat);
  hatCap.position.y = 0.04;
  const hatBrim = new THREE.Mesh(new THREE.CylinderGeometry(0.37, 0.37, 0.05, 14), hatMat);
  hatBrim.position.set(0, 0.08, 0.06);
  const eyeL = new THREE.Mesh(new THREE.SphereGeometry(0.042, 8, 8), eyeMat);
  eyeL.position.set(-0.1, 0.02, 0.25);
  const eyeR = eyeL.clone();
  eyeR.position.x = 0.1;
  headGroup.add(head, hatCap, hatBrim, eyeL, eyeR);
  bodyRoot.add(headGroup);

  // Arms
  const armGeo = new THREE.CapsuleGeometry(0.095, 0.36, 4, 8);
  const armL = new THREE.Group();
  armL.position.set(-0.39, 1.22, 0);
  const armLMesh = new THREE.Mesh(armGeo, tunicMat);
  armLMesh.position.y = -0.22;
  armLMesh.castShadow = true;
  armL.add(armLMesh);

  const armR = new THREE.Group();
  armR.position.set(0.39, 1.22, 0);
  const armRMesh = new THREE.Mesh(armGeo, tunicMat);
  armRMesh.position.y = -0.22;
  armRMesh.castShadow = true;
  armR.add(armRMesh);
  bodyRoot.add(armL, armR);

  // Legs
  const legGeo = new THREE.CapsuleGeometry(0.11, 0.32, 4, 8);
  const legL = new THREE.Group();
  legL.position.set(-0.16, 0.62, 0);
  const legLMesh = new THREE.Mesh(legGeo, pantsMat);
  legLMesh.position.y = -0.24;
  legLMesh.castShadow = true;
  const bootL = new THREE.Mesh(new THREE.BoxGeometry(0.19, 0.14, 0.28), bootMat);
  bootL.position.set(0, -0.52, 0.05);
  legL.add(legLMesh, bootL);

  const legR = new THREE.Group();
  legR.position.set(0.16, 0.62, 0);
  const legRMesh = new THREE.Mesh(legGeo, pantsMat);
  legRMesh.position.y = -0.24;
  legRMesh.castShadow = true;
  const bootR = bootL.clone();
  legR.add(legRMesh, bootR);
  bodyRoot.add(legL, legR);

  // Soft ground shadow disc for grounded readability
  const shadowGeo = new THREE.CircleGeometry(0.42, 16);
  shadowGeo.rotateX(-Math.PI / 2);
  const shadowMat = new THREE.MeshBasicMaterial({
    color: '#0f172a',
    transparent: true,
    opacity: 0.22,
    depthWrite: false,
  });
  const shadowBlob = new THREE.Mesh(shadowGeo, shadowMat);
  shadowBlob.position.y = 0.03;
  group.add(shadowBlob);

  let gaitPhase = 0;

  return {
    group,
    update: (dt, elapsed, speed, sprinting, grounded, vy) => {
      const moving = speed > 0.25;
      const freq = sprinting ? 11.5 : 7.8;
      if (moving && grounded) {
        gaitPhase += dt * freq * Math.min(1.4, 0.65 + speed / 6.5);
      }

      const k = 1 - Math.exp(-12 * dt);
      const swingTarget = moving && grounded ? Math.sin(gaitPhase) * (sprinting ? 0.72 : 0.48) : 0;
      const legSwing = moving && grounded ? swingTarget : !grounded ? 0.35 : 0;

      legL.rotation.x += (legSwing - legL.rotation.x) * k;
      legR.rotation.x += (-legSwing - legR.rotation.x) * k;
      armL.rotation.x += (-legSwing * 0.9 - armL.rotation.x) * k;
      armR.rotation.x += (legSwing * 0.9 - armR.rotation.x) * k;

      const bob = moving && grounded
        ? Math.abs(Math.cos(gaitPhase)) * (sprinting ? 0.095 : 0.055)
        : Math.sin(elapsed * 2.4) * 0.02;
      bodyRoot.position.y += (bob - bodyRoot.position.y) * k;

      const lean = !grounded
        ? THREE.MathUtils.clamp(-vy * 0.025, -0.22, 0.22)
        : moving
          ? (sprinting ? 0.14 : 0.07)
          : 0;
      bodyRoot.rotation.x += (lean - bodyRoot.rotation.x) * k;

      scarfTail.rotation.x = 0.2 + Math.min(speed * 0.1, 0.65) + Math.sin(elapsed * (moving ? 11 : 3.2)) * 0.18;
      headGroup.rotation.z = moving ? Math.sin(gaitPhase * 0.5) * 0.04 : 0;
      shadowBlob.visible = grounded;
    },
    dispose: () => {
      group.traverse((obj) => {
        if ((obj as THREE.Mesh).geometry) (obj as THREE.Mesh).geometry.dispose();
        const mat = (obj as THREE.Mesh).material;
        if (Array.isArray(mat)) mat.forEach((m) => m.dispose());
        else if (mat) mat.dispose();
      });
    },
  };
}
