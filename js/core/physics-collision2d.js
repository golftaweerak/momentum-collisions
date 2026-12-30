/**
 * Pure Physics Engine — Mode 3: 2D Glancing Collision & Newton's Cradle
 * Zero DOM / Canvas / Three.js dependencies. Safe for Node.js unit tests.
 *
 * Equations:
 *   2D Glancing Collision (spheres of radius R, impact parameter b ∈ (-2R, 2R)):
 *     sin(α) = b / (2R), normal n̂ = (cos α, -sin α), tangent t̂ = (sin α, cos α)
 *     When m1 = m2, e = 1, u2 = 0, 0 < |b| < 2R: v1 · v2 = 0 (exact 90° theorem!)
 *   Newton's Cradle (N = 5):
 *     Real: k balls in -> k balls out at speed v (p conserved, Ek = 100%)
 *     Wrong hypothesis: 2 balls in -> 1 ball out at speed 2v (p conserved, Ek = 200%!)
 */

function clampNum(v, lo, hi) {
  const n = Number(v);
  if (!Number.isFinite(n)) return lo;
  return Math.max(lo, Math.min(hi, n));
}

export function solveCollision2D({
  m1 = 1.0,
  m2 = 1.0,
  u1 = 4.5,
  bRatio = 0.5,
  radius = 0.35,
  e = 1.0
} = {}) {
  const M1 = clampNum(m1, 0.2, 10);
  const M2 = clampNum(m2, 0.2, 10);
  const U1 = clampNum(u1, 0.5, 10);
  const R = clampNum(radius, 0.15, 0.8);
  const E = clampNum(e, 0, 1);
  const br = clampNum(bRatio, -0.96, 0.96);
  const b = br * 2 * R;

  // At contact, ball 1 is at (-2R cos α, b) relative to stationary ball 2 at origin.
  // Normal from ball 1 to ball 2 is n̂ = (cos α, -sin α); tangent t̂ = (sin α, cos α)
  const sinA = br;
  const cosA = Math.sqrt(Math.max(1e-6, 1 - sinA * sinA));
  const nx = cosA;
  const nz = -sinA;
  const tx = sinA;
  const tz = cosA;

  // Initial velocity u1 along +x: components along n̂ and t̂
  const u1n = U1 * nx;
  const u1t = U1 * tx;

  // 1D restitution along normal n̂ (u2n = 0)
  const totalM = M1 + M2;
  const v1n = ((M1 - E * M2) / totalM) * u1n;
  const v2n = (((1 + E) * M1) / totalM) * u1n;
  const v1t = u1t;
  const v2t = 0;

  const v1x = v1n * nx + v1t * tx;
  const v1z = v1n * nz + v1t * tz;
  const v2x = v2n * nx;
  const v2z = v2n * nz;

  const speed1 = Math.hypot(v1x, v1z);
  const speed2 = Math.hypot(v2x, v2z);
  const dotV = v1x * v2x + v1z * v2z;
  let sepAngleDeg = 0;
  if (speed1 > 1e-5 && speed2 > 1e-5) {
    const cosTheta = clampNum(dotV / (speed1 * speed2), -1, 1);
    sepAngleDeg = (Math.acos(cosTheta) * 180) / Math.PI;
  }

  const isRightAngle =
    Math.abs(M1 - M2) < 1e-3 &&
    Math.abs(E - 1) < 1e-3 &&
    Math.abs(br) > 0.03 &&
    Math.abs(sepAngleDeg - 90) < 0.25;

  const pBeforeX = M1 * U1;
  const pAfterX = M1 * v1x + M2 * v2x;
  const pAfterZ = M1 * v1z + M2 * v2z;
  const ekBefore = 0.5 * M1 * U1 * U1;
  const ekAfter = 0.5 * M1 * (v1x * v1x + v1z * v1z) + 0.5 * M2 * (v2x * v2x + v2z * v2z);

  return {
    m1: M1,
    m2: M2,
    u1: U1,
    radius: R,
    e: E,
    bRatio: br,
    b,
    nx,
    nz,
    v1x,
    v1z,
    v2x,
    v2z,
    speed1,
    speed2,
    p1x: M1 * v1x,
    p1z: M1 * v1z,
    p2x: M2 * v2x,
    p2z: M2 * v2z,
    pBeforeX,
    pAfterX,
    pAfterZ,
    dotV,
    sepAngleDeg,
    isRightAngle,
    ekBefore,
    ekAfter,
    ekLoss: Math.max(0, ekBefore - ekAfter)
  };
}

export function evaluateCollision2DAt(tSec, params = {}) {
  const sol = solveCollision2D(params);
  const t = clampNum(tSec, 0, 4.0);
  const scale = clampNum(1.45 / Math.max(0.8, sol.u1), 0.16, 0.55);
  const startX1 = -2.4;
  const startZ1 = sol.b;
  const contactX1 = -2 * sol.radius * sol.nx;
  const contactZ1 = sol.b;
  const tImpact = (contactX1 - startX1) / (sol.u1 * scale);

  const maxX = 3.20 - sol.radius;
  const maxZ = 1.80 - sol.radius;
  const timeToWall = (ox, oz, vx, vz) => {
    const tx = vx > 1e-4 ? (maxX - ox) / (vx * scale) : (vx < -1e-4 ? (-maxX - ox) / (vx * scale) : 99);
    const tz = vz > 1e-4 ? (maxZ - oz) / (vz * scale) : (vz < -1e-4 ? (-maxZ - oz) / (vz * scale) : 99);
    return Math.min(Math.max(0, tx), Math.max(0, tz));
  };
  const tCushion = tImpact + Math.min(
    timeToWall(contactX1, contactZ1, sol.v1x, sol.v1z),
    timeToWall(0, 0, sol.v2x, sol.v2z)
  );
  const loopPeriodSec = clampNum(Math.min(tImpact + 1.65, tCushion + 0.12), 1.6, 3.2);

  let x1 = startX1;
  let z1 = startZ1;
  let x2 = 0;
  let z2 = 0;
  let v1x = sol.u1;
  let v1z = 0;
  let v2x = 0;
  let v2z = 0;
  let phase = 'approach';

  if (t < tImpact) {
    phase = 'approach';
    x1 = startX1 + sol.u1 * scale * t;
    z1 = startZ1;
  } else {
    phase = 'after';
    const dt = t - tImpact;
    x1 = contactX1 + sol.v1x * scale * dt;
    z1 = contactZ1 + sol.v1z * scale * dt;
    x2 = sol.v2x * scale * dt;
    z2 = sol.v2z * scale * dt;
    v1x = sol.v1x;
    v1z = sol.v1z;
    v2x = sol.v2x;
    v2z = sol.v2z;
  }

  const pNowX = sol.m1 * v1x + sol.m2 * v2x;
  const pNowZ = sol.m1 * v1z + sol.m2 * v2z;
  const ekNow = 0.5 * sol.m1 * (v1x * v1x + v1z * v1z) + 0.5 * sol.m2 * (v2x * v2x + v2z * v2z);
  const ekLossNow = Math.max(0, sol.ekBefore - ekNow);

  return {
    tSec: t,
    tImpact,
    loopPeriodSec,
    phase,
    x1,
    z1,
    x2,
    z2,
    v1x,
    v1z,
    v2x,
    v2z,
    pNowX,
    pNowZ,
    ekNow,
    ekLossNow,
    contactX1,
    contactZ1,
    contactX: contactX1 + sol.radius * sol.nx,
    contactZ: contactZ1 + sol.radius * sol.nz,
    solution: sol
  };
}

import { G_DEFAULT, normalizeGravity } from '../../share/realworld/physics-solvers.js?v=12';

export function solveNewtonsCradle({
  totalBalls = 5,
  liftCount = 2,
  releaseAngleDeg = 32,
  ropeLengthM = 1.0,
  ballMassKg = 0.25,
  mode = 'real',
  g = G_DEFAULT
} = {}) {
  const N = Math.max(3, Math.min(7, Math.round(totalBalls)));
  const k = Math.max(1, Math.min(N - 1, Math.round(liftCount)));
  const deg = clampNum(releaseAngleDeg, 8, 55);
  const rad = (deg * Math.PI) / 180;
  const L = clampNum(ropeLengthM, 0.5, 2.0);
  const m = clampNum(ballMassKg, 0.1, 2.0);
  const effG = normalizeGravity(g, G_DEFAULT);

  const hDrop = L * (1 - Math.cos(rad));
  const vImpact = Math.sqrt(2 * effG * hDrop);
  const pIn = k * m * vImpact;
  const ekIn = 0.5 * (k * m) * vImpact * vImpact;

  let outCount = k;
  let vOut = vImpact;
  let violatesEnergy = false;

  if (mode === 'hypothetical-wrong') {
    if (k >= 2) {
      outCount = 1;
      vOut = k * vImpact;
      violatesEnergy = true;
    } else {
      outCount = 2;
      vOut = 0.5 * vImpact;
      violatesEnergy = true;
    }
  }

  const pOut = outCount * m * vOut;
  const ekOut = 0.5 * (outCount * m) * vOut * vOut;
  const ekRatioPct = ekIn > 1e-9 ? (ekOut / ekIn) * 100 : 100;
  const hOut = (vOut * vOut) / (2 * effG);
  const outAngleRad = Math.acos(clampNum(1 - hOut / L, -1, 1));
  const outAngleDeg = (outAngleRad * 180) / Math.PI;
  const visualOutAngleRad = Math.min(outAngleRad, (56 * Math.PI) / 180);

  return {
    totalBalls: N,
    liftCount: k,
    outCount,
    releaseAngleDeg: deg,
    releaseAngleRad: rad,
    outAngleRad,
    visualOutAngleRad,
    outAngleDeg,
    ropeLengthM: L,
    ballMassKg: m,
    g: effG,
    vImpact,
    vOut,
    pIn,
    pOut,
    ekIn,
    ekOut,
    ekRatioPct,
    violatesEnergy,
    mode
  };
}

export function evaluateNewtonsCradleAt(tSec, params = {}) {
  const sol = solveNewtonsCradle(params);
  const N = sol.totalBalls;
  const omega = Math.sqrt(sol.g / sol.ropeLengthM);
  const T = (2 * Math.PI) / omega;
  const halfT = T * 0.5;
  const t = Math.max(0, Number(tSec) || 0);
  const cyclePos = t % T;

  const angles = new Array(N).fill(0);
  const vels = new Array(N).fill(0);
  let activeSide = 'left';
  let impactFlash = 0;

  // Quarter-period near impact produces flash
  const dImpact = Math.min(
    Math.abs(cyclePos - halfT * 0.5),
    Math.abs(cyclePos - halfT * 1.5)
  );
  if (dImpact < 0.08) impactFlash = 1 - dImpact / 0.08;

  if (cyclePos < halfT) {
    // Left liftCount balls swing down & back up (cos wave from t=0)
    const phase = (cyclePos / halfT) * Math.PI; // 0 -> π
    if (phase <= Math.PI * 0.5) {
      activeSide = 'left';
      const th = -sol.releaseAngleRad * Math.cos(phase);
      const vv = sol.vImpact * Math.sin(phase);
      for (let i = 0; i < sol.liftCount; i += 1) {
        angles[i] = th;
        vels[i] = vv;
      }
    } else {
      activeSide = 'right';
      const th = sol.visualOutAngleRad * Math.sin(phase - Math.PI * 0.5);
      const vv = sol.vOut * Math.cos(phase - Math.PI * 0.5);
      for (let i = N - sol.outCount; i < N; i += 1) {
        angles[i] = th;
        vels[i] = vv;
      }
    }
  } else {
    // Return swing from right -> left
    const phase = ((cyclePos - halfT) / halfT) * Math.PI; // 0 -> π
    if (phase <= Math.PI * 0.5) {
      activeSide = 'right';
      const th = sol.visualOutAngleRad * Math.cos(phase);
      const vv = -sol.vOut * Math.sin(phase);
      for (let i = N - sol.outCount; i < N; i += 1) {
        angles[i] = th;
        vels[i] = vv;
      }
    } else {
      activeSide = 'left';
      const th = -sol.releaseAngleRad * Math.sin(phase - Math.PI * 0.5);
      const vv = -sol.vImpact * Math.cos(phase - Math.PI * 0.5);
      for (let i = 0; i < sol.liftCount; i += 1) {
        angles[i] = th;
        vels[i] = vv;
      }
    }
  }

  let ekNow = 0;
  let pNow = 0;
  for (let i = 0; i < N; i += 1) {
    ekNow += 0.5 * sol.ballMassKg * vels[i] * vels[i];
    pNow += sol.ballMassKg * vels[i];
  }

  return {
    tSec: t,
    angles,
    vels,
    activeSide,
    impactFlash,
    ekNow,
    pNow,
    periodSec: T,
    solution: sol
  };
}
