import * as THREE from 'three';
import { VehicleType } from './rules';

// Shared cached geometries & materials for high 60 FPS performance
const unitBox = new THREE.BoxGeometry(1, 1, 1);
const wheelGeo = new THREE.CylinderGeometry(0.36, 0.36, 0.26, 14);
wheelGeo.rotateZ(Math.PI / 2);
const rimGeo = new THREE.CylinderGeometry(0.2, 0.2, 0.28, 10);
rimGeo.rotateZ(Math.PI / 2);
const shadowGeo = new THREE.CircleGeometry(1, 20);
shadowGeo.rotateX(-Math.PI / 2);

const tireMat = new THREE.MeshStandardMaterial({
  color: 0x18181b,
  roughness: 0.92,
  metalness: 0.1,
});
const chromeMat = new THREE.MeshStandardMaterial({
  color: 0xe2e8f0,
  roughness: 0.22,
  metalness: 0.85,
});
const glassMat = new THREE.MeshStandardMaterial({
  color: 0x0f172a,
  roughness: 0.12,
  metalness: 0.45,
});
const headlightMat = new THREE.MeshStandardMaterial({
  color: 0xfef08a,
  emissive: 0xfef08a,
  emissiveIntensity: 1.6,
  roughness: 0.2,
});
const taillightMat = new THREE.MeshStandardMaterial({
  color: 0xf43f5e,
  emissive: 0xf43f5e,
  emissiveIntensity: 1.4,
  roughness: 0.2,
});
const shadowMat = new THREE.MeshBasicMaterial({
  color: 0x020617,
  transparent: true,
  opacity: 0.42,
  depthWrite: false,
});

export interface CharacterRig {
  group: THREE.Group;
  bodyGroup: THREE.Group;
  shirtMesh: THREE.Mesh;
  leftLeg: THREE.Mesh;
  rightLeg: THREE.Mesh;
  leftArm: THREE.Mesh;
  rightArm: THREE.Mesh;
}

/**
 * 9-part procedural character model grounded at bottom-center (y = 0)
 */
export function createCharacterModel(
  shirtHex = '#06b6d4',
  pantsHex = '#1e293b',
  skinHex = '#f5cba7',
): CharacterRig {
  const group = new THREE.Group();

  // Contact shadow disc
  const shadow = new THREE.Mesh(shadowGeo, shadowMat);
  shadow.scale.set(0.55, 1, 0.55);
  shadow.position.y = 0.015;
  group.add(shadow);

  const bodyGroup = new THREE.Group();
  group.add(bodyGroup);

  const pantsMat = new THREE.MeshStandardMaterial({
    color: pantsHex,
    roughness: 0.82,
    metalness: 0.05,
  });
  const shirtMat = new THREE.MeshStandardMaterial({
    color: shirtHex,
    roughness: 0.55,
    metalness: 0.15,
  });
  const skinMat = new THREE.MeshStandardMaterial({
    color: skinHex,
    roughness: 0.65,
    metalness: 0.05,
  });

  // Left & Right Legs
  const leftLeg = new THREE.Mesh(unitBox, pantsMat);
  leftLeg.scale.set(0.22, 0.65, 0.24);
  leftLeg.position.set(-0.14, 0.34, 0);
  bodyGroup.add(leftLeg);

  const rightLeg = new THREE.Mesh(unitBox, pantsMat);
  rightLeg.scale.set(0.22, 0.65, 0.24);
  rightLeg.position.set(0.14, 0.34, 0);
  bodyGroup.add(rightLeg);

  // Torso / Jacket
  const shirtMesh = new THREE.Mesh(unitBox, shirtMat);
  shirtMesh.scale.set(0.56, 0.68, 0.32);
  shirtMesh.position.set(0, 0.98, 0);
  shirtMesh.castShadow = true;
  bodyGroup.add(shirtMesh);

  // Collar / Chain trim accent
  const collar = new THREE.Mesh(unitBox, chromeMat);
  collar.scale.set(0.32, 0.1, 0.34);
  collar.position.set(0, 1.28, 0);
  bodyGroup.add(collar);

  // Left & Right Arms
  const leftArm = new THREE.Mesh(unitBox, shirtMat);
  leftArm.scale.set(0.18, 0.58, 0.2);
  leftArm.position.set(-0.39, 0.98, 0);
  bodyGroup.add(leftArm);

  const rightArm = new THREE.Mesh(unitBox, shirtMat);
  rightArm.scale.set(0.18, 0.58, 0.2);
  rightArm.position.set(0.39, 0.98, 0);
  bodyGroup.add(rightArm);

  // Head
  const head = new THREE.Mesh(unitBox, skinMat);
  head.scale.set(0.38, 0.4, 0.38);
  head.position.set(0, 1.54, 0);
  head.castShadow = true;
  bodyGroup.add(head);

  // Sunglasses Visor (Accent)
  const visor = new THREE.Mesh(unitBox, glassMat);
  visor.scale.set(0.4, 0.11, 0.1);
  visor.position.set(0, 1.56, -0.18);
  bodyGroup.add(visor);

  // Styled Hair Crest
  const hairMat = new THREE.MeshStandardMaterial({
    color: 0x0f172a,
    roughness: 0.75,
  });
  const hair = new THREE.Mesh(unitBox, hairMat);
  hair.scale.set(0.42, 0.14, 0.42);
  hair.position.set(0, 1.76, 0.02);
  bodyGroup.add(hair);

  return {
    group,
    bodyGroup,
    shirtMesh,
    leftLeg,
    rightLeg,
    leftArm,
    rightArm,
  };
}

export interface VehicleModelRig {
  group: THREE.Group;
  chassisGroup: THREE.Group;
  paintMat: THREE.MeshStandardMaterial;
  sirenLeft?: THREE.Mesh;
  sirenRight?: THREE.Mesh;
}

/**
 * Multi-part (7–11 part) procedural vehicle models grounded at y = 0
 * Facing -Z as forward direction
 */
export function createVehicleModel(
  type: VehicleType | 'patrol',
  paintColorHex: string,
): VehicleModelRig {
  const group = new THREE.Group();

  // Contact shadow disc
  const shadow = new THREE.Mesh(shadowGeo, shadowMat);
  const isBike = type === 'motorbike';
  shadow.scale.set(isBike ? 0.85 : 1.45, 1, isBike ? 1.75 : 2.65);
  shadow.position.y = 0.018;
  group.add(shadow);

  const chassisGroup = new THREE.Group();
  group.add(chassisGroup);

  const paintMat = new THREE.MeshStandardMaterial({
    color: type === 'patrol' ? 0x0f172a : paintColorHex,
    roughness: 0.25,
    metalness: 0.65,
  });

  if (type === 'motorbike') {
    // Front & Rear tires
    const frontWheel = new THREE.Mesh(wheelGeo, tireMat);
    frontWheel.scale.set(0.7, 0.95, 0.95);
    frontWheel.position.set(0, 0.35, -0.95);
    group.add(frontWheel);

    const rearWheel = new THREE.Mesh(wheelGeo, tireMat);
    rearWheel.scale.set(0.85, 1.0, 1.0);
    rearWheel.position.set(0, 0.36, 0.92);
    group.add(rearWheel);

    // Main bike frame & fuel tank
    const frame = new THREE.Mesh(unitBox, paintMat);
    frame.scale.set(0.44, 0.48, 1.65);
    frame.position.set(0, 0.68, 0);
    frame.castShadow = true;
    chassisGroup.add(frame);

    // Front fairing & windscreen
    const fairing = new THREE.Mesh(unitBox, paintMat);
    fairing.scale.set(0.48, 0.42, 0.55);
    fairing.position.set(0, 0.92, -0.68);
    fairing.rotation.x = 0.35;
    chassisGroup.add(fairing);

    const windshield = new THREE.Mesh(unitBox, glassMat);
    windshield.scale.set(0.42, 0.28, 0.4);
    windshield.position.set(0, 1.14, -0.58);
    windshield.rotation.x = 0.45;
    chassisGroup.add(windshield);

    // Chrome handlebars & exhaust
    const bars = new THREE.Mesh(unitBox, chromeMat);
    bars.scale.set(0.88, 0.07, 0.08);
    bars.position.set(0, 1.08, -0.45);
    chassisGroup.add(bars);

    const exhaust = new THREE.Mesh(unitBox, chromeMat);
    exhaust.scale.set(0.12, 0.14, 0.9);
    exhaust.position.set(0.26, 0.45, 0.55);
    chassisGroup.add(exhaust);

    // Headlight & taillight
    const hl = new THREE.Mesh(unitBox, headlightMat);
    hl.scale.set(0.28, 0.16, 0.1);
    hl.position.set(0, 0.88, -0.96);
    chassisGroup.add(hl);

    const tl = new THREE.Mesh(unitBox, taillightMat);
    tl.scale.set(0.26, 0.12, 0.1);
    tl.position.set(0, 0.82, 0.86);
    chassisGroup.add(tl);

    return { group, chassisGroup, paintMat };
  }

  // Four wheels with metallic rims for cars/trucks
  const wheelPositions: [number, number, number][] = [
    [-0.98, 0.36, -1.35],
    [0.98, 0.36, -1.35],
    [-0.98, 0.36, 1.35],
    [0.98, 0.36, 1.35],
  ];
  for (const [wx, wy, wz] of wheelPositions) {
    const w = new THREE.Mesh(wheelGeo, tireMat);
    w.position.set(wx, wy, wz);
    group.add(w);
    const r = new THREE.Mesh(rimGeo, chromeMat);
    r.position.set(wx, wy, wz);
    group.add(r);
  }

  if (type === 'sports') {
    // Low aerodynamic wedge chassis
    const body = new THREE.Mesh(unitBox, paintMat);
    body.scale.set(2.05, 0.52, 4.4);
    body.position.set(0, 0.56, 0);
    body.castShadow = true;
    chassisGroup.add(body);

    // Sleek dark glass canopy
    const cabin = new THREE.Mesh(unitBox, glassMat);
    cabin.scale.set(1.68, 0.46, 2.1);
    cabin.position.set(0, 0.98, 0.15);
    chassisGroup.add(cabin);

    // Roof cap
    const roof = new THREE.Mesh(unitBox, paintMat);
    roof.scale.set(1.58, 0.08, 1.5);
    roof.position.set(0, 1.22, 0.2);
    chassisGroup.add(roof);

    // Rear spoiler wing & struts
    const wing = new THREE.Mesh(unitBox, paintMat);
    wing.scale.set(1.98, 0.08, 0.42);
    wing.position.set(0, 1.12, 1.95);
    chassisGroup.add(wing);

    const strutL = new THREE.Mesh(unitBox, chromeMat);
    strutL.scale.set(0.08, 0.32, 0.25);
    strutL.position.set(-0.65, 0.94, 1.95);
    chassisGroup.add(strutL);

    const strutR = new THREE.Mesh(unitBox, chromeMat);
    strutR.scale.set(0.08, 0.32, 0.25);
    strutR.position.set(0.65, 0.94, 1.95);
    chassisGroup.add(strutR);

    // Front splitter
    const splitter = new THREE.Mesh(unitBox, chromeMat);
    splitter.scale.set(2.08, 0.1, 0.3);
    splitter.position.set(0, 0.34, -2.12);
    chassisGroup.add(splitter);
  } else if (type === 'pickup') {
    // High-clearance pickup chassis
    const lowerBody = new THREE.Mesh(unitBox, paintMat);
    lowerBody.scale.set(2.1, 0.68, 4.5);
    lowerBody.position.set(0, 0.68, 0);
    lowerBody.castShadow = true;
    chassisGroup.add(lowerBody);

    // Forward cab
    const cabGlass = new THREE.Mesh(unitBox, glassMat);
    cabGlass.scale.set(1.85, 0.62, 1.65);
    cabGlass.position.set(0, 1.28, -0.45);
    chassisGroup.add(cabGlass);

    const cabRoof = new THREE.Mesh(unitBox, paintMat);
    cabRoof.scale.set(1.88, 0.12, 1.7);
    cabRoof.position.set(0, 1.62, -0.45);
    chassisGroup.add(cabRoof);

    // Chrome bullbar & rollbar
    const bullbar = new THREE.Mesh(unitBox, chromeMat);
    bullbar.scale.set(1.95, 0.45, 0.18);
    bullbar.position.set(0, 0.65, -2.32);
    chassisGroup.add(bullbar);

    const rollbar = new THREE.Mesh(unitBox, chromeMat);
    rollbar.scale.set(1.82, 0.58, 0.16);
    rollbar.position.set(0, 1.28, 0.55);
    chassisGroup.add(rollbar);
  } else {
    // Compact coupe or Patrol cruiser
    const body = new THREE.Mesh(unitBox, paintMat);
    body.scale.set(1.94, 0.58, 4.15);
    body.position.set(0, 0.6, 0);
    body.castShadow = true;
    chassisGroup.add(body);

    const cabin = new THREE.Mesh(unitBox, glassMat);
    cabin.scale.set(1.66, 0.52, 2.05);
    cabin.position.set(0, 1.08, 0.1);
    chassisGroup.add(cabin);

    const roofMat =
      type === 'patrol'
        ? new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.3 })
        : paintMat;
    const roof = new THREE.Mesh(unitBox, roofMat);
    roof.scale.set(1.62, 0.1, 1.75);
    roof.position.set(0, 1.36, 0.1);
    chassisGroup.add(roof);

    const bumperF = new THREE.Mesh(unitBox, chromeMat);
    bumperF.scale.set(1.98, 0.16, 0.2);
    bumperF.position.set(0, 0.42, -2.08);
    chassisGroup.add(bumperF);
  }

  // Headlights & Taillights for all 4-wheel vehicles
  const hlLeft = new THREE.Mesh(unitBox, headlightMat);
  hlLeft.scale.set(0.38, 0.18, 0.1);
  hlLeft.position.set(-0.66, 0.64, -2.12);
  chassisGroup.add(hlLeft);

  const hlRight = new THREE.Mesh(unitBox, headlightMat);
  hlRight.scale.set(0.38, 0.18, 0.1);
  hlRight.position.set(0.66, 0.64, -2.12);
  chassisGroup.add(hlRight);

  const tlLeft = new THREE.Mesh(unitBox, taillightMat);
  tlLeft.scale.set(0.42, 0.18, 0.1);
  tlLeft.position.set(-0.66, 0.64, 2.12);
  chassisGroup.add(tlLeft);

  const tlRight = new THREE.Mesh(unitBox, taillightMat);
  tlRight.scale.set(0.42, 0.18, 0.1);
  tlRight.position.set(0.66, 0.64, 2.12);
  chassisGroup.add(tlRight);

  if (type === 'patrol') {
    // White doors stripe + Roof siren lightbar
    const doorMat = new THREE.MeshStandardMaterial({
      color: 0xf8fafc,
      roughness: 0.3,
    });
    const doors = new THREE.Mesh(unitBox, doorMat);
    doors.scale.set(1.98, 0.46, 1.6);
    doors.position.set(0, 0.6, 0);
    chassisGroup.add(doors);

    const sirenRedMat = new THREE.MeshStandardMaterial({
      color: 0xef4444,
      emissive: 0xef4444,
      emissiveIntensity: 2.0,
    });
    const sirenBlueMat = new THREE.MeshStandardMaterial({
      color: 0x06b6d4,
      emissive: 0x06b6d4,
      emissiveIntensity: 2.0,
    });

    const sirenLeft = new THREE.Mesh(unitBox, sirenRedMat);
    sirenLeft.scale.set(0.55, 0.16, 0.24);
    sirenLeft.position.set(-0.32, 1.48, 0);
    chassisGroup.add(sirenLeft);

    const sirenRight = new THREE.Mesh(unitBox, sirenBlueMat);
    sirenRight.scale.set(0.55, 0.16, 0.24);
    sirenRight.position.set(0.32, 1.48, 0);
    chassisGroup.add(sirenRight);

    return { group, chassisGroup, paintMat, sirenLeft, sirenRight };
  }

  return { group, chassisGroup, paintMat };
}

/**
 * Procedural Building Window Texture with SRGBColorSpace and Max Anisotropy
 */
export function createBuildingWindowTexture(
  renderer: THREE.WebGLRenderer,
  neonHex: string,
): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 128;
  canvas.height = 256;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = '#0f172a';
  ctx.fillRect(0, 0, 128, 256);

  // Draw lit and unlit art-deco window grid
  for (let row = 0; row < 16; row++) {
    for (let col = 0; col < 6; col++) {
      const lit = (row * 7 + col * 13) % 5 !== 0;
      if (lit) {
        ctx.fillStyle = (row + col) % 4 === 0 ? neonHex : '#fef08a';
      } else {
        ctx.fillStyle = '#1e293b';
      }
      ctx.fillRect(10 + col * 19, 10 + row * 15, 13, 9);
    }
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.anisotropy = renderer.capabilities.getMaxAnisotropy();
  return tex;
}

/**
 * Procedural Asphalt Road Texture with lane markings
 */
export function createRoadTexture(
  renderer: THREE.WebGLRenderer,
): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 128;
  canvas.height = 128;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = '#1e2330';
  ctx.fillRect(0, 0, 128, 128);

  // Subtle asphalt grain
  ctx.fillStyle = '#252b3b';
  for (let i = 0; i < 120; i++) {
    const rx = (i * 37) % 128;
    const ry = (i * 73) % 128;
    ctx.fillRect(rx, ry, 2, 2);
  }

  // Side curb neon/amber lines
  ctx.fillStyle = '#334155';
  ctx.fillRect(0, 0, 6, 128);
  ctx.fillRect(122, 0, 6, 128);

  // Dashed yellow center line
  ctx.fillStyle = '#f59e0b';
  ctx.fillRect(62, 16, 4, 40);
  ctx.fillRect(62, 80, 4, 40);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.anisotropy = renderer.capabilities.getMaxAnisotropy();
  return tex;
}
