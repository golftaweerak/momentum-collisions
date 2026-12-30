/**
 * Pure Physics Engine — Mode 4: Ballistic Pendulum (Two-Stage Conservation)
 * Zero DOM / Canvas / Three.js dependencies. Safe for Node.js unit tests.
 *
 * Stage 1 (Inelastic embedding):
 *   V = [m / (m + M)] · u   (Σp conserved, ΔEk/Ek = M / (m + M) lost to heat/sound)
 * Stage 2 (Pendulum swing):
 *   h = V² / (2g)           (Mechanical energy Ek + Ep conserved, Σp NOT conserved)
 *   u = [(m + M) / m] · √(2gh)
 */

function clampNum(v, lo, hi) {
  const n = Number(v);
  if (!Number.isFinite(n)) return lo;
  return Math.max(lo, Math.min(hi, n));
}

import { G_DEFAULT, normalizeGravity } from '../../share/realworld/physics-solvers.js?v=12';

export function solveBallisticPendulum({
  bulletMassKg = 0.02,
  blockMassKg = 1.98,
  bulletSpeedMs = 300,
  ropeLengthM = 1.5,
  g = G_DEFAULT
} = {}) {
  const m = clampNum(bulletMassKg, 0.005, 0.2);
  const M = clampNum(blockMassKg, 0.5, 10.0);
  const u = clampNum(bulletSpeedMs, 50, 700);
  const L = clampNum(ropeLengthM, 0.6, 3.0);
  const G = normalizeGravity(g, G_DEFAULT);

  const totalM = m + M;
  const pInitial = m * u;
  const V = (m / totalM) * u;
  const ekBefore = 0.5 * m * u * u;
  const ekAfterEmbed = 0.5 * totalM * V * V;
  const ekLossJ = Math.max(0, ekBefore - ekAfterEmbed);
  const ekLossFraction = M / totalM;
  const ekLossPct = ekLossFraction * 100;

  const maxHeightM = (V * V) / (2 * G);
  const exceedsHorizontal = maxHeightM > L;
  const overTheTop = maxHeightM >= 2 * L;
  const safeMaxHeightM = Math.min(maxHeightM, L * 0.98);
  const cosTheta = clampNum(1 - safeMaxHeightM / L, -1, 1);
  const maxAngleRad = Math.acos(cosTheta);
  const maxAngleDeg = (maxAngleRad * 180) / Math.PI;
  const epMaxJ = totalM * G * maxHeightM;
  const reconstructedBulletSpeed = (totalM / m) * Math.sqrt(2 * G * maxHeightM);

  return {
    bulletMassKg: m,
    blockMassKg: M,
    totalMassKg: totalM,
    bulletSpeedMs: u,
    ropeLengthM: L,
    g: G,
    pInitial,
    vAfterEmbed: V,
    ekBefore,
    ekAfterEmbed,
    ekLossJ,
    ekLossFraction,
    ekLossPct,
    maxHeightM,
    safeMaxHeightM,
    exceedsHorizontal,
    overTheTop,
    maxAngleRad,
    maxAngleDeg,
    epMaxJ,
    reconstructedBulletSpeed
  };
}

export function evaluateBallisticAt(tSec, params = {}) {
  const sol = solveBallisticPendulum(params);
  const t = Math.max(0, Number(tSec) || 0);
  const tHit = clampNum(0.45 * (300 / sol.bulletSpeedMs), 0.28, 0.65);
  const tEmbedEnd = tHit + 0.17;
  const omega = Math.sqrt(sol.g / sol.ropeLengthM);
  const tQuarter = (Math.PI * 0.5) / omega;
  const cyclePeriodSec = tEmbedEnd + (2 * Math.PI) / omega;

  let phase = 'flight';
  let bulletRelX = -2.2;
  let embedded = false;
  let angleRad = 0;
  let heightM = 0;
  let vBullet = sol.bulletSpeedMs;
  let vBlock = 0;
  let heatGlow = 0;
  let pNow = sol.pInitial;
  let ekNow = sol.ekBefore;
  let epNow = 0;
  let heatJ = 0;

  if (t < tHit) {
    phase = 'flight';
    const frac = t / tHit;
    bulletRelX = -2.2 * (1 - frac);
    vBullet = sol.bulletSpeedMs;
    pNow = sol.pInitial;
    ekNow = sol.ekBefore;
  } else if (t <= tEmbedEnd) {
    phase = 'embed';
    embedded = true;
    const u = (t - tHit) / (tEmbedEnd - tHit);
    const w = 0.5 * (1 - Math.cos(Math.PI * u));
    bulletRelX = 0;
    heatGlow = Math.sin(Math.PI * u);
    // Exact momentum & energy accounting during embedding:
    //   m*vBullet + M*vBlock === m*u  AND  ekNow + heatJ === ekBefore
    vBlock = sol.vAfterEmbed * w;
    vBullet = sol.bulletSpeedMs * (1 - w) + sol.vAfterEmbed * w;
    pNow = sol.bulletMassKg * vBullet + sol.blockMassKg * vBlock;
    heatJ = sol.ekLossJ * w * (2 - w);
    ekNow = Math.max(0, sol.ekBefore - heatJ);
  } else {
    phase = 'swing';
    embedded = true;
    bulletRelX = 0;
    const dt = t - tEmbedEnd;
    // Smooth harmonic pendulum oscillation: 0 -> +maxAngle -> 0 -> -maxAngle -> 0
    const energyPhase = Math.sin(dt * omega);
    angleRad = sol.maxAngleRad * energyPhase;
    heightM = sol.ropeLengthM * (1 - Math.cos(angleRad));
    const ekSwingBudget = sol.exceedsHorizontal
      ? sol.totalMassKg * sol.g * sol.safeMaxHeightM
      : sol.ekAfterEmbed;
    epNow = Math.min(ekSwingBudget, sol.totalMassKg * sol.g * heightM);
    ekNow = Math.max(0, ekSwingBudget - epNow);
    const speedMag = Math.sqrt((2 * ekNow) / sol.totalMassKg);
    const dir = Math.cos(dt * omega) >= 0 ? 1 : -1;
    vBlock = speedMag * dir;
    vBullet = vBlock;
    pNow = sol.totalMassKg * vBlock;
    heatJ = sol.ekLossJ;
    heatGlow = Math.max(0, 0.55 - dt * 0.45);
  }

  return {
    tSec: t,
    tHit,
    tEmbedEnd,
    tPeak: tEmbedEnd + tQuarter,
    cyclePeriodSec,
    phase,
    embedded,
    bulletRelX,
    angleRad,
    heightM,
    vBullet,
    vBlock,
    heatGlow,
    pNow,
    ekNow,
    epNow,
    heatJ,
    solution: sol
  };
}
