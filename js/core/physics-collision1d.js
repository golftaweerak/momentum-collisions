/**
 * Pure Physics Engine — Mode 2: 1D Collisions & Spring Explosion Separation
 * Zero DOM / Canvas / Three.js dependencies. Safe for Node.js unit tests.
 *
 * Equations (Standard high-school physics):
 *   v1 = [m1 u1 + m2 u2 - m2 e (u1 - u2)] / (m1 + m2)
 *   v2 = [m1 u1 + m2 u2 + m1 e (u1 - u2)] / (m1 + m2)
 *   ΔE_loss = ½ μ (u1 - u2)² (1 - e²), where μ = m1 m2 / (m1 + m2)
 *   Explosion from rest: m1 v1 + m2 v2 = 0, ½ m1 v1² + ½ m2 v2² = E_spring
 */

function clampNum(v, lo, hi) {
  const n = Number(v);
  if (!Number.isFinite(n)) return lo;
  return Math.max(lo, Math.min(hi, n));
}

export const PRESETS_1D = {
  'equal-elastic': {
    id: 'equal-elastic',
    labelTh: 'มวลเท่ากัน หยุดนิ่งคาที่',
    shortTh: 'มวลเท่ากัน',
    m1: 2.0, m2: 2.0, u1: 4.0, u2: 0.0, e: 1.0
  },
  'heavy-hits-light': {
    id: 'heavy-hits-light',
    labelTh: 'รถใหญ่ชนลูกเบา (~2u1)',
    shortTh: 'ใหญ่ชนเบา',
    m1: 8.0, m2: 0.5, u1: 3.0, u2: 0.0, e: 1.0
  },
  'sticky-inelastic': {
    id: 'sticky-inelastic',
    labelTh: 'ชนติดกันไป e = 0',
    shortTh: 'ชนติดกัน',
    m1: 3.0, m2: 2.0, u1: 5.0, u2: 0.0, e: 0.0
  },
  'head-on': {
    id: 'head-on',
    labelTh: 'ชนประสานงา',
    shortTh: 'ประสานงา',
    m1: 2.0, m2: 4.0, u1: 4.0, u2: -2.0, e: 0.8
  }
};

export function solveCollision1D({
  m1 = 2.0,
  m2 = 2.0,
  u1 = 4.0,
  u2 = 0.0,
  e = 1.0
} = {}) {
  const M1 = clampNum(m1, 0.2, 20);
  const M2 = clampNum(m2, 0.2, 20);
  const U1 = clampNum(u1, -10, 10);
  const U2 = clampNum(u2, -10, 10);
  const E = clampNum(e, 0, 1);

  const totalM = M1 + M2;
  const mu = (M1 * M2) / totalM;
  const pBefore = M1 * U1 + M2 * U2;
  const vCm = pBefore / totalM;
  const relU = U1 - U2;
  const willCollide = relU > 1e-6;

  const v1 = willCollide ? (pBefore - M2 * E * relU) / totalM : U1;
  const v2 = willCollide ? (pBefore + M1 * E * relU) / totalM : U2;
  const pAfter = M1 * v1 + M2 * v2;

  const ekBefore = 0.5 * M1 * U1 * U1 + 0.5 * M2 * U2 * U2;
  const ekAfter = 0.5 * M1 * v1 * v1 + 0.5 * M2 * v2 * v2;
  const ekLossAnalytical = willCollide ? 0.5 * mu * relU * relU * (1 - E * E) : 0;
  const ekLoss = Math.max(0, ekBefore - ekAfter);
  const ekRetainedPct = ekBefore > 1e-9 ? (ekAfter / ekBefore) * 100 : 100;

  return {
    m1: M1,
    m2: M2,
    u1: U1,
    u2: U2,
    e: E,
    mu,
    vCm,
    v1,
    v2,
    p1Before: M1 * U1,
    p2Before: M2 * U2,
    p1After: M1 * v1,
    p2After: M2 * v2,
    pBefore,
    pAfter,
    ekBefore,
    ekAfter,
    ekLoss,
    ekLossAnalytical,
    ekRetainedPct,
    willCollide
  };
}

/**
 * Exact Swept Time-of-Impact evaluator for Air Track gliders.
 * During contactDuration, uses a smooth cosine ramp that preserves
 * m1 * v1(t) + m2 * v2(t) === pBefore strictly at every instant.
 */
export function evaluateAirTrackAt(tSec, params = {}) {
  const sol = solveCollision1D(params);
  const t = clampNum(tSec, 0, 5.0);
  const gap0 = 2.4;
  const cartHalf = 0.43; // exact half of 3D glider BoxGeometry(0.86, 0.30, 0.72)
  const startX1 = -gap0 * 0.5 - cartHalf;
  const startX2 = gap0 * 0.5 + cartHalf;
  // Perfectly elastic collisions (e >= 0.99) separate instantaneously (zero sticky clinging!)
  const contactDur = sol.e >= 0.99 ? 0 : clampNum(0.08 * (1 - sol.e), 0.01, 0.08);

  let x1 = startX1;
  let x2 = startX2;
  let v1 = sol.u1;
  let v2 = sol.u2;
  let phase = 'approach';
  let springCompress = 0;
  let latched = false;
  let tImpact = 0;
  let loopPeriodSec = 3.2;

  if (!sol.willCollide) {
    phase = 'no-collision';
    x1 = clampNum(startX1 + sol.u1 * t * 0.5, -2.92, 2.92);
    x2 = clampNum(startX2 + sol.u2 * t * 0.5, -2.92, 2.92);
    v1 = sol.u1;
    v2 = sol.u2;
  } else {
    // Visual speed scaling so slow/fast speeds all look crisp on a 6.4m track
    const scale = clampNum(1.8 / Math.max(0.6, sol.u1 - sol.u2), 0.18, 0.72);
    tImpact = gap0 / ((sol.u1 - sol.u2) * scale);
    const contactX1 = startX1 + sol.u1 * scale * tImpact;
    const contactX2 = startX2 + sol.u2 * scale * tImpact;
    const midContact = 0.5 * (contactX1 + contactX2);
    const driftContact = sol.vCm * scale * contactDur;
    const base1 = midContact + driftContact - cartHalf;
    const base2 = midContact + driftContact + cartHalf;

    const tEnd1 = sol.v1 > 1e-4 ? (2.92 - base1) / (sol.v1 * scale) : (sol.v1 < -1e-4 ? (base1 + 2.92) / (-sol.v1 * scale) : 99);
    const tEnd2 = sol.v2 > 1e-4 ? (2.92 - base2) / (sol.v2 * scale) : (sol.v2 < -1e-4 ? (base2 + 2.92) / (-sol.v2 * scale) : 99);
    loopPeriodSec = clampNum(tImpact + contactDur + Math.min(tEnd1, tEnd2, 1.55) + 0.18, 1.8, 3.6);

    if (t < tImpact) {
      phase = 'approach';
      x1 = startX1 + sol.u1 * scale * t;
      x2 = startX2 + sol.u2 * scale * t;
      v1 = sol.u1;
      v2 = sol.u2;
    } else if (contactDur > 0 && t <= tImpact + contactDur) {
      phase = 'impact';
      const u = (t - tImpact) / contactDur;
      // Smooth S-curve weight w ∈ [0, 1] — momentum strictly conserved at every u!
      const w = 0.5 * (1 - Math.cos(Math.PI * u));
      v1 = sol.u1 + (sol.v1 - sol.u1) * w;
      v2 = sol.u2 + (sol.v2 - sol.u2) * w;
      springCompress = Math.sin(Math.PI * u);
      const drift = sol.vCm * scale * (t - tImpact);
      x1 = midContact + drift - cartHalf;
      x2 = midContact + drift + cartHalf;
      if (sol.e <= 0.02) latched = true;
    } else {
      phase = 'after';
      const dtAfter = t - (tImpact + contactDur);
      x1 = base1 + sol.v1 * scale * dtAfter;
      x2 = base2 + sol.v2 * scale * dtAfter;
      v1 = sol.v1;
      v2 = sol.v2;
      latched = sol.e <= 0.02;
    }
  }

  // Enforce physical end-stop separation so gliders never interpenetrate at bumpers
  const trackMin = -2.92;
  const trackMax = 2.92;
  const minSep = cartHalf * 2; // 0.86 exact match to 3D glider width
  let hitEndStop = false;
  if (x2 > trackMax) {
    x2 = trackMax;
    if (v2 > 0) { v2 = 0; hitEndStop = true; }
    if (x1 > x2 - minSep) {
      x1 = x2 - minSep;
      if (v1 > 0) { v1 = 0; hitEndStop = true; }
    }
  }
  if (x1 < trackMin) {
    x1 = trackMin;
    if (v1 < 0) { v1 = 0; hitEndStop = true; }
    if (x2 < x1 + minSep) {
      x2 = x1 + minSep;
      if (v2 < 0) { v2 = 0; hitEndStop = true; }
    }
  }
  if (x2 - x1 < minSep) {
    const mid = (x1 + x2) * 0.5;
    x1 = mid - minSep * 0.5;
    x2 = mid + minSep * 0.5;
  }

  const p1 = sol.m1 * v1;
  const p2 = sol.m2 * v2;
  // Always report TRUE live total momentum (never fake pBefore when stopped at track end-stop!)
  const pTotal = p1 + p2;
  const ek1 = 0.5 * sol.m1 * v1 * v1;
  const ek2 = 0.5 * sol.m2 * v2 * v2;
  const ekTotal = ek1 + ek2;
  const ekLossNow = Math.max(0, sol.ekBefore - ekTotal);

  return {
    tSec: t,
    tImpact,
    loopPeriodSec,
    phase,
    x1,
    x2,
    v1,
    v2,
    p1,
    p2,
    pTotal,
    ek1,
    ek2,
    ekTotal,
    ekLossNow,
    hitEndStop,
    springCompress,
    latched,
    solution: sol
  };
}

/**
 * Exact 1D Spring Explosion / Recoil from Rest: m1*v1 + m2*v2 = 0
 */
export function solveExplosion1D({
  m1 = 2.0,
  m2 = 6.0,
  springEnergyJ = 24.0
} = {}) {
  const M1 = clampNum(m1, 0.2, 20);
  const M2 = clampNum(m2, 0.2, 20);
  const E = clampNum(springEnergyJ, 1, 200);

  // ½ m1 v1² + ½ m2 v2² = E and m1 v1 = -m2 v2
  const v1Mag = Math.sqrt((2 * E * M2) / (M1 * (M1 + M2)));
  const v2Mag = (M1 / M2) * v1Mag;
  const v1 = -v1Mag;
  const v2 = v2Mag;
  const p1 = M1 * v1;
  const p2 = M2 * v2;

  return {
    m1: M1,
    m2: M2,
    springEnergyJ: E,
    v1,
    v2,
    p1,
    p2,
    pTotal: p1 + p2,
    ek1: 0.5 * M1 * v1 * v1,
    ek2: 0.5 * M2 * v2 * v2,
    ekTotal: 0.5 * M1 * v1 * v1 + 0.5 * M2 * v2 * v2,
    speedRatio: v1Mag / Math.max(1e-9, v2Mag)
  };
}

export function evaluateExplosionAt(tSec, params = {}) {
  const sol = solveExplosion1D(params);
  const t = clampNum(tSec, 0, 5.0);
  const tRelease = 0.45;
  const pushDur = 0.14;
  const cartHalf = 0.43;
  const primedHalfGap = 0.09; // exact 0.18 m compressed spring clearance between faces
  const startX1 = -(cartHalf + primedHalfGap); // -0.52
  const startX2 = cartHalf + primedHalfGap; // +0.52
  const scale = clampNum(1.6 / Math.max(1.2, Math.abs(sol.v1) + Math.abs(sol.v2)), 0.16, 0.65);

  let phase = 'primed';
  let x1 = startX1;
  let x2 = startX2;
  let v1 = 0;
  let v2 = 0;
  let springCompress = 1.0;

  if (t >= tRelease) {
    phase = 'separated';
    const dt = t - tRelease;
    const ramp = Math.min(1, dt / pushDur);
    const w = 0.5 * (1 - Math.cos(Math.PI * ramp));
    v1 = sol.v1 * w;
    v2 = sol.v2 * w;
    springCompress = Math.max(0, 1 - ramp);
    // Exact analytical integral of w(τ) so dx/dt === v * scale everywhere
    const dispInt = dt <= pushDur
      ? 0.5 * dt - (pushDur / (2 * Math.PI)) * Math.sin((Math.PI * dt) / pushDur)
      : dt - 0.5 * pushDur;
    x1 = startX1 + sol.v1 * scale * dispInt;
    x2 = startX2 + sol.v2 * scale * dispInt;
  }

  let hitEndStop = false;
  if (x1 < -2.92) {
    x1 = -2.92;
    if (v1 < 0) { v1 = 0; hitEndStop = true; }
  }
  if (x2 > 2.92) {
    x2 = 2.92;
    if (v2 > 0) { v2 = 0; hitEndStop = true; }
  }

  const p1 = sol.m1 * v1;
  const p2 = sol.m2 * v2;
  const ekTotal = 0.5 * sol.m1 * v1 * v1 + 0.5 * sol.m2 * v2 * v2;

  return {
    tSec: t,
    phase,
    x1,
    x2,
    v1,
    v2,
    p1,
    p2,
    pTotal: p1 + p2,
    ekTotal,
    ekLossNow: 0,
    hitEndStop,
    springCompress,
    solution: sol
  };
}
