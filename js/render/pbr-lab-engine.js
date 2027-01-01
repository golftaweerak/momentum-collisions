/**
 * Momentum & Collisions 3D Lab Apparatus Engine (v3)
 * Consumes shared offline engine: ../../share/realworld/physics-lab-core.js?v=13
 *   - True 1:1 Retina DPR compositing (zero blur/aliasing)
 *   - ACESFilmicToneMapping (1.12) + PCFSoftShadowMap on Matte Dark Slate Bench
 *   - Anodized Aluminum & Woven Carbon-Fiber Crash Sled with Dynamic Helical Coils
 *   - Multi-tier Crumple Attenuator + Laser Digital Photogates
 *   - Closer balanced camera framing across all 5 apparatus scenes
 */

import * as THREE from '../../share/vendor/three.module.min.js';
import { clamp } from '../../share/realworld/diorama-core.js?v=13';
import {
  getPhysicsRenderer,
  getPhysicsStudioEnvMap,
  compositeRetinaWebGL,
  createLabStudioLights,
  createLabBenchSurface,
  setBenchTheme,
  makeHighResRulerTexture,
  makeCarbonWeaveTexture,
  makeConcreteHazardTexture,
  makeWoodTexture,
  makeTableGridTexture,
  makeBallTexture,
  makeProtractorTexture,
  createDynamicHelicalCoil,
  createDigitalPhotogate,
  createBrassMassStack,
  positionOrbitCamera,
  projectPoint,
  projectVec3D,
  disposeThreeScene,
  registerPhysicsSceneDisposer,
  disposePhysicsLabCore
} from '../../share/realworld/physics-lab-core.js?v=13';
import { createOrbitRibbon3D, updateOrbitRibbon3D } from '../../share/realworld/trajectory-ribbons-3d.js?v=13';

const scenes = {
  impulse: null,
  airtrack: null,
  billiard: null,
  cradle: null,
  ballistic: null
};

// =========================================================================
// SCENE 1: ENGINEERING CRASH TEST SLED & MULTI-TIER CRUMPLE BARRIER
// =========================================================================
function getImpulseScene(renderer) {
  if (scenes.impulse) return scenes.impulse;
  const scene = new THREE.Scene();
  scene.environment = getPhysicsStudioEnvMap(renderer);
  createLabStudioLights(scene, { shadowSpan: 4.8 });
  const bench = createLabBenchSurface(renderer, { width: 15, depth: 9, y: -0.78 });
  scene.add(bench);

  const camera = new THREE.PerspectiveCamera(35, 1.6, 0.1, 60);

  const alumMat = new THREE.MeshStandardMaterial({ color: 0xc2cddb, metalness: 0.90, roughness: 0.20 });
  const darkSteel = new THREE.MeshStandardMaterial({ color: 0x1e293b, metalness: 0.78, roughness: 0.30 });
  const carbonMat = new THREE.MeshStandardMaterial({ map: makeCarbonWeaveTexture(renderer), metalness: 0.38, roughness: 0.34 });
  const podMat = new THREE.MeshStandardMaterial({ color: 0x0284c7, metalness: 0.52, roughness: 0.24 });
  const concreteMat = new THREE.MeshStandardMaterial({ map: makeConcreteHazardTexture(renderer), metalness: 0.05, roughness: 0.86 });
  const crumpleMat = new THREE.MeshStandardMaterial({ color: 0xf59e0b, emissive: 0x7c2d12, emissiveIntensity: 0.0, metalness: 0.65, roughness: 0.26 });
  const springSteelMat = new THREE.MeshStandardMaterial({ color: 0xe2e8f0, metalness: 0.95, roughness: 0.14 });
  const tireMat = new THREE.MeshStandardMaterial({ color: 0x111827, metalness: 0.08, roughness: 0.78 });
  const rimMat = new THREE.MeshStandardMaterial({ color: 0xf1f5f9, metalness: 0.96, roughness: 0.10 });

  // Aluminum rail + 2K crisp ruler + flanged legs
  const rail = new THREE.Mesh(new THREE.BoxGeometry(6.8, 0.22, 1.28), alumMat);
  rail.position.set(0, -0.11, 0);
  rail.receiveShadow = true;
  rail.castShadow = true;
  const rulerStrip = new THREE.Mesh(
    new THREE.PlaneGeometry(6.6, 0.20),
    new THREE.MeshStandardMaterial({ map: makeHighResRulerTexture(renderer), roughness: 0.45, metalness: 0.12 })
  );
  rulerStrip.position.set(0, -0.11, 0.65);
  scene.add(rail, rulerStrip);

  [-2.8, 0, 2.8].forEach((lx) => {
    const leg = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.56, 1.05), darkSteel);
    leg.position.set(lx, -0.49, 0);
    leg.castShadow = true;
    const foot = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.06, 1.38), darkSteel);
    foot.position.set(lx, -0.75, 0);
    foot.castShadow = true;
    foot.receiveShadow = true;
    scene.add(leg, foot);
  });

  // Digital laser photogate positioned safely away from sled roll-cage during impact
  const photogate = createDigitalPhotogate({ x: -0.55, zSpan: 1.34, height: 1.24, yBase: 0, frameMat: darkSteel });
  scene.add(photogate.group);

  // Reinforced concrete barrier with buttresses
  const wallX = 2.55;
  const wall = new THREE.Mesh(new THREE.BoxGeometry(0.48, 1.52, 1.62), concreteMat);
  wall.position.set(wallX + 0.24, 0.76, 0);
  wall.castShadow = true;
  wall.receiveShadow = true;
  const flange = new THREE.Mesh(new THREE.BoxGeometry(0.76, 0.10, 1.72), darkSteel);
  flange.position.set(wallX + 0.30, 0.05, 0);
  flange.receiveShadow = true;
  [-0.58, 0.58].forEach((bz) => {
    const rib = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.96, 0.14), darkSteel);
    rib.position.set(wallX + 0.54, 0.48, bz);
    rib.rotation.z = 0.22;
    rib.castShadow = true;
    scene.add(rib);
  });
  scene.add(wall, flange);

  // Multi-tier attenuator: plastic ribbed crumple blocks (e <= 0.65) OR elastic helical springs (e > 0.65)
  const crumpleGroup = new THREE.Group();
  const coilGroup = new THREE.Group();
  const coilA = createDynamicHelicalCoil({ coils: 6, radius: 0.135, wireRadius: 0.026, length: 0.74, material: springSteelMat });
  coilA.mesh.position.set(wallX - 0.74, 0.38, -0.27);
  const coilB = createDynamicHelicalCoil({ coils: 6, radius: 0.135, wireRadius: 0.026, length: 0.74, material: springSteelMat });
  coilB.mesh.position.set(wallX - 0.74, 0.38, 0.27);
  coilGroup.add(coilA.mesh, coilB.mesh);

  const accordionBlocks = [];
  const accordionMat = new THREE.MeshStandardMaterial({ color: 0xd97706, emissive: 0x7c2d12, emissiveIntensity: 0.0, metalness: 0.55, roughness: 0.36 });
  for (let i = 0; i < 3; i += 1) {
    const seg = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.56 - i * 0.03, 0.96 - i * 0.06), accordionMat);
    seg.castShadow = true;
    seg.receiveShadow = true;
    crumpleGroup.add(seg);
    accordionBlocks.push(seg);
  }

  const plateFront = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.70, 1.14), crumpleMat);
  plateFront.position.set(wallX - 0.74, 0.38, 0);
  plateFront.castShadow = true;
  const plateMid = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.62, 1.02), darkSteel);
  plateMid.position.set(wallX - 0.38, 0.38, 0);
  plateMid.castShadow = true;
  crumpleGroup.add(coilGroup, plateFront, plateMid);
  scene.add(crumpleGroup);

  // Engineering Anodized Aluminum & Carbon-Fiber Crash Test Sled
  const cart = new THREE.Group();
  const chassisShape = new THREE.Shape();
  chassisShape.moveTo(-0.66, 0.19);
  chassisShape.lineTo(0.62, 0.19);
  chassisShape.lineTo(0.62, 0.36);
  chassisShape.lineTo(0.42, 0.44);
  chassisShape.lineTo(-0.60, 0.44);
  chassisShape.lineTo(-0.68, 0.34);
  chassisShape.closePath();
  const chassisGeo = new THREE.ExtrudeGeometry(chassisShape, { depth: 0.74, bevelEnabled: true, bevelThickness: 0.025, bevelSize: 0.025, bevelSegments: 2 });
  chassisGeo.translate(0, 0, -0.37);
  const chassis = new THREE.Mesh(chassisGeo, alumMat);
  chassis.castShadow = true;
  chassis.receiveShadow = true;

  // Carbon-fiber upper deck
  const deck = new THREE.Mesh(new THREE.BoxGeometry(1.06, 0.06, 0.72), carbonMat);
  deck.position.set(-0.08, 0.46, 0);
  deck.castShadow = true;

  // Technical telemetry accelerometer pod (cobalt/amber accent)
  const pod = new THREE.Mesh(new THREE.BoxGeometry(0.40, 0.18, 0.48), podMat);
  pod.position.set(-0.18, 0.58, 0);
  pod.castShadow = true;
  const beacon = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.055, 0.06, 16), crumpleMat);
  beacon.position.set(-0.18, 0.70, 0);

  // Titanium roll-cage arch
  const cageCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(-0.48, 0.46, 0),
    new THREE.Vector3(-0.38, 0.88, 0),
    new THREE.Vector3(0.10, 0.88, 0),
    new THREE.Vector3(0.28, 0.46, 0)
  ]);
  const cageL = new THREE.Mesh(new THREE.TubeGeometry(cageCurve, 20, 0.032, 10, false), rimMat);
  cageL.position.z = 0.28;
  cageL.castShadow = true;
  const cageR = cageL.clone();
  cageR.position.z = -0.28;

  // Rigid steel struts (concrete / plastic mode) vs dynamic coil shock absorbers (elastic spring mode)
  const noseSpringL = createDynamicHelicalCoil({ coils: 4, radius: 0.055, wireRadius: 0.014, length: 0.24, material: springSteelMat });
  noseSpringL.mesh.position.set(0.60, 0.30, 0.22);
  const noseSpringR = createDynamicHelicalCoil({ coils: 4, radius: 0.055, wireRadius: 0.014, length: 0.24, material: springSteelMat });
  noseSpringR.mesh.position.set(0.60, 0.30, -0.22);
  const rigidNoseL = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.08, 0.08), darkSteel);
  rigidNoseL.position.set(0.67, 0.30, 0.22);
  rigidNoseL.castShadow = true;
  const rigidNoseR = rigidNoseL.clone();
  rigidNoseR.position.z = -0.22;
  const bumperBar = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.18, 0.78), darkSteel);
  bumperBar.position.set(0.81, 0.30, 0);
  bumperBar.castShadow = true;

  cart.add(chassis, deck, pod, beacon, cageL, cageR, noseSpringL.mesh, noseSpringR.mesh, rigidNoseL, rigidNoseR, bumperBar);

  [[-0.38, 0.42], [0.34, 0.42], [-0.38, -0.42], [0.34, -0.42]].forEach(([wx, wz]) => {
    const tire = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.16, 0.10, 24), tireMat);
    tire.rotation.x = Math.PI / 2;
    tire.position.set(wx, 0.16, wz);
    tire.castShadow = true;
    const rim = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.09, 0.11, 16), rimMat);
    rim.rotation.x = Math.PI / 2;
    rim.position.set(wx, 0.16, wz);
    cart.add(tire, rim);
  });
  scene.add(cart);

  scenes.impulse = {
    scene, camera, bench, wallX, wall, photogate,
    crumpleGroup, coilGroup, accordionBlocks, accordionMat, crumpleMat, coilA, coilB, plateFront, plateMid,
    cart, noseSpringL, noseSpringR, rigidNoseL, rigidNoseR, bumperBar
  };
  return scenes.impulse;
}

export function renderImpulseLab3D(ctx, rect, simData, state, cam, isDark = true) {
  const renderer = getPhysicsRenderer();
  if (!renderer) return { rendered: false, anchors: {} };

  const s = getImpulseScene(renderer);
  setBenchTheme(s.bench, isDark);
  const isCrumple = simData.wallType === 'crumple';
  const eVal = simData.summary?.restitution ?? 0.15;
  const isElasticSpring = isCrumple && eVal > 0.65;
  s.crumpleGroup.visible = isCrumple;
  s.coilGroup.visible = isElasticSpring;
  s.plateMid.visible = isElasticSpring;
  s.accordionBlocks.forEach((seg) => { seg.visible = isCrumple && !isElasticSpring; });

  // Sled nose hardware matches physical material (rigid struts on concrete/plastic, coils on elastic spring)
  s.noseSpringL.mesh.visible = isElasticSpring;
  s.noseSpringR.mesh.visible = isElasticSpring;
  s.rigidNoseL.visible = !isElasticSpring;
  s.rigidNoseR.visible = !isElasticSpring;

  const noseLen = isElasticSpring
    ? Math.max(0.14, 0.24 - simData.deformFrac * 0.08)
    : (isCrumple ? 0.14 : Math.max(0.10, 0.14 - simData.deformFrac * 0.035));
  if (isElasticSpring) {
    s.noseSpringL.updateLength(noseLen);
    s.noseSpringR.updateLength(noseLen);
  }
  // bumperBar has thickness 0.08 (half = 0.04) -> front face sits at 0.60 + noseLen + 0.07
  s.bumperBar.position.x = 0.60 + noseLen + 0.03;
  const sledFrontLocalX = 0.60 + noseLen + 0.07;

  // Enforce EXACT 0.000 m contact invariant between sled bumper face and barrier front face during impact
  const crushWorld = clamp(simData.deformM * 1.15, 0, isCrumple ? 0.50 : 0.04);
  const curLen = isCrumple ? Math.max(0.22, 0.74 - crushWorld) : 0;
  const barrierFrontX = isCrumple ? (s.wallX - curLen - 0.04) : s.wallX;
  const uncrushedFrontX = isCrumple ? (s.wallX - 0.74 - 0.04) : s.wallX;

  let cartX = uncrushedFrontX - sledFrontLocalX;
  if (simData.phase === 'approach') {
    cartX = uncrushedFrontX - sledFrontLocalX + simData.cartOffsetM * 0.60;
  } else if (simData.phase === 'impact') {
    cartX = barrierFrontX - sledFrontLocalX;
  } else {
    const reboundDelta = (simData.cartOffsetM - simData.deformM) * 0.60;
    cartX = barrierFrontX - sledFrontLocalX + reboundDelta;
  }
  s.cart.position.set(clamp(cartX, -2.65, barrierFrontX - sledFrontLocalX + 0.02), 0, 0);

  // Photogate red laser trigger when sled breaks beam at x = -0.55
  s.photogate.setTriggered(Math.abs(s.cart.position.x + 0.55) < 0.75);

  if (isCrumple) {
    s.plateFront.position.x = s.wallX - curLen;
    s.plateMid.position.x = s.wallX - curLen * 0.5;
    if (isElasticSpring) {
      s.coilA.updateLength(curLen);
      s.coilB.updateLength(curLen);
      s.coilA.mesh.position.x = s.wallX - curLen;
      s.coilB.mesh.position.x = s.wallX - curLen;
    } else {
      const segLen = Math.max(0.05, (curLen - 0.08) / 3);
      s.accordionBlocks.forEach((seg, idx) => {
        seg.scale.x = segLen / 0.18;
        seg.position.set(s.wallX - curLen + 0.06 + (idx + 0.5) * segLen, 0.36, 0);
      });
    }
    const glow = clamp(simData.deformFrac * 0.40, 0, 0.40);
    s.crumpleMat.emissiveIntensity = glow;
    s.accordionMat.emissiveIntensity = glow * 0.65;
  }

  const layers = state.layers || {};
  const cx = s.cart.position.x;
  const vDir = simData.vMs >= 0 ? [1, 0, 0] : [-1, 0, 0];
  const vLen = clamp(Math.abs(simData.vMs) * 0.095, 0, 1.80);
  const pLen = clamp(Math.abs(simData.momentum) / 14000, 0, 1.95);
  const fThreshold = Math.max(100, (simData.summary?.fMaxMag || 0) * 0.02);
  const fLen = simData.forceMag > fThreshold ? clamp(simData.forceMag / 340000, 0.35, 2.20) : 0;

  positionOrbitCamera(s.camera, [0.35, 0.52, 0], cam, 6.2, rect, 1.75);
  const __comp = compositeRetinaWebGL(ctx, renderer, s.scene, s.camera, rect);
  if (__comp && __comp.rendered === false) return { rendered: false, vectors: [], fbdLabels: [], anchors: {} };

  const eqLen = 0.72;
  const vX = state.showFBD ? (cx + vDir[0] * 0.34) : (cx - 0.1);
  const vY = state.showFBD ? 0.94 : 1.18;
  const pY = state.showFBD ? 1.30 : 1.54;
  const vZ = state.showFBD ? 0.48 : 0;
  const pZ = state.showFBD ? 0.48 : 0.08;
  const vectors = [];
  if (layers.showVelocityVec !== false && vLen > 0.08) {
    const vec = projectVec3D(s.camera, rect, [vX, vY, vZ], vDir, vLen, { kind: 'v', originDot: true });
    if (vec) vectors.push(vec);
  }
  if (layers.showMomentumVec !== false && pLen > 0.08) {
    const vec = projectVec3D(s.camera, rect, [vX, pY, pZ], vDir, pLen, { kind: 'p', originDot: true });
    if (vec) vectors.push(vec);
  }
  // Impulsive force F(t) appears STRICTLY during contact (zero horizontal force during free motion!)
  if (layers.showForceVec !== false && simData.phase === 'impact' && fLen > 0.08) {
    const vec = projectVec3D(s.camera, rect, [barrierFrontX, 0.42, 0.46], [-1, 0, 0], fLen, { kind: 'f', originDot: true, lineWidth: 2.5 });
    if (vec) vectors.push(vec);
  }
  const fbdLabels = [];
  if (state.showFBD) {
    const cm = [cx - 0.05, 0.44, 0.42];
    const nVec = projectVec3D(s.camera, rect, cm, [0, 1, 0], eqLen, { kind: 'n', originDot: true, lineWidth: 2.0 });
    const mgVec = projectVec3D(s.camera, rect, cm, [0, -1, 0], eqLen, { kind: 'mg', originDot: false, lineWidth: 2.0 });
    if (nVec) { vectors.push(nVec); fbdLabels.push({ text: 'N', sx: nVec.sx1 - 12 * vDir[0], sy: nVec.sy1, kind: 'n' }); }
    if (mgVec) { vectors.push(mgVec); fbdLabels.push({ text: 'mg', sx: mgVec.sx1 + 14, sy: mgVec.sy1, kind: 'mg' }); }
  }

  return {
    rendered: true,
    vectors,
    fbdLabels,
    anchors: {
      cart: projectPoint(s.camera, rect, cx - 0.1, -0.58, 0.56),
      wall: projectPoint(s.camera, rect, isCrumple ? s.wallX - 0.32 : s.wallX + 0.24, 1.78, 0),
      forceTip: simData.phase === 'impact' && fLen > 0.1 ? projectPoint(s.camera, rect, barrierFrontX - fLen, 0.68, 0.46) : null,
      velTip: vLen > 0.1 ? projectPoint(s.camera, rect, vX + vDir[0] * vLen, vY, vZ) : null,
      momTip: pLen > 0.1 ? projectPoint(s.camera, rect, vX + vDir[0] * pLen, pY + 0.16, pZ) : null
    }
  };
}

// =========================================================================
// SCENE 2: TRIANGULAR PRECISION AIR TRACK (1D COLLISIONS & EXPLOSION)
// =========================================================================
function getAirTrackScene(renderer) {
  if (scenes.airtrack) return scenes.airtrack;
  const scene = new THREE.Scene();
  scene.environment = getPhysicsStudioEnvMap(renderer);
  createLabStudioLights(scene, { shadowSpan: 4.8 });
  const bench = createLabBenchSurface(renderer, { width: 15, depth: 9, y: -0.72 });
  scene.add(bench);
  const camera = new THREE.PerspectiveCamera(35, 1.6, 0.1, 60);

  const trackMat = new THREE.MeshStandardMaterial({ color: 0xc2cddb, metalness: 0.90, roughness: 0.18 });
  const endStopMat = new THREE.MeshStandardMaterial({ color: 0x334155, metalness: 0.78, roughness: 0.28 });
  const g1Mat = new THREE.MeshStandardMaterial({ color: 0x4f46e5, metalness: 0.56, roughness: 0.22 });
  const g2Mat = new THREE.MeshStandardMaterial({ color: 0x0284c7, metalness: 0.56, roughness: 0.22 });
  const brassMat = new THREE.MeshStandardMaterial({ color: 0xf59e0b, metalness: 0.94, roughness: 0.15 });
  const springMat = new THREE.MeshStandardMaterial({ color: 0xe2e8f0, metalness: 0.95, roughness: 0.12 });

  const railProfile = new THREE.Shape();
  railProfile.moveTo(-0.48, -0.26);
  railProfile.lineTo(0.48, -0.26);
  railProfile.lineTo(0.44, -0.10);
  railProfile.lineTo(0.0, 0.16);
  railProfile.lineTo(-0.44, -0.10);
  railProfile.closePath();
  const railGeo = new THREE.ExtrudeGeometry(railProfile, { depth: 7.2, bevelEnabled: false });
  railGeo.rotateY(Math.PI / 2);
  railGeo.translate(-3.6, -0.14, 0);
  const rail = new THREE.Mesh(railGeo, trackMat);
  rail.castShadow = true;
  rail.receiveShadow = true;
  const ruler = new THREE.Mesh(
    new THREE.PlaneGeometry(6.8, 0.19),
    new THREE.MeshStandardMaterial({ map: makeHighResRulerTexture(renderer), roughness: 0.45, metalness: 0.12 })
  );
  ruler.position.set(0, -0.30, 0.49);
  scene.add(rail, ruler);

  [-2.6, 2.6].forEach((fx) => {
    const foot = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.34, 1.22), endStopMat);
    foot.position.set(fx, -0.55, 0);
    foot.castShadow = true;
    foot.receiveShadow = true;
    scene.add(foot);
  });
  [-3.45, 3.45].forEach((sx) => {
    const stop = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.58, 0.96), endStopMat);
    stop.position.set(sx, 0.24, 0);
    stop.castShadow = true;
    scene.add(stop);
  });

  const gateL = createDigitalPhotogate({ x: -1.05, zSpan: 1.08, height: 1.02, yBase: -0.12, frameMat: endStopMat });
  const gateR = createDigitalPhotogate({ x: 1.05, zSpan: 1.08, height: 1.02, yBase: -0.12, frameMat: endStopMat });
  scene.add(gateL.group, gateR.group);

  const makeGlider = (mat) => {
    const grp = new THREE.Group();
    const gliderProfile = new THREE.Shape();
    gliderProfile.moveTo(-0.36, 0.33);
    gliderProfile.lineTo(0.36, 0.33);
    gliderProfile.lineTo(0.36, -0.188);
    gliderProfile.lineTo(0.30, -0.152);
    gliderProfile.lineTo(0.0, 0.025);
    gliderProfile.lineTo(-0.30, -0.152);
    gliderProfile.lineTo(-0.36, -0.188);
    gliderProfile.closePath();
    const gliderGeo = new THREE.ExtrudeGeometry(gliderProfile, { depth: 0.86, bevelEnabled: false });
    gliderGeo.rotateY(Math.PI / 2);
    gliderGeo.translate(-0.43, 0, 0);
    const base = new THREE.Mesh(gliderGeo, mat);
    base.castShadow = true;
    base.receiveShadow = true;
    const fin = new THREE.Mesh(new THREE.BoxGeometry(0.20, 0.16, 0.04), springMat);
    fin.position.set(0, 0.41, -0.30);
    fin.castShadow = true;
    const massStack = createBrassMassStack(brassMat);
    massStack.position.set(0, 0.33, 0);
    const comDot = new THREE.Mesh(new THREE.SphereGeometry(0.055, 16, 16), new THREE.MeshBasicMaterial({ color: 0xfef08a }));
    comDot.position.set(0, 0.18, 0.375);
    grp.add(base, fin, massStack, comDot);
    grp.userData = { massStack };
    return grp;
  };

  const glider1 = makeGlider(g1Mat);
  const glider2 = makeGlider(g2Mat);
  scene.add(glider1, glider2);

  // Physically distinct couplers:
  // 1) midCoil (2B explosion spring ONLY)
  // 2) velcroLatch (2A sticky e <= 0.05)
  // 3) rubberDamper (2A partial inelastic 0.05 < e < 0.95)
  // 4) steelButtons (2A elastic e >= 0.95)
  const midCoil = createDynamicHelicalCoil({ coils: 6, radius: 0.10, wireRadius: 0.020, length: 0.36, material: springMat });
  midCoil.mesh.position.set(-0.18, 0.19, 0);
  scene.add(midCoil.mesh);

  const velcroMat = new THREE.MeshStandardMaterial({ color: 0x0f172a, metalness: 0.05, roughness: 0.95 });
  const velcro1 = new THREE.Mesh(new THREE.BoxGeometry(0.022, 0.24, 0.44), velcroMat);
  velcro1.position.set(0.435, 0.18, 0);
  const velcro2 = new THREE.Mesh(new THREE.BoxGeometry(0.022, 0.24, 0.44), velcroMat);
  velcro2.position.set(-0.435, 0.18, 0);
  glider1.add(velcro1);
  glider2.add(velcro2);

  const damperMat = new THREE.MeshStandardMaterial({ color: 0xd97706, metalness: 0.15, roughness: 0.72 });
  const rubberDamper = new THREE.Mesh(new THREE.CylinderGeometry(0.095, 0.105, 0.08, 18), damperMat);
  rubberDamper.rotation.z = Math.PI / 2;
  rubberDamper.position.set(0.47, 0.18, 0);
  glider1.add(rubberDamper);

  const steelBtn1 = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, 0.02, 16), springMat);
  steelBtn1.rotation.z = Math.PI / 2;
  steelBtn1.position.set(0.435, 0.18, 0);
  const steelBtn2 = steelBtn1.clone();
  steelBtn2.position.set(-0.435, 0.18, 0);
  glider1.add(steelBtn1);
  glider2.add(steelBtn2);

  scenes.airtrack = { scene, camera, bench, glider1, glider2, midCoil, velcro1, velcro2, rubberDamper, steelBtn1, steelBtn2, gateL, gateR };
  return scenes.airtrack;
}

export function renderAirTrack3D(ctx, rect, simData, state, cam, isDark, isExplosion = false) {
  const renderer = getPhysicsRenderer();
  if (!renderer) return { rendered: false, anchors: {} };

  const s = getAirTrackScene(renderer);
  setBenchTheme(s.bench, isDark);
  const m1 = isExplosion ? (state.expM1 ?? 2) : (state.m1 ?? 2);
  const m2 = isExplosion ? (state.expM2 ?? 6) : (state.m2 ?? 2);

  const stack1 = clamp(0.45 + m1 * 0.24, 0.45, 2.3);
  const stack2 = clamp(0.45 + m2 * 0.24, 0.45, 2.3);
  s.glider1.userData.massStack.scale.set(1, stack1, 1);
  s.glider2.userData.massStack.scale.set(1, stack2, 1);

  const gx2 = clamp(simData.x2, -2.06, 2.92);
  const gx1 = clamp(simData.x1, -2.92, gx2 - 0.86);
  s.glider1.position.set(gx1, 0, 0);
  s.glider2.position.set(gx2, 0, 0);

  s.gateL.setTriggered(Math.abs(s.glider1.position.x + 1.05) < 0.48 || Math.abs(s.glider2.position.x + 1.05) < 0.48);
  s.gateR.setTriggered(Math.abs(s.glider1.position.x - 1.05) < 0.48 || Math.abs(s.glider2.position.x - 1.05) < 0.48);

  const gap = Math.max(0.0, s.glider2.position.x - s.glider1.position.x - 0.86);
  const e1d = state.restitution1d ?? 1;
  const isSticky = !isExplosion && e1d <= 0.05;
  const isDamper = !isExplosion && e1d > 0.05 && e1d < 0.95;
  const isElastic = !isExplosion && e1d >= 0.95;

  s.velcro1.visible = isSticky;
  s.velcro2.visible = isSticky;
  s.rubberDamper.visible = isDamper;
  s.steelBtn1.visible = isElastic;
  s.steelBtn2.visible = isElastic;
  if (isDamper) {
    const padLen = Math.min(0.08, Math.max(0.015, gap));
    s.rubberDamper.scale.y = padLen / 0.08;
    s.rubberDamper.position.x = 0.43 + padLen * 0.5;
  }

  // Show helical coil spring ONLY in 2B Explosion mode (attached flush to Glider 1's right face!)
  s.midCoil.mesh.visible = isExplosion;
  if (isExplosion) {
    const f1Right = s.glider1.position.x + 0.43;
    const f2Left = s.glider2.position.x - 0.43;
    const gapWorld = Math.max(0.08, f2Left - f1Right);
    const len = simData.phase === 'primed'
      ? Math.min(0.18, gapWorld)
      : Math.min(gapWorld, clamp(gapWorld, 0.18, 0.42));
    s.midCoil.updateLength(len);
    s.midCoil.mesh.position.x = f1Right;
  }

  const layers = state.layers || {};
  const vScale = isExplosion ? 0.26 : 0.24;
  const pScale = 0.095;

  positionOrbitCamera(s.camera, [0, 0.30, 0], cam, 6.75, rect, 1.75);
  const __comp = compositeRetinaWebGL(ctx, renderer, s.scene, s.camera, rect);
  if (__comp && __comp.rendered === false) return { rendered: false, vectors: [], fbdLabels: [], anchors: {} };

  const g1Top = 0.54 + 0.20 * stack1;
  const g2Top = 0.54 + 0.20 * stack2;
  const vectors = [];
  const fbdLabels = [];

  const pushVec = (x, y, z, val, sc, show, kind) => {
    if (!show || Math.abs(val) <= 0.05) return null;
    const dir = val >= 0 ? [1, 0, 0] : [-1, 0, 0];
    const len = clamp(Math.abs(val) * sc, 0.24, 1.62);
    const vec = projectVec3D(s.camera, rect, [x, y, z], dir, len, { kind, originDot: true });
    if (vec) vectors.push(vec);
    return { sx: x + dir[0] * len, sy: y, sz: z };
  };

  const fbd1 = clamp(0.38 + m1 * 0.055, 0.44, 0.78);
  const fbd2 = clamp(0.38 + m2 * 0.055, 0.44, 0.78);
  const gDist = s.glider2.position.x - s.glider1.position.x;

  const pushGliderVec = (isLeft, gx, otherX, yBase, zPos, val, sc, show, kind) => {
    if (!show || Math.abs(val) <= 0.05) return null;
    const len = clamp(Math.abs(val) * sc, 0.24, 1.48);
    const dir = val >= 0 ? [1, 0, 0] : [-1, 0, 0];
    let sx = gx;
    if (state.showFBD) {
      if (isLeft) {
        if (val < 0) sx = gx - 0.30;
        else if (gDist > 1.45) sx = gx + 0.30;
        else sx = gx - 0.28 - len;
      } else {
        if (val > 0) sx = gx + 0.30;
        else if (gDist > 1.45) sx = gx - 0.30;
        else sx = gx + 0.28 + len;
      }
    }
    const vec = projectVec3D(s.camera, rect, [sx, yBase, zPos], dir, len, { kind, originDot: true });
    if (vec) vectors.push(vec);
    return { sx: sx + dir[0] * len, sy: yBase, sz: zPos };
  };

  const v1Y = state.showFBD ? 0.58 : (g1Top + 0.18);
  const p1Y = state.showFBD ? 0.88 : (g1Top + 0.50);
  const v2Y = state.showFBD ? 0.58 : (g2Top + 0.18);
  const p2Y = state.showFBD ? 0.88 : (g2Top + 0.50);
  const zV = state.showFBD ? 0.44 : 0;
  const zP = state.showFBD ? 0.44 : 0.12;

  const v1Tip = pushGliderVec(true, s.glider1.position.x, s.glider2.position.x, v1Y, zV, simData.v1, vScale, layers.showVelocityVec !== false, 'v');
  const v2Tip = pushGliderVec(false, s.glider2.position.x, s.glider1.position.x, v2Y, zV, simData.v2, vScale, layers.showVelocityVec !== false, 'v');
  const p1Tip = pushGliderVec(true, s.glider1.position.x, s.glider2.position.x, p1Y, zP, simData.p1, pScale, layers.showMomentumVec !== false, 'p');
  const p2Tip = pushGliderVec(false, s.glider2.position.x, s.glider1.position.x, p2Y, zP, simData.p2, pScale, layers.showMomentumVec !== false, 'p');

  if (state.showFBD) {
    const cm1 = [s.glider1.position.x, 0.24, 0.36];
    const cm2 = [s.glider2.position.x, 0.24, 0.36];
    const n1 = projectVec3D(s.camera, rect, cm1, [0, 1, 0], fbd1, { kind: 'n', originDot: true, lineWidth: 1.9 });
    const mg1 = projectVec3D(s.camera, rect, cm1, [0, -1, 0], fbd1, { kind: 'mg', lineWidth: 1.9 });
    const n2 = projectVec3D(s.camera, rect, cm2, [0, 1, 0], fbd2, { kind: 'n', originDot: true, lineWidth: 1.9 });
    const mg2 = projectVec3D(s.camera, rect, cm2, [0, -1, 0], fbd2, { kind: 'mg', lineWidth: 1.9 });
    if (n1) { vectors.push(n1); fbdLabels.push({ text: 'N1', sx: n1.sx1 - 12, sy: n1.sy1, kind: 'n' }); }
    if (mg1) { vectors.push(mg1); fbdLabels.push({ text: 'm1g', sx: mg1.sx1 - 14, sy: mg1.sy1, kind: 'mg' }); }
    if (n2) { vectors.push(n2); fbdLabels.push({ text: 'N2', sx: n2.sx1 + 12, sy: n2.sy1, kind: 'n' }); }
    if (mg2) { vectors.push(mg2); fbdLabels.push({ text: 'm2g', sx: mg2.sx1 + 16, sy: mg2.sy1, kind: 'mg' }); }

    // Newton's 3rd Law pair |F12| === |F21| strictly AT or AFTER contact (never pre-contact!)
    const inContact = isExplosion
      ? (simData.phase === 'separated' && simData.springCompress > 0.05)
      : (simData.phase === 'impact' || (e1d >= 0.99 && simData.tImpact > 0 && simData.tSec >= simData.tImpact && (simData.tSec - simData.tImpact) < 0.04 && (s.glider2.position.x - s.glider1.position.x) <= 0.96));
    if (inContact) {
      const fLen = 0.88; // exact equal magnitude even when m1 ≠ m2!
      const f21 = projectVec3D(s.camera, rect, [s.glider1.position.x + 0.43, 0.24, 0.36], [-1, 0, 0], fLen, { kind: 'f', originDot: true, lineWidth: 2.3 });
      const f12 = projectVec3D(s.camera, rect, [s.glider2.position.x - 0.43, 0.24, 0.36], [1, 0, 0], fLen, { kind: 'f', originDot: true, lineWidth: 2.3 });
      if (f21) { vectors.push(f21); fbdLabels.push({ text: 'F21', sx: f21.sx1 - 14, sy: f21.sy1 - 10, kind: 'f' }); }
      if (f12) { vectors.push(f12); fbdLabels.push({ text: 'F12', sx: f12.sx1 + 14, sy: f12.sy1 - 10, kind: 'f' }); }
    }
  }

  return {
    rendered: true,
    vectors,
    fbdLabels,
    anchors: {
      g1: projectPoint(s.camera, rect, s.glider1.position.x, -0.52, 0.40),
      g2: projectPoint(s.camera, rect, s.glider2.position.x, -0.52, 0.40),
      v1: v1Tip ? projectPoint(s.camera, rect, v1Tip.sx, v1Tip.sy - 0.12, v1Tip.sz) : null,
      v2: v2Tip ? projectPoint(s.camera, rect, v2Tip.sx, v2Tip.sy - 0.12, v2Tip.sz) : null,
      p1: p1Tip ? projectPoint(s.camera, rect, p1Tip.sx, p1Tip.sy + 0.18, p1Tip.sz) : null,
      p2: p2Tip ? projectPoint(s.camera, rect, p2Tip.sx, p2Tip.sy + 0.18, p2Tip.sz) : null
    }
  };
}

// =========================================================================
// SCENE 3A: 2D BILLIARD / AIR HOCKEY TABLE
// =========================================================================
function getBilliardScene(renderer) {
  if (scenes.billiard) return scenes.billiard;
  const scene = new THREE.Scene();
  scene.environment = getPhysicsStudioEnvMap(renderer);
  createLabStudioLights(scene, { shadowSpan: 4.4 });
  const bench = createLabBenchSurface(renderer, { width: 15, depth: 10, y: -0.26 });
  scene.add(bench);
  const camera = new THREE.PerspectiveCamera(35, 1.6, 0.1, 60);

  const railMat = new THREE.MeshStandardMaterial({ color: 0xc2cddb, metalness: 0.90, roughness: 0.18 });
  const brassMat = new THREE.MeshStandardMaterial({ color: 0xf59e0b, metalness: 0.94, roughness: 0.15 });
  const surfaceMat = new THREE.MeshStandardMaterial({ map: makeTableGridTexture(renderer, true), metalness: 0.08, roughness: 0.46 });

  const table = new THREE.Mesh(new THREE.BoxGeometry(6.4, 0.24, 3.6), surfaceMat);
  table.position.set(0, -0.12, 0);
  table.receiveShadow = true;
  table.castShadow = true;
  scene.add(table);

  const rTop = new THREE.Mesh(new THREE.BoxGeometry(6.64, 0.34, 0.14), railMat);
  rTop.position.set(0, 0.04, -1.87); rTop.castShadow = true;
  const rBot = rTop.clone(); rBot.position.z = 1.87;
  const rLeft = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.34, 3.6), railMat);
  rLeft.position.set(-3.27, 0.04, 0); rLeft.castShadow = true;
  const rRight = rLeft.clone(); rRight.position.x = 3.27;
  scene.add(rTop, rBot, rLeft, rRight);

  [[-3.27, -1.87], [3.27, -1.87], [-3.27, 1.87], [3.27, 1.87]].forEach(([cx, cz]) => {
    const cap = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.12, 0.36, 18), brassMat);
    cap.position.set(cx, 0.05, cz);
    cap.castShadow = true;
    scene.add(cap);
  });

  const ball1Mat = new THREE.MeshPhysicalMaterial({ map: makeBallTexture(renderer, '#4f46e5', '1'), metalness: 0.16, roughness: 0.07, clearcoat: 1.0, clearcoatRoughness: 0.04 });
  const ball2Mat = new THREE.MeshPhysicalMaterial({ map: makeBallTexture(renderer, '#e11d48', '2'), metalness: 0.16, roughness: 0.07, clearcoat: 1.0, clearcoatRoughness: 0.04 });
  const ball1 = new THREE.Mesh(new THREE.SphereGeometry(0.32, 36, 28), ball1Mat);
  ball1.rotation.y = Math.PI * 0.5;
  ball1.castShadow = true;
  const ball2 = new THREE.Mesh(new THREE.SphereGeometry(0.32, 36, 28), ball2Mat);
  ball2.rotation.y = Math.PI * 0.5;
  ball2.castShadow = true;
  scene.add(ball1, ball2);

  const aimRibbon = createOrbitRibbon3D(THREE, { maxPoints: 16, width: 0.055, color: 0xa5b4fc, tailColor: 0x818cf8, opacity: 0.78 });
  const aimPts = [{ x: -2.6, y: 0.032, z: 0 }, { x: 0.4, y: 0.032, z: 0 }];
  scene.add(aimRibbon);

  const aimRing = new THREE.Mesh(
    new THREE.RingGeometry(0.11, 0.16, 24),
    new THREE.MeshBasicMaterial({ color: 0xa5b4fc, side: THREE.DoubleSide, transparent: true, opacity: 0.72 })
  );
  aimRing.rotation.x = -Math.PI / 2;
  scene.add(aimRing);

  const traj1Ribbon = createOrbitRibbon3D(THREE, { maxPoints: 16, width: 0.062, color: 0x34d399, tailColor: 0x10b981, opacity: 0.88, taperHead: true });
  const traj1Pts = [{ x: 0, y: 0.036, z: 0 }, { x: 1, y: 0.036, z: 0 }];
  const traj2Ribbon = createOrbitRibbon3D(THREE, { maxPoints: 16, width: 0.062, color: 0x38bdf8, tailColor: 0x0284c7, opacity: 0.88, taperHead: true });
  const traj2Pts = [{ x: 0, y: 0.036, z: 0 }, { x: 1, y: 0.036, z: 0 }];
  scene.add(traj1Ribbon, traj2Ribbon);

  const rightAngleGeo = new THREE.BufferGeometry().setFromPoints([
    new THREE.Vector3(0, 0.045, 0), new THREE.Vector3(0.45, 0.045, 0), new THREE.Vector3(0.45, 0.045, 0.45)
  ]);
  const rightAngleMark = new THREE.Line(rightAngleGeo, new THREE.LineBasicMaterial({ color: 0xfef08a }));
  rightAngleMark.visible = false;
  scene.add(rightAngleMark);

  scenes.billiard = { scene, camera, bench, table, surfaceMat, ball1, ball2, aimRibbon, aimPts, aimRing, traj1Ribbon, traj1Pts, traj2Ribbon, traj2Pts, rightAngleMark };
  return scenes.billiard;
}

export function renderBilliard2DTable3D(ctx, rect, simData, state, cam, isDark) {
  const renderer = getPhysicsRenderer();
  if (!renderer) return { rendered: false, anchors: {} };

  const s = getBilliardScene(renderer);
  setBenchTheme(s.bench, isDark);
  const tex = makeTableGridTexture(renderer, isDark);
  if (s.surfaceMat.map !== tex) {
    s.surfaceMat.map = tex;
    s.surfaceMat.needsUpdate = true;
  }

  const sol = simData.solution;
  const r = sol.radius;
  const maxX = 3.20 - r;
  const maxZ = 1.80 - r;
  s.ball1.scale.setScalar(r / 0.32);
  s.ball2.scale.setScalar(r / 0.32);
  s.ball1.position.set(clamp(simData.x1, -maxX, maxX), r, clamp(simData.z1, -maxZ, maxZ));
  s.ball2.position.set(clamp(simData.x2, -maxX, maxX), r, clamp(simData.z2, -maxZ, maxZ));

  const aspectScale3A = rect.w / Math.max(1, rect.h) < 1.1 ? 1.16 : 1.0;
  positionOrbitCamera(s.camera, [0, 0.08, 0], { yawDeg: cam.yawDeg ?? -6, pitchDeg: cam.pitchDeg ?? 52, zoom: cam.zoom ?? 1.0 }, 5.7 * aspectScale3A, rect, 1.65);

  const ix = simData.contactX1 ?? simData.contactX;
  const iz = simData.contactZ1 ?? simData.contactZ;
  s.aimPts[0].x = -2.6; s.aimPts[0].y = 0.032; s.aimPts[0].z = sol.b;
  s.aimPts[1].x = ix; s.aimPts[1].y = 0.032; s.aimPts[1].z = sol.b;
  updateOrbitRibbon3D(s.aimRibbon, s.aimPts, { cameraPos: s.camera.position });
  s.aimRing.position.set(-1.6, 0.04, sol.b);
  s.aimRing.visible = simData.phase === 'approach';

  const layers = state.layers || {};
  // Smooth post-collision trajectory ribbons intersecting at Ball 1's exact impact center
  if (simData.phase === 'after' && sol.speed1 > 0.05 && sol.speed2 > 0.05) {
    const u1x = sol.v1x / sol.speed1; const u1z = sol.v1z / sol.speed1;
    const u2x = sol.v2x / sol.speed2; const u2z = sol.v2z / sol.speed2;
    const rayLen = 2.1;
    s.traj1Pts[0].x = ix; s.traj1Pts[0].y = 0.036; s.traj1Pts[0].z = iz;
    s.traj1Pts[1].x = clamp(ix + u1x * rayLen, -3.15, 3.15); s.traj1Pts[1].y = 0.036; s.traj1Pts[1].z = clamp(iz + u1z * rayLen, -1.75, 1.75);
    updateOrbitRibbon3D(s.traj1Ribbon, s.traj1Pts, { cameraPos: s.camera.position });

    s.traj2Pts[0].x = ix; s.traj2Pts[0].y = 0.036; s.traj2Pts[0].z = iz;
    s.traj2Pts[1].x = clamp(ix + u2x * rayLen, -3.15, 3.15); s.traj2Pts[1].y = 0.036; s.traj2Pts[1].z = clamp(iz + u2z * rayLen, -1.75, 1.75);
    updateOrbitRibbon3D(s.traj2Ribbon, s.traj2Pts, { cameraPos: s.camera.position });

    if (sol.isRightAngle) {
      const k = 0.44;
      const raPos = s.rightAngleMark.geometry.attributes.position;
      raPos.setXYZ(0, ix + u1x * k, 0.05, iz + u1z * k);
      raPos.setXYZ(1, ix + (u1x + u2x) * k, 0.05, iz + (u1z + u2z) * k);
      raPos.setXYZ(2, ix + u2x * k, 0.05, iz + u2z * k);
      raPos.needsUpdate = true;
      s.rightAngleMark.visible = true;
    } else {
      s.rightAngleMark.visible = false;
    }
  } else {
    s.traj1Ribbon.visible = false;
    s.traj2Ribbon.visible = false;
    s.rightAngleMark.visible = false;
  }

  const __comp = compositeRetinaWebGL(ctx, renderer, s.scene, s.camera, rect);
  if (__comp && __comp.rendered === false) return { rendered: false, vectors: [], fbdLabels: [], anchors: {} };

  const vectors = [];
  const fbdLabels = [];
  const pushVec2 = (ox, oz, y, vx, vz, sc, lateralOffset, show, kind) => {
    const mag = Math.hypot(vx, vz);
    if (!show || mag <= 0.08) return null;
    const len = clamp(mag * sc, 0.25, 1.95);
    const ux = vx / mag;
    const uz = vz / mag;
    const sx = ox + (-uz) * lateralOffset;
    const sz = oz + ux * lateralOffset;
    const vec = projectVec3D(s.camera, rect, [sx, y, sz], [ux, 0, uz], len, { kind, originDot: true });
    if (vec) vectors.push(vec);
    return { x: sx + ux * len, z: sz + uz * len, y };
  };

  const t1v = pushVec2(s.ball1.position.x, s.ball1.position.z, r + 0.08, simData.v1x, simData.v1z, 0.32, -0.09, layers.showVelocityVec !== false, 'v');
  const t2v = pushVec2(s.ball2.position.x, s.ball2.position.z, r + 0.08, simData.v2x, simData.v2z, 0.32, -0.09, layers.showVelocityVec !== false, 'v');
  pushVec2(s.ball1.position.x, s.ball1.position.z, r + 0.24, simData.v1x * sol.m1, simData.v1z * sol.m1, 0.25, 0.09, layers.showMomentumVec !== false, 'p');
  pushVec2(s.ball2.position.x, s.ball2.position.z, r + 0.24, simData.v2x * sol.m2, simData.v2z * sol.m2, 0.25, 0.09, layers.showMomentumVec !== false, 'p');

  const topViewFbdAnchors = [];
  if (state.showFBD) {
    if ((cam.pitchDeg ?? 52) >= 50) {
      const a1 = projectPoint(s.camera, rect, s.ball1.position.x - 0.56, r, s.ball1.position.z + 0.42);
      const a2 = projectPoint(s.camera, rect, s.ball2.position.x + 0.56, r, s.ball2.position.z + 0.42);
      if (a1) topViewFbdAnchors.push(a1);
      if (a2) topViewFbdAnchors.push(a2);
    } else {
      const fbd1 = clamp(0.42 + sol.m1 * 0.14, 0.46, 0.90);
      const fbd2 = clamp(0.42 + sol.m2 * 0.14, 0.46, 0.90);
      const n1 = projectVec3D(s.camera, rect, [s.ball1.position.x, r, s.ball1.position.z], [0, 1, 0], fbd1, { kind: 'n', originDot: true, lineWidth: 1.9 });
      const mg1 = projectVec3D(s.camera, rect, [s.ball1.position.x, r, s.ball1.position.z], [0, -1, 0], fbd1, { kind: 'mg', lineWidth: 1.9 });
      const n2 = projectVec3D(s.camera, rect, [s.ball2.position.x, r, s.ball2.position.z], [0, 1, 0], fbd2, { kind: 'n', originDot: true, lineWidth: 1.9 });
      const mg2 = projectVec3D(s.camera, rect, [s.ball2.position.x, r, s.ball2.position.z], [0, -1, 0], fbd2, { kind: 'mg', lineWidth: 1.9 });
      if (n1) { vectors.push(n1); fbdLabels.push({ text: 'N1', sx: n1.sx1 + 12, sy: n1.sy1, kind: 'n' }); }
      if (mg1) { vectors.push(mg1); fbdLabels.push({ text: 'm1g', sx: mg1.sx1 + 14, sy: mg1.sy1, kind: 'mg' }); }
      if (n2) { vectors.push(n2); fbdLabels.push({ text: 'N2', sx: n2.sx1 + 12, sy: n2.sy1, kind: 'n' }); }
      if (mg2) { vectors.push(mg2); fbdLabels.push({ text: 'm2g', sx: mg2.sx1 + 14, sy: mg2.sy1, kind: 'mg' }); }
    }

    // Equal-and-opposite contact impulse pair strictly AT or AFTER contact (never pre-contact!)
    if (simData.tImpact > 0 && simData.tSec >= simData.tImpact && (simData.tSec - simData.tImpact) < 0.045) {
      const fLen = 0.85;
      const f21 = projectVec3D(s.camera, rect, [simData.contactX, r, simData.contactZ], [-sol.nx, 0, -sol.nz], fLen, { kind: 'f', originDot: true, lineWidth: 2.3 });
      const f12 = projectVec3D(s.camera, rect, [simData.contactX, r, simData.contactZ], [sol.nx, 0, sol.nz], fLen, { kind: 'f', originDot: true, lineWidth: 2.3 });
      if (f21) { vectors.push(f21); fbdLabels.push({ text: 'F21', sx: f21.sx1 - 12, sy: f21.sy1 - 10, kind: 'f' }); }
      if (f12) { vectors.push(f12); fbdLabels.push({ text: 'F12', sx: f12.sx1 + 12, sy: f12.sy1 - 10, kind: 'f' }); }
    }
  }

  return {
    rendered: true,
    vectors,
    fbdLabels,
    topViewFbdAnchors,
    anchors: {
      b1: projectPoint(s.camera, rect, s.ball1.position.x, r + 0.36, s.ball1.position.z),
      b2: projectPoint(s.camera, rect, s.ball2.position.x, r + 0.36, s.ball2.position.z),
      v1: t1v ? projectPoint(s.camera, rect, t1v.x, t1v.y + 0.14, t1v.z) : null,
      v2: t2v ? projectPoint(s.camera, rect, t2v.x, t2v.y + 0.14, t2v.z) : null,
      contact: projectPoint(s.camera, rect, ix, 0.28, iz),
      aimHandle: projectPoint(s.camera, rect, -1.6, 0.12, sol.b)
    }
  };
}

// =========================================================================
// SCENE 3B: CHROME NEWTON'S CRADLE (CURVED TUBULAR STEEL ARCHES)
// =========================================================================
function getCradleScene(renderer) {
  if (scenes.cradle) return scenes.cradle;
  const scene = new THREE.Scene();
  scene.environment = getPhysicsStudioEnvMap(renderer);
  createLabStudioLights(scene, { shadowSpan: 3.6 });
  const bench = createLabBenchSurface(renderer, { width: 14, depth: 9, y: -1.28 });
  scene.add(bench);
  const camera = new THREE.PerspectiveCamera(35, 1.6, 0.1, 60);

  const brushedSteel = new THREE.MeshStandardMaterial({ color: 0xd7e1ec, metalness: 0.94, roughness: 0.15 });
  const baseMat = new THREE.MeshStandardMaterial({ color: 0x1e293b, metalness: 0.42, roughness: 0.32 });
  const brassMat = new THREE.MeshStandardMaterial({ color: 0xf59e0b, metalness: 0.94, roughness: 0.16 });
  const chromeMat = new THREE.MeshPhysicalMaterial({ color: 0xecf2f8, metalness: 0.98, roughness: 0.04, clearcoat: 1.0, clearcoatRoughness: 0.02 });
  const wireMat = new THREE.LineBasicMaterial({ color: 0xcbd5e1, transparent: true, opacity: 0.72 });

  const plinthBot = new THREE.Mesh(new THREE.BoxGeometry(4.36, 0.14, 1.68), baseMat);
  plinthBot.position.set(0, -1.20, 0);
  plinthBot.receiveShadow = true;
  plinthBot.castShadow = true;
  const plinthTop = new THREE.Mesh(new THREE.BoxGeometry(4.16, 0.12, 1.48), baseMat);
  plinthTop.position.set(0, -1.07, 0);
  plinthTop.receiveShadow = true;
  plinthTop.castShadow = true;
  const plate = new THREE.Mesh(new THREE.BoxGeometry(1.12, 0.08, 0.03), brassMat);
  plate.position.set(0, -1.16, 0.84);
  scene.add(plinthBot, plinthTop, plate);

  const barY = 1.15;
  [-0.60, 0.60].forEach((bz) => {
    const archCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(-1.92, -1.02, bz),
      new THREE.Vector3(-1.92, 0.86, bz),
      new THREE.Vector3(-1.66, barY, bz),
      new THREE.Vector3(1.66, barY, bz),
      new THREE.Vector3(1.92, 0.86, bz),
      new THREE.Vector3(1.92, -1.02, bz)
    ]);
    const arch = new THREE.Mesh(new THREE.TubeGeometry(archCurve, 48, 0.050, 14, false), brushedSteel);
    arch.castShadow = true;
    scene.add(arch);
  });

  const ballR = 0.235;
  const ropeL = 1.78;
  const balls = [];
  const wires = [];
  for (let i = 0; i < 5; i += 1) {
    const x0 = (i - 2) * (ballR * 2 + 0.008);
    const mesh = new THREE.Mesh(new THREE.SphereGeometry(ballR, 36, 28), chromeMat);
    mesh.position.set(x0, barY - ropeL, 0);
    mesh.castShadow = true;
    scene.add(mesh);
    balls.push({ mesh, x0, ropeL, barY });

    const wg = new THREE.BufferGeometry().setFromPoints([
      new THREE.Vector3(x0, barY, -0.60),
      new THREE.Vector3(x0, barY - ropeL, 0),
      new THREE.Vector3(x0, barY, 0.60)
    ]);
    const wl = new THREE.Line(wg, wireMat);
    scene.add(wl);
    wires.push(wl);
  }

  scenes.cradle = { scene, camera, bench, balls, wires, barY, ropeL, ballR };
  return scenes.cradle;
}

export function renderNewtonsCradle3D(ctx, rect, simData, state, cam, isDark = true) {
  const renderer = getPhysicsRenderer();
  if (!renderer) return { rendered: false, anchors: {} };

  const s = getCradleScene(renderer);
  setBenchTheme(s.bench, isDark);
  const showV = state.layers?.showVelocityVec !== false;

  for (let i = 0; i < 5; i += 1) {
    const ang = simData.angles[i] || 0;
    const b = s.balls[i];
    const bx = b.x0 + Math.sin(ang) * b.ropeL;
    const by = b.barY - Math.cos(ang) * b.ropeL;
    b.mesh.position.set(bx, by, 0);

    const wp = s.wires[i].geometry.attributes.position;
    wp.setXYZ(1, bx, by, 0);
    wp.needsUpdate = true;
  }

  const aspectScale3B = rect.w / Math.max(1, rect.h) < 1.1 ? 1.16 : 1.0;
  const dist = (state.cradleMode === 'hypothetical-wrong' ? 5.65 : 5.05) * aspectScale3B;
  positionOrbitCamera(s.camera, [0, 0.06, 0], cam, dist, rect, 1.55);
  const __comp = compositeRetinaWebGL(ctx, renderer, s.scene, s.camera, rect);
  if (__comp && __comp.rendered === false) return { rendered: false, vectors: [], fbdLabels: [], anchors: {} };

  const vectors = [];
  const fbdLabels = [];
  const sol = simData.solution;
  for (let i = 0; i < 5; i += 1) {
    const ang = simData.angles[i] || 0;
    const vel = simData.vels[i] || 0;
    const bx = s.balls[i].mesh.position.x;
    const by = s.balls[i].mesh.position.y;
    if (showV && Math.abs(vel) > 0.12) {
      const len = clamp(Math.abs(vel) * 0.25, 0.22, 1.35);
      const dir = vel >= 0 ? [Math.cos(ang), Math.sin(ang), 0] : [-Math.cos(ang), -Math.sin(ang), 0];
      const vec = projectVec3D(s.camera, rect, [bx, by - 0.34 - (i % 2) * 0.07, 0], dir, len, { kind: 'v', originDot: true });
      if (vec) vectors.push(vec);
    }
  }
  // Exact centripetal tension FBD on outermost moving ball (clamped strictly below crossbar!)
  if (state.showFBD) {
    const idx = simData.activeSide === 'right' ? 4 : 0;
    const ang = simData.angles[idx] || 0;
    const vel = simData.vels[idx] || 0;
    const bx = s.balls[idx].mesh.position.x;
    const by = s.balls[idx].mesh.position.y;
    const mg = sol.ballMassKg * sol.g;
    const T = mg * Math.cos(ang) + (sol.ballMassKg * vel * vel) / sol.ropeLengthM;
    const maxLen3B = s.ropeL - 0.16;
    const nScale = Math.min(0.72 / Math.max(0.1, mg), maxLen3B / Math.max(0.1, Math.max(T, mg)));
    const tVec = projectVec3D(s.camera, rect, [bx, by, 0.26], [-Math.sin(ang), Math.cos(ang), 0], Math.max(0.2, T * nScale), { kind: 't', originDot: true, lineWidth: 2.1 });
    const mgVec = projectVec3D(s.camera, rect, [bx, by, 0.26], [0, -1, 0], mg * nScale, { kind: 'mg', lineWidth: 2.0 });
    if (tVec) { vectors.push(tVec); fbdLabels.push({ text: 'T', sx: tVec.sx1 + 10, sy: tVec.sy1, kind: 't' }); }
    if (mgVec) { vectors.push(mgVec); fbdLabels.push({ text: 'mg', sx: mgVec.sx1 + 14, sy: mgVec.sy1, kind: 'mg' }); }
  }

  return {
    rendered: true,
    vectors,
    fbdLabels,
    anchors: {
      top: projectPoint(s.camera, rect, 0, s.barY + 0.36, 0),
      leftBall: projectPoint(s.camera, rect, s.balls[0].mesh.position.x, s.balls[0].mesh.position.y - 0.42, 0),
      rightBall: projectPoint(s.camera, rect, s.balls[4].mesh.position.x, s.balls[4].mesh.position.y - 0.42, 0)
    }
  };
}

// =========================================================================
// SCENE 4: BALLISTIC PENDULUM
// =========================================================================
function getBallisticScene(renderer) {
  if (scenes.ballistic) return scenes.ballistic;
  const scene = new THREE.Scene();
  scene.environment = getPhysicsStudioEnvMap(renderer);
  createLabStudioLights(scene, { shadowSpan: 4.4 });
  const bench = createLabBenchSurface(renderer, { width: 15, depth: 9, y: -0.87 });
  scene.add(bench);
  const camera = new THREE.PerspectiveCamera(35, 1.6, 0.1, 60);

  const alumMat = new THREE.MeshStandardMaterial({ color: 0xb0bfcf, metalness: 0.88, roughness: 0.20 });
  const woodMat = new THREE.MeshStandardMaterial({ map: makeWoodTexture(renderer), metalness: 0.05, roughness: 0.65 });
  const brassMat = new THREE.MeshStandardMaterial({ color: 0xf59e0b, metalness: 0.94, roughness: 0.15 });
  const steelMat = new THREE.MeshStandardMaterial({ color: 0x334155, metalness: 0.86, roughness: 0.26 });
  const wireMat = new THREE.LineBasicMaterial({ color: 0xe2e8f0, transparent: true, opacity: 0.82 });

  const baseY = -0.35; // fixed equilibrium block Y aligned with gun barrel
  const initRopeL = 1.88;
  const pivotY = baseY + initRopeL;

  const base = new THREE.Mesh(new THREE.BoxGeometry(5.8, 0.18, 1.96), steelMat);
  base.position.set(-0.2, -0.78, 0);
  base.receiveShadow = true;
  base.castShadow = true;
  // Unit-height posts (scaled dynamically with visual ropeL); placed wide at z = ±0.84 so 0° stays unobstructed!
  const postGeo = new THREE.CylinderGeometry(0.055, 0.055, 1.0, 18);
  const postL = new THREE.Mesh(postGeo, alumMat);
  postL.position.set(0.35, 0.50, -0.84);
  postL.castShadow = true;
  const postR = postL.clone();
  postR.position.z = 0.84;
  const crossBar = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.055, 1.78, 18), alumMat);
  crossBar.rotation.x = Math.PI / 2;
  crossBar.position.set(0.35, pivotY, 0);
  crossBar.castShadow = true;

  const proScale = new THREE.Mesh(
    new THREE.PlaneGeometry(4.2, 2.1),
    new THREE.MeshBasicMaterial({ map: makeProtractorTexture(renderer), transparent: true, side: THREE.DoubleSide, depthWrite: false })
  );
  // Placed cleanly in front of rear post (-0.84) & behind block (-0.31) so 0° is 100% readable!
  proScale.position.set(0.35, pivotY - initRopeL * 0.46, -0.68);
  scene.add(base, postL, postR, crossBar, proScale);

  const barrel = new THREE.Mesh(new THREE.CylinderGeometry(0.075, 0.095, 1.05, 20), steelMat);
  barrel.rotation.z = Math.PI / 2;
  barrel.position.set(-2.75, baseY, 0);
  barrel.castShadow = true;
  const collar = new THREE.Mesh(new THREE.CylinderGeometry(0.115, 0.115, 0.12, 20), brassMat);
  collar.rotation.z = Math.PI / 2;
  collar.position.set(-2.26, baseY, 0);
  collar.castShadow = true;
  const barrelMountFlange = new THREE.Mesh(new THREE.BoxGeometry(0.76, 0.05, 0.50), steelMat);
  barrelMountFlange.position.set(-2.68, -0.665, 0);
  barrelMountFlange.castShadow = true;
  barrelMountFlange.receiveShadow = true;
  const barrelPedestalRear = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.34, 0.24), steelMat);
  barrelPedestalRear.position.set(-2.90, -0.52, 0);
  barrelPedestalRear.castShadow = true;
  barrelPedestalRear.receiveShadow = true;
  const barrelPedestalFront = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.34, 0.24), steelMat);
  barrelPedestalFront.position.set(-2.46, -0.52, 0);
  barrelPedestalFront.castShadow = true;
  barrelPedestalFront.receiveShadow = true;
  const barrelSpine = new THREE.Mesh(new THREE.BoxGeometry(0.58, 0.08, 0.20), steelMat);
  barrelSpine.position.set(-2.68, -0.48, 0);
  barrelSpine.castShadow = true;
  barrelSpine.receiveShadow = true;
  scene.add(barrel, collar, barrelMountFlange, barrelPedestalRear, barrelPedestalFront, barrelSpine);

  const block = new THREE.Mesh(new THREE.BoxGeometry(0.76, 0.54, 0.62), woodMat);
  block.position.set(0.35, baseY, 0);
  block.castShadow = true;
  block.receiveShadow = true;
  const strikePlate = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.36, 0.44), alumMat);
  strikePlate.position.set(-0.39, 0, 0);
  block.add(strikePlate);
  scene.add(block);

  const heatMat = new THREE.MeshBasicMaterial({ color: 0xf97316, transparent: true, opacity: 0 });
  const heatCore = new THREE.Mesh(new THREE.SphereGeometry(0.24, 18, 14), heatMat);
  heatCore.position.set(-0.28, 0, 0);
  block.add(heatCore);

  const bullet = new THREE.Mesh(new THREE.ConeGeometry(0.065, 0.24, 16), brassMat);
  bullet.rotation.z = -Math.PI / 2;
  bullet.castShadow = true;
  scene.add(bullet);

  const wireGeo = new THREE.BufferGeometry().setFromPoints([
    new THREE.Vector3(0.35, pivotY, -0.60),
    new THREE.Vector3(0.35, baseY + 0.26, 0),
    new THREE.Vector3(0.35, pivotY, 0.60)
  ]);
  const wire = new THREE.Line(wireGeo, wireMat);
  scene.add(wire);

  const laserGeo = new THREE.BufferGeometry().setFromPoints([
    new THREE.Vector3(0.35, baseY, 0.42),
    new THREE.Vector3(2.35, baseY, 0.42)
  ]);
  const laser = new THREE.Line(laserGeo, new THREE.LineBasicMaterial({ color: 0x38bdf8 }));
  scene.add(laser);

  scenes.ballistic = { scene, camera, bench, pivotX: 0.35, baseY, postL, postR, crossBar, proScale, block, bullet, heatMat, wire, laser };
  return scenes.ballistic;
}

export function computeBallisticLaserEndX(bx, baseEndX = 2.35) {
  return Math.max(bx + 0.35, baseEndX);
}

export function renderBallisticPendulum3D(ctx, rect, simData, state, cam, isDark = true) {
  const renderer = getPhysicsRenderer();
  if (!renderer) return { rendered: false, anchors: {} };

  const s = getBallisticScene(renderer);
  setBenchTheme(s.bench, isDark);
  const sol = simData.solution;

  // Dynamic visual rope length proportional to slider L so Δy = visRopeL*(1 - cos θ) stays constant with h!
  const visRopeL = clamp(sol.ropeLengthM * 1.25, 1.0, 2.55);
  const pivotY = s.baseY + visRopeL;
  const postBottom = -0.69;
  const postH = Math.max(1.2, pivotY - postBottom);
  s.postL.scale.y = postH;
  s.postL.position.y = postBottom + postH * 0.5;
  s.postR.scale.y = postH;
  s.postR.position.y = postBottom + postH * 0.5;
  s.crossBar.position.y = pivotY;
  const proArcBaseR = (420 / 512) * 2.1;
  const proCenterOffsetY = (216 / 512) * 2.1;
  const proScaleFactor = (visRopeL * 0.88) / proArcBaseR;
  s.proScale.scale.set(proScaleFactor, proScaleFactor, 1);
  s.proScale.position.y = pivotY - proCenterOffsetY * proScaleFactor;

  const ang = simData.angleRad || 0;
  const bx = s.pivotX + Math.sin(ang) * visRopeL;
  const by = pivotY - Math.cos(ang) * visRopeL;
  s.block.position.set(bx, by, 0);
  s.block.rotation.z = ang;
  s.heatMat.opacity = clamp(simData.heatGlow * 0.72, 0, 0.72);

  if (simData.embedded) {
    s.bullet.visible = false;
  } else {
    s.bullet.visible = true;
    // Map bulletRelX ∈ [-2.2, 0] cleanly from muzzle (-2.06) to exact flush strikePlate contact (-0.18)!
    const frac = clamp(1 + simData.bulletRelX / 2.2, 0, 1);
    const strikeCenter = s.pivotX - 0.39 - 0.02 - 0.12; // -0.18
    const muzzleX = -2.06;
    s.bullet.position.set(muzzleX + (strikeCenter - muzzleX) * frac, s.baseY, 0);
  }

  const wp = s.wire.geometry.attributes.position;
  wp.setXYZ(0, s.pivotX, pivotY, -0.60);
  wp.setXYZ(1, bx - Math.sin(ang) * 0.26, by + Math.cos(ang) * 0.26, 0);
  wp.setXYZ(2, s.pivotX, pivotY, 0.60);
  wp.needsUpdate = true;

  const laserEndX = computeBallisticLaserEndX(bx, 2.35);
  const lp = s.laser.geometry.attributes.position;
  lp.setXYZ(0, bx, by, 0.42);
  lp.setXYZ(1, laserEndX, by, 0.42);
  lp.needsUpdate = true;

  const layers = state.layers || {};
  const isFlight = simData.phase === 'flight';
  positionOrbitCamera(s.camera, [0.1, 0.28, 0], cam, 5.85, rect, 1.65);
  const __comp = compositeRetinaWebGL(ctx, renderer, s.scene, s.camera, rect);
  if (__comp && __comp.rendered === false) return { rendered: false, vectors: [], fbdLabels: [], anchors: {} };

  const vectors = [];
  const fbdLabels = [];
  let vTip = null;
  let pTip = null;
  if (isFlight) {
    // Non-piercing flight arrows clamped behind the wooden block front face
    const bullX = s.bullet.position.x;
    const blockFrontX = s.pivotX - 0.42;
    const maxAhead = Math.max(0.24, blockFrontX - bullX - 0.06);
    const rawVLen = clamp(sol.bulletSpeedMs / 340, 0.42, 1.35);
    const vLen = layers.showVelocityVec !== false ? Math.min(rawVLen, maxAhead) : 0;
    const pLen = layers.showMomentumVec !== false ? Math.min(clamp(Math.abs(simData.pNow) * 0.18, 0.24, 1.25), maxAhead) : 0;
    if (vLen > 0.1) {
      const vv = projectVec3D(s.camera, rect, [bullX, s.baseY + 0.24, 0.12], [1, 0, 0], vLen, { kind: 'v', originDot: true });
      if (vv) vectors.push(vv);
      vTip = [bullX + vLen, s.baseY + 0.24, 0.12];
    }
    if (pLen > 0.1) {
      const pv = projectVec3D(s.camera, rect, [bullX, s.baseY + 0.46, -0.10], [1, 0, 0], pLen, { kind: 'p', originDot: true });
      if (pv) vectors.push(pv);
      pTip = [bullX + pLen, s.baseY + 0.46, -0.10];
    }
  } else {
    // Exact circular-arc tangent vectors (cos θ, sin θ) strictly 90° perpendicular to rope!
    const sign = simData.vBlock >= 0 ? 1 : -1;
    const tDir = [sign * Math.cos(ang), sign * Math.sin(ang), 0];
    const inX = -Math.sin(ang);
    const inY = Math.cos(ang);
    const vPos = [bx + inX * 0.38, by + inY * 0.38, 0.18];
    const pPos = [bx + inX * 0.62, by + inY * 0.62, -0.14];
    const vLen = layers.showVelocityVec !== false && Math.abs(simData.vBlock) > 0.08
      ? clamp(Math.abs(simData.vBlock) * 0.34, 0.24, 1.35)
      : 0;
    const pLen = layers.showMomentumVec !== false && Math.abs(simData.pNow) > 0.12
      ? clamp(Math.abs(simData.pNow) * 0.18, 0.24, 1.35)
      : 0;
    if (vLen > 0.1) {
      const vv = projectVec3D(s.camera, rect, vPos, tDir, vLen, { kind: 'v', originDot: true });
      if (vv) vectors.push(vv);
      vTip = [vPos[0] + tDir[0] * vLen, vPos[1] + tDir[1] * vLen, vPos[2]];
    }
    if (pLen > 0.1) {
      const pv = projectVec3D(s.camera, rect, pPos, tDir, pLen, { kind: 'p', originDot: true });
      if (pv) vectors.push(pv);
      pTip = [pPos[0] + tDir[0] * pLen, pPos[1] + tDir[1] * pLen, pPos[2]];
    }
  }

  // Exact centripetal tension FBD: T = M_tot*g*cosθ + M_tot*V²/L (clamped below pivot!)
  if (state.showFBD) {
    const mTot = simData.embedded ? sol.totalMassKg : sol.blockMassKg;
    const mg = mTot * sol.g;
    const vNow = simData.embedded ? simData.vBlock : 0;
    const T = mg * Math.cos(ang) + (mTot * vNow * vNow) / sol.ropeLengthM;
    const maxLen4 = visRopeL - 0.16;
    const nScale = Math.min(0.78 / Math.max(0.5, mg), maxLen4 / Math.max(0.5, Math.max(T, mg)));
    const mLabel = simData.embedded ? '(m+M)g' : 'Mg';
    const tVec = projectVec3D(s.camera, rect, [bx, by, 0.34], [-Math.sin(ang), Math.cos(ang), 0], Math.max(0.2, T * nScale), { kind: 't', originDot: true, lineWidth: 2.2 });
    const mgVec = projectVec3D(s.camera, rect, [bx, by, 0.34], [0, -1, 0], mg * nScale, { kind: 'mg', lineWidth: 2.1 });
    if (tVec) { vectors.push(tVec); fbdLabels.push({ text: 'T', sx: tVec.sx1 + 10, sy: tVec.sy1, kind: 't' }); }
    if (mgVec) { vectors.push(mgVec); fbdLabels.push({ text: mLabel, sx: mgVec.sx1 + 22, sy: mgVec.sy1, kind: 'mg' }); }
    if (Math.abs(ang) > 0.06) {
      const sgn = ang >= 0 ? 1 : -1;
      const radComp = mg * Math.cos(ang) * nScale;
      const tanComp = mg * Math.sin(ang) * nScale;
      const cVec = projectVec3D(s.camera, rect, [bx, by, 0.34], [Math.sin(ang), -Math.cos(ang), 0], Math.abs(radComp), { kind: 'mg', dashed: true, lineWidth: 1.4 });
      const sVec = projectVec3D(s.camera, rect, [bx, by, 0.34], [-Math.cos(ang) * sgn, -Math.sin(ang) * sgn, 0], Math.abs(tanComp), { kind: 'mg', dashed: true, lineWidth: 1.4 });
      if (cVec) {
        vectors.push(cVec);
        fbdLabels.push({ text: `${mLabel} cosθ`, sx: cVec.sx1 + 18 * sgn, sy: cVec.sy1 + 6, kind: 'mg' });
      }
      if (sVec) {
        vectors.push(sVec);
        fbdLabels.push({ text: `${mLabel} sinθ`, sx: sVec.sx1 - 18 * sgn, sy: sVec.sy1 + 6, kind: 'mg' });
      }
    }
  }

  return {
    rendered: true,
    vectors,
    fbdLabels,
    anchors: {
      block: projectPoint(s.camera, rect, bx, by - 0.44, 0),
      bullet: !simData.embedded ? projectPoint(s.camera, rect, s.bullet.position.x, s.bullet.position.y + 0.36, 0) : null,
      heightRef: projectPoint(s.camera, rect, laserEndX, by, 0.42),
      baseRef: projectPoint(s.camera, rect, laserEndX, s.baseY, 0.42),
      vTip: vTip ? projectPoint(s.camera, rect, vTip[0], vTip[1], vTip[2]) : null,
      pTip: pTip ? projectPoint(s.camera, rect, pTip[0], pTip[1], pTip[2]) : null
    }
  };
}

export function disposeMomentumLab3D() {
  Object.values(scenes).forEach((s) => {
    if (s?.scene) disposeThreeScene(s.scene);
  });
  Object.keys(scenes).forEach((k) => { scenes[k] = null; });
  disposePhysicsLabCore();
}

registerPhysicsSceneDisposer(() => {
  Object.values(scenes).forEach((s) => {
    if (s?.scene) disposeThreeScene(s.scene);
  });
  Object.keys(scenes).forEach((k) => { scenes[k] = null; });
});