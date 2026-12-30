/**
 * Pure Physics Engine — Mode 1: Impulse, Momentum Change & Crumple Zone
 * Zero DOM / Canvas / Three.js dependencies. Safe for Node.js unit tests.
 *
 * Equations (Standard high-school physics):
 *   Δp = m (v - u)
 *   F_avg = Δp / Δt
 *   F(t) = F_max · sin²(π t / Δt), where F_max = 2 F_avg
 *   ∫_0^{Δt} F(t) dt = F_avg · Δt = |Δp|  (exact for every Δt > 0)
 */

export const WALL_PRESETS = {
  concrete: {
    id: 'concrete',
    labelTh: 'กำแพงคอนกรีตแข็ง',
    shortTh: 'กำแพงแข็ง',
    deltaTSec: 0.04,
    restitution: 0.15,
    maxDeformM: 0.04,
    dangerThresholdN: 200000
  },
  crumple: {
    id: 'crumple',
    labelTh: 'กันชนยุบตัว / สปริง',
    shortTh: 'โซนยุบตัว',
    deltaTSec: 0.28,
    restitution: 0.15,
    maxDeformM: 0.42,
    dangerThresholdN: 200000
  }
};

export const DEFAULT_DANGER_THRESHOLD_N = 200000;

export function clampNum(v, lo, hi) {
  const n = Number(v);
  if (!Number.isFinite(n)) return lo;
  return Math.max(lo, Math.min(hi, n));
}

import { G_DEFAULT, normalizeGravity } from '../../share/realworld/physics-solvers.js?v=12';

export function computeImpulseSummary({
  massKg = 1000,
  uMs = 15,
  restitution = 0.15,
  deltaTSec = 0.04,
  dangerThresholdN = DEFAULT_DANGER_THRESHOLD_N,
  g = G_DEFAULT
} = {}) {
  const m = clampNum(massKg, 50, 5000);
  const u = clampNum(uMs, 1, 50);
  const e = clampNum(restitution, 0, 1);
  const dt = clampNum(deltaTSec, 0.01, 1.0);
  const threshold = clampNum(dangerThresholdN, 10000, 5000000);

  // Cart hits wall moving +x and rebounds toward -x
  const vMs = -e * u;
  const deltaP = m * (vMs - u);
  const impulseMag = Math.abs(deltaP);
  const fAvgMag = impulseMag / dt;
  const fMaxMag = 2 * fAvgMag;
  const ekBefore = 0.5 * m * u * u;
  const ekAfter = 0.5 * m * vMs * vMs;
  const ekLoss = Math.max(0, ekBefore - ekAfter);
  const effG = normalizeGravity(g, G_DEFAULT);
  const gForcePeak = fMaxMag / (m * effG);
  const isDangerous = fMaxMag > threshold;

  return {
    massKg: m,
    uMs: u,
    restitution: e,
    g: effG,
    vMs,
    deltaTSec: dt,
    deltaP,
    impulseMag,
    fAvgMag,
    fMaxMag,
    ekBefore,
    ekAfter,
    ekLoss,
    gForcePeak,
    dangerThresholdN: threshold,
    isDangerous
  };
}

function computeNormalizedImpulseDisp(phi, e) {
  return phi - (1 + e) * (0.5 * phi * phi - (1 - Math.cos(2 * Math.PI * phi)) / (4 * Math.PI * Math.PI));
}

function findImpulsePeakDispNorm(e) {
  if (e <= 1e-4) return 0.5;
  const target = 1 / (1 + e);
  let lo = 0.5;
  let hi = 1.0;
  for (let i = 0; i < 16; i += 1) {
    const mid = 0.5 * (lo + hi);
    const g = mid - Math.sin(2 * Math.PI * mid) / (2 * Math.PI);
    if (g < target) lo = mid;
    else hi = mid;
  }
  const phiStop = 0.5 * (lo + hi);
  return Math.max(1e-6, computeNormalizedImpulseDisp(phiStop, e));
}

/**
 * Evaluates instantaneous force F(t), cumulative impulse J(t), velocity v(t),
 * exact elasto-plastic crumple deformation (dx/dτ === v(τ)/u), and kinetic energy
 * at local contact time tauSec ∈ [0, deltaTSec].
 */
export function evaluateImpulseForceAt(tauSec, params = {}) {
  const sum = computeImpulseSummary(params);
  const dt = sum.deltaTSec;
  const tau = clampNum(tauSec, 0, dt);
  const phase = tau / dt;
  const e = sum.restitution;

  // F(t) = F_max * sin^2(π t / Δt)
  const sinTerm = Math.sin(Math.PI * phase);
  const forceMag = sum.fMaxMag * sinTerm * sinTerm;
  const forceN = -forceMag; // acts in -x to decelerate and rebound the cart

  // Exact analytical integral ∫_0^tau F(s) ds = F_avg * [tau - (Δt / 2π) * sin(2π tau / Δt)]
  const integralJ = sum.fAvgMag * (tau - (dt / (2 * Math.PI)) * Math.sin(2 * Math.PI * phase));
  const vMs = sum.uMs - integralJ / sum.massKg;
  const momentum = sum.massKg * vMs;

  // Exact analytical displacement integral of v(τ) so motion ALWAYS matches sign of v(τ)
  const dispNorm = computeNormalizedImpulseDisp(phase, e);
  const peakDispNorm = findImpulsePeakDispNorm(e);
  const endDispNorm = 0.5 * (1 - e);
  const deformFrac = clampNum(dispNorm / peakDispNorm, 0, 1);
  const residualDeformFrac = clampNum(endDispNorm / peakDispNorm, 0, 1);

  const ekNow = 0.5 * sum.massKg * vMs * vMs;
  const ekLossNow = Math.max(0, sum.ekBefore - ekNow);

  return {
    tauSec: tau,
    phase,
    forceMag,
    forceN,
    integralJ,
    vMs,
    momentum,
    deformFrac,
    residualDeformFrac,
    ekNow,
    ekLossNow,
    summary: sum
  };
}

/**
 * Maps normalized timeline progress p ∈ [0, 1] into synchronized 3D + F(t) states.
 * Uses a generous visual impact span proportional to Δt so students clearly see
 * concrete (short impact) vs crumple zone (long soft impact).
 */
export function evaluateImpulseTimeline(simProgress, params = {}) {
  const p = clampNum(simProgress, 0, 1);
  const sum = computeImpulseSummary(params);
  const wallType = params.wallType === 'crumple' ? 'crumple' : 'concrete';
  const preset = WALL_PRESETS[wallType];
  const maxDeformM = clampNum(params.maxDeformM ?? preset.maxDeformM, 0.02, 0.6);

  const tStartImpact = 0.34;
  // Visual window scales smoothly with Δt (0.04s -> ~0.09, 0.28s -> ~0.34)
  const impactSpan = clampNum(0.05 + (sum.deltaTSec / 0.5) * 0.42, 0.06, 0.46);
  const tEndImpact = tStartImpact + impactSpan;
  const approachDist = 4.6;
  const vVisIn = approachDist / tStartImpact;

  const evEnd = evaluateImpulseForceAt(sum.deltaTSec, params);
  const residualDeformFrac = evEnd.residualDeformFrac;
  const endDeformM = maxDeformM * residualDeformFrac;

  let phase = 'approach';
  let cartOffsetM = 0; // 0 = touching uncrushed barrier face, positive = crushed inward, negative = away from barrier
  let vMs = sum.uMs;
  let forceMag = 0;
  let forceN = 0;
  let tauSec = 0;
  let integralJ = 0;
  let deformFrac = 0;
  let deformM = 0;
  let ekNow = sum.ekBefore;
  let ekLossNow = 0;

  if (p < tStartImpact) {
    phase = 'approach';
    const frac = p / tStartImpact;
    cartOffsetM = -approachDist * (1 - frac);
    vMs = sum.uMs;
    ekNow = sum.ekBefore;
    ekLossNow = 0;
  } else if (p <= tEndImpact) {
    phase = 'impact';
    const localFrac = (p - tStartImpact) / impactSpan;
    tauSec = localFrac * sum.deltaTSec;
    const ev = evaluateImpulseForceAt(tauSec, params);
    forceMag = ev.forceMag;
    forceN = ev.forceN;
    integralJ = ev.integralJ;
    vMs = ev.vMs;
    deformFrac = ev.deformFrac;
    deformM = maxDeformM * deformFrac;
    cartOffsetM = deformM;
    ekNow = ev.ekNow;
    ekLossNow = ev.ekLossNow;
  } else {
    phase = 'after';
    tauSec = sum.deltaTSec;
    integralJ = sum.impulseMag;
    vMs = sum.vMs;
    // Retain permanent plastic crush for e < 1 (0 for e = 1 elastic spring)
    deformFrac = residualDeformFrac;
    deformM = endDeformM;
    // Exact 1:1 visual rebound velocity scaled strictly by restitution e from residual contact face:
    // e = 1 -> rebounds at exact same speed as approach; e = 0 -> stops at crushed barrier.
    const vVisOut = sum.restitution * vVisIn;
    cartOffsetM = Math.max(-approachDist, endDeformM - vVisOut * (p - tEndImpact));
    ekNow = sum.ekAfter;
    ekLossNow = sum.ekLoss;
  }

  return {
    progress: p,
    phase,
    wallType,
    tStartImpact,
    tEndImpact,
    impactSpan,
    tauSec,
    cartOffsetM,
    deformFrac,
    residualDeformFrac,
    deformM,
    maxDeformM,
    vMs,
    momentum: sum.massKg * vMs,
    ekNow,
    ekLossNow,
    forceMag,
    forceN,
    integralJ,
    summary: sum
  };
}

/**
 * Generates F(t) samples and verifies trapezoidal integral ≈ impulseMag.
 */
export function sampleForceCurve(params = {}, steps = 120) {
  const n = Math.max(16, Math.round(steps));
  const sum = computeImpulseSummary(params);
  const dt = sum.deltaTSec;
  const points = [];
  let trapArea = 0;

  for (let i = 0; i <= n; i += 1) {
    const t = (i / n) * dt;
    const ev = evaluateImpulseForceAt(t, params);
    points.push({ t, forceMag: ev.forceMag, integralJ: ev.integralJ });
    if (i > 0) {
      const prev = points[i - 1];
      trapArea += 0.5 * (prev.forceMag + ev.forceMag) * (t - prev.t);
    }
  }

  return {
    points,
    deltaTSec: dt,
    fAvgMag: sum.fAvgMag,
    fMaxMag: sum.fMaxMag,
    impulseMag: sum.impulseMag,
    trapezoidalArea: trapArea,
    dangerThresholdN: sum.dangerThresholdN
  };
}
