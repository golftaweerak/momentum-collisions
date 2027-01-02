/**
 * Live Expandable Mini-Chart & Unified Conservation Bar Chart (v8)
 * Pure Canvas 2D — ZERO roundRect() calls, ZERO Emoji, Zero-Idle-GPU on-demand.
 * Two views:
 *   1) 'bars'  -> Live Σp (cyan), ΣEk (amber), Ep (emerald in Mode 4), ΔE_loss (orange) vs dashed 100% ref
 *   2) 'curve' -> Contextual live graph per mode:
 *        - Mode 1: F(t) + ∫F dt area + 200 kN danger line + live dot
 *        - Mode 2A: ΔEk(e) loss curve + current e dot
 *        - Mode 2B: Ek1 vs Ek2 recoil energy bars
 *        - Mode 3A: 2D Momentum vector triangle (p0 vs p1 + p2)
 *        - Mode 3B: Σp vs ΣEk with 100% dashed reference
 *        - Mode 4: h(u) parabola + current dot + h = L slack limit
 */

import { WALL_PRESETS, evaluateImpulseTimeline, sampleForceCurve } from '../core/physics-impulse.js?v=45';
import { solveCollision1D, evaluateAirTrackAt, evaluateExplosionAt } from '../core/physics-collision1d.js?v=45';
import { solveCollision2D, evaluateCollision2DAt, solveNewtonsCradle } from '../core/physics-collision2d.js?v=45';
import { solveBallisticPendulum, evaluateBallisticAt } from '../core/physics-ballistic.js?v=45';
import { tokenizeCanvasMath, drawMcMathTokens } from '../core/math-render.js?v=45';

function prepCanvas(canvas) {
  if (!canvas) return null;
  const r = canvas.getBoundingClientRect();
  if (r.width < 40 || r.height < 40) return null;
  const dpr = Math.min(typeof window !== 'undefined' ? (window.devicePixelRatio || 1) : 1, 2);
  const pw = Math.round(r.width * dpr);
  const ph = Math.round(r.height * dpr);
  if (canvas.width !== pw || canvas.height !== ph) {
    canvas.width = pw;
    canvas.height = ph;
  }
  const ctx = canvas.getContext('2d');
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  return { ctx, w: r.width, h: r.height };
}

function getColors(isDark) {
  return {
    bg: isDark ? 'rgba(9, 17, 34, 0.92)' : 'rgba(248, 250, 252, 0.98)',
    track: isDark ? 'rgba(30, 41, 59, 0.85)' : 'rgba(203, 213, 225, 0.55)',
    grid: isDark ? 'rgba(148, 163, 184, 0.16)' : 'rgba(51, 65, 85, 0.14)',
    axis: isDark ? 'rgba(148, 163, 184, 0.42)' : 'rgba(51, 65, 85, 0.36)',
    text: isDark ? '#e2e8f0' : '#0f172a',
    muted: isDark ? '#94a3b8' : '#475569',
    ref: isDark ? 'rgba(248, 250, 252, 0.65)' : 'rgba(15, 23, 42, 0.55)',
    p: isDark ? '#38bdf8' : '#0284c7',
    ek: isDark ? '#f59e0b' : '#d97706',
    ep: isDark ? '#10b981' : '#059669',
    loss: isDark ? '#f97316' : '#ea580c',
    danger: '#ef4444'
  };
}

function computeConservationSnapshot(state) {
  const mode = state.activeMode || 'mode1';

  if (mode === 'mode1') {
    const preset = WALL_PRESETS[state.wallType === 'crumple' ? 'crumple' : 'concrete'];
    const sim = evaluateImpulseTimeline(state.impulseProgress ?? 0, {
      wallType: preset.id,
      massKg: state.massKg ?? 1000,
      uMs: state.uMs ?? 15,
      restitution: state.restitution ?? preset.restitution,
      deltaTSec: state.deltaTSec ?? preset.deltaTSec,
      g: state.g
    });
    const sum = sim.summary;
    const pRef = Math.max(1e-6, sum.massKg * sum.uMs);
    const eRef = Math.max(1e-6, sum.ekBefore);
    return {
      title: 'ระบบเปิด: แรงดลกำแพง (Σp เปลี่ยน)',
      bipolarP: true,
      pFrac: sim.momentum / pRef,
      pText: `${(sim.momentum / 1000).toFixed(1)} kN·s`,
      ekFrac: sim.ekNow / eRef,
      ekText: `${((sim.ekNow / eRef) * 100).toFixed(0)}%`,
      epFrac: 0,
      lossFrac: sim.ekLossNow / eRef,
      lossText: `${((sim.ekLossNow / eRef) * 100).toFixed(0)}%`,
      scaleMax: 1.0,
      note: sim.phase === 'impact' ? 'แรงภายนอกจากกำแพงเปลี่ยน Σp' : 'ก่อนชน = เส้นประ 100%'
    };
  }

  if (mode === 'mode2' && state.mode2SubView === '2B') {
    const sim = evaluateExplosionAt(state.simTime2 ?? 0, {
      m1: state.expM1 ?? 2,
      m2: state.expM2 ?? 6,
      springEnergyJ: state.springEnergyJ ?? 24
    });
    const eRef = Math.max(1e-6, sim.solution.springEnergyJ);
    const pMax = Math.max(1e-6, Math.abs(sim.solution.p1));
    return {
      title: 'แยกส่วน 1D: Σp = 0 • Esp → Ek',
      bipolarP: true,
      pFrac: (sim.p1 + sim.p2) / pMax,
      pLeftFrac: sim.p1 / pMax,
      pRightFrac: sim.p2 / pMax,
      pText: `${sim.pTotal.toFixed(2)} (0)`,
      ekFrac: sim.ekTotal / eRef,
      ekText: `${((sim.ekTotal / eRef) * 100).toFixed(0)}%`,
      epFrac: Math.max(0, 1 - sim.ekTotal / eRef),
      epLabel: 'Esp',
      lossFrac: 0,
      lossText: '0%',
      scaleMax: 1.0,
      note: 'Σp = 0 คงตัว • พลังงานสปริงเปลี่ยนเป็น Ek เพิ่มขึ้น'
    };
  }

  if (mode === 'mode2') {
    const sim = evaluateAirTrackAt(state.simTime2 ?? 0, {
      m1: state.m1 ?? 2,
      m2: state.m2 ?? 2,
      u1: state.u1 ?? 4,
      u2: state.u2 ?? 0,
      e: state.restitution1d ?? 1
    });
    const sol = sim.solution;
    const pRef = Math.max(1e-6, Math.abs(sol.pBefore));
    const eRef = Math.max(1e-6, sol.ekBefore);
    return {
      title: 'สถานะอนุรักษ์: การชน 1 มิติ',
      bipolarP: false,
      pFrac: Math.abs(sol.pBefore) > 1e-6 ? Math.abs(sim.pTotal) / pRef : 1,
      pText: `${sim.pTotal.toFixed(1)} kg·m/s`,
      ekFrac: sim.ekTotal / eRef,
      ekText: `${((sim.ekTotal / eRef) * 100).toFixed(0)}%`,
      epFrac: 0,
      lossFrac: sim.ekLossNow / eRef,
      lossText: `${((sim.ekLossNow / eRef) * 100).toFixed(0)}%`,
      scaleMax: 1.0,
      note: sim.hitEndStop ? 'ชนปลายราง (มีแรงภายนอก)' : 'Ek + Eloss = 100% ของก่อนชน'
    };
  }

  if (mode === 'mode3' && state.mode3SubView === '3B') {
    const sol = solveNewtonsCradle({
      liftCount: state.cradleLift ?? 2,
      mode: state.cradleMode || 'real',
      g: state.g
    });
    const ekRatio = sol.ekRatioPct / 100;
    const scaleMax = Math.max(1.0, ekRatio > 1 ? Math.max(2.0, ekRatio) : 1.0);
    return {
      title: 'สถานะอนุรักษ์: เปลลูกตุ้มนิวตัน',
      bipolarP: false,
      pFrac: 1.0,
      pText: '100%',
      ekFrac: ekRatio,
      ekText: `${sol.ekRatioPct.toFixed(0)}%`,
      ekDanger: sol.violatesEnergy,
      epFrac: 0,
      lossFrac: sol.ekRatioPct < 100 ? (100 - sol.ekRatioPct) / 100 : 0,
      lossText: sol.ekRatioPct < 100 ? `${(100 - sol.ekRatioPct).toFixed(0)}%` : '0%',
      scaleMax,
      note: sol.violatesEnergy
        ? (sol.ekRatioPct > 100 ? 'ผิดกฎพลังงาน! Ek เกิน 100%' : 'ผิดกฎพลังงาน! Ek หายไป')
        : 'p = 100% และ Ek = 100%'
    };
  }

  if (mode === 'mode3') {
    const sim = evaluateCollision2DAt(state.simTime3A ?? 0, {
      m1: state.m1_2d ?? 1,
      m2: state.m2_2d ?? 1,
      u1: state.u1_2d ?? 4.5,
      bRatio: state.bRatio ?? 0.55,
      e: state.restitution2d ?? 1
    });
    const sol = sim.solution;
    const pMag = Math.hypot(sim.pNowX, sim.pNowZ);
    const pRef = Math.max(1e-6, Math.abs(sol.pBeforeX));
    const eRef = Math.max(1e-6, sol.ekBefore);
    return {
      title: 'สถานะอนุรักษ์: ชนแฉลบ 2 มิติ',
      bipolarP: false,
      pFrac: pMag / pRef,
      pText: `${pMag.toFixed(2)} kg·m/s`,
      ekFrac: sim.ekNow / eRef,
      ekText: `${((sim.ekNow / eRef) * 100).toFixed(0)}%`,
      epFrac: 0,
      lossFrac: sim.ekLossNow / eRef,
      lossText: `${((sim.ekLossNow / eRef) * 100).toFixed(0)}%`,
      scaleMax: 1.0,
      note: sol.isRightAngle ? 'มุมแยกตัว 90.0° พอดี!' : 'Ek + Eloss = 100%'
    };
  }

  // Mode 4 (Ballistic Pendulum)
  const sim = evaluateBallisticAt(state.simTime4 ?? 0, {
    bulletMassKg: (state.bulletMassG ?? 20) / 1000,
    blockMassKg: state.blockMassKg ?? 1.98,
    bulletSpeedMs: state.bulletSpeedMs ?? 300,
    ropeLengthM: state.pendulumLenM ?? 1.5,
    g: state.g
  });
  const sol = sim.solution;
  const pRef = Math.max(1e-6, sol.pInitial);
  const eRef = Math.max(1e-6, sol.ekBefore);
  const heatFrac = sim.heatJ / eRef;
  const bTitle = sim.phase === 'flight'
    ? 'ลูกตุ้มขีปนศาสตร์: ก่อนชน'
    : (sim.phase === 'embed' ? 'ช่วง 1 ฝังตัว: อนุรักษ์ Σp • เสีย Ek → Q' : 'ช่วง 2 แกว่งขึ้น: อนุรักษ์พลังงานกล');
  const bNote = sim.phase === 'flight'
    ? 'ก่อนชน: พลังงานจลน์ทั้งหมดอยู่ที่กระสุน (ยังไม่เสีย Q)'
    : (sim.phase === 'embed' ? 'อนุรักษ์ Σp เท่านั้น • Ek หลังชน = [m/(m+M)]Ek0' : 'ช่วงแกว่ง: Ek → Ep (อนุรักษ์พลังงานกล • Σp ไม่คงตัว)');
  const bNoteFinal = sol.exceedsHorizontal ? `${bNote} • เชือกเริ่มหย่อน (h > L)` : bNote;
  return {
    title: bTitle,
    bipolarP: true,
    pFrac: sim.pNow / pRef,
    pText: `${sim.pNow >= 0 ? '+' : ''}${sim.pNow.toFixed(2)}`,
    ekFrac: sim.ekNow / eRef,
    epFrac: sim.epNow / eRef,
    epLabel: 'Ep',
    ekText: `${((sim.ekNow + sim.epNow) / eRef * 100).toFixed(1)}%`,
    lossFrac: heatFrac,
    lossText: `${(heatFrac * 100).toFixed(1)}%`,
    scaleMax: 1.0,
    note: bNoteFinal
  };
}

export function renderConservationBarsOnCanvas(ctx, w, h, state, isDark = true) {
  const c = getColors(isDark);
  const snap = computeConservationSnapshot(state);

  ctx.fillStyle = c.bg;
  ctx.fillRect(0, 0, w, h);

  const compact = w < 300 || h < 160;
  const padL = compact ? 52 : 76;
  const padR = compact ? 58 : 78;
  const padT = compact ? 22 : 28;
  const padB = compact ? 18 : 24;
  const barW = Math.max(60, w - padL - padR);
  const rows = 3;
  const rowGap = Math.max(18, Math.floor((h - padT - padB) / rows));
  const barH = compact ? 9 : 13;

  // Header title
  ctx.fillStyle = c.muted;
  ctx.font = `600 ${compact ? 10 : 11}px Sarabun, sans-serif`;
  ctx.textAlign = 'left';
  ctx.textBaseline = 'top';
  ctx.fillText(snap.title, 8, 5);

  // Vertical dashed 100% reference line
  const refX = snap.bipolarP
    ? padL + barW * 0.5 + (1.0 / snap.scaleMax) * (barW * 0.5)
    : padL + (1.0 / snap.scaleMax) * barW;

  const drawRow = (idx, label, drawFill, valText, valColor) => {
    const ry = padT + idx * rowGap + (rowGap - barH) * 0.5;
    ctx.fillStyle = c.track;
    ctx.fillRect(padL, ry, barW, barH);
    drawFill(ry);

    drawMcMathTokens(ctx, tokenizeCanvasMath(label), padL - 7, ry + barH * 0.5, c.text, compact ? 10 : 11, '600', 'Sarabun, Kanit, sans-serif', 'right', null);

    ctx.fillStyle = valColor;
    ctx.font = `700 ${compact ? 9.5 : 11}px Sarabun, sans-serif`;
    ctx.textAlign = 'left';
    ctx.fillText(valText, padL + barW + 6, ry + barH * 0.5);
  };

  // Row 0: Total momentum Σp
  drawRow(0, 'รวม p', (ry) => {
    ctx.fillStyle = c.p;
    if (snap.bipolarP) {
      const midX = padL + barW * 0.5;
      if (snap.pLeftFrac !== undefined && snap.pRightFrac !== undefined) {
        const lw = Math.min(barW * 0.5, Math.abs(snap.pLeftFrac) * barW * 0.5);
        const rw = Math.min(barW * 0.5, Math.abs(snap.pRightFrac) * barW * 0.5);
        ctx.fillRect(midX - lw, ry, lw, barH);
        ctx.fillRect(midX, ry, rw, barH);
      } else {
        const f = Math.max(-1, Math.min(1, snap.pFrac));
        const dw = Math.abs(f) * barW * 0.5;
        ctx.fillRect(f >= 0 ? midX : midX - dw, ry, dw, barH);
      }
      ctx.fillStyle = c.ref;
      ctx.fillRect(midX - 0.75, ry - 2, 1.5, barH + 4);
    } else {
      const dw = barW * Math.max(0, Math.min(1, snap.pFrac / snap.scaleMax));
      ctx.fillRect(padL, ry, dw, barH);
    }
  }, snap.pText, c.p);

  // Row 1: Kinetic (+ Potential) Energy
  drawRow(1, snap.epFrac > 0.005 ? 'Ek+Ep' : 'รวม Ek', (ry) => {
    const ekW = barW * Math.max(0, Math.min(1, snap.ekFrac / snap.scaleMax));
    const epW = barW * Math.max(0, Math.min(1 - ekW / barW, snap.epFrac / snap.scaleMax));
    ctx.fillStyle = snap.ekDanger ? c.danger : c.ek;
    ctx.fillRect(padL, ry, ekW, barH);
    if (epW > 0.5) {
      ctx.fillStyle = c.ep;
      ctx.fillRect(padL + ekW, ry, epW, barH);
    }
  }, snap.ekText, snap.ekDanger ? c.danger : c.ek);

  // Row 2: Energy loss ΔEloss
  drawRow(2, 'สูญเสีย', (ry) => {
    const lw = barW * Math.max(0, Math.min(1, snap.lossFrac / snap.scaleMax));
    ctx.fillStyle = c.loss;
    ctx.fillRect(padL, ry, lw, barH);
  }, snap.lossText, c.loss);

  // 100% dashed reference line across Ek & loss rows (and p when unipolar)
  const refTop = snap.bipolarP ? padT + rowGap : padT;
  const refBot = padT + rows * rowGap;
  ctx.save();
  ctx.strokeStyle = c.ref;
  ctx.setLineDash([3, 3]);
  ctx.lineWidth = 1.2;
  ctx.beginPath();
  ctx.moveTo(refX, refTop);
  ctx.lineTo(refX, refBot);
  ctx.stroke();
  ctx.restore();

  // Bottom footnote
  ctx.fillStyle = c.muted;
  ctx.font = `500 ${compact ? 9 : 10}px Sarabun, sans-serif`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'bottom';
  ctx.fillText(snap.note, w * 0.5, h - 3);
}

function renderMiniCurve(ctx, w, h, state, isDark) {
  const c = getColors(isDark);
  ctx.fillStyle = c.bg;
  ctx.fillRect(0, 0, w, h);

  const pad = { l: 34, r: 10, t: 20, b: 22 };
  const pw = w - pad.l - pad.r;
  const ph = h - pad.t - pad.b;

  const drawAxes = (title, xLabel) => {
    ctx.strokeStyle = c.axis;
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(pad.l, pad.t);
    ctx.lineTo(pad.l, h - pad.b);
    ctx.lineTo(w - pad.r, h - pad.b);
    ctx.stroke();

    ctx.fillStyle = c.muted;
    ctx.font = '600 9.5px Sarabun, sans-serif';
    ctx.textAlign = 'left';
    ctx.textBaseline = 'top';
    ctx.fillText(title, 8, 4);
    ctx.textAlign = 'center';
    ctx.textBaseline = 'bottom';
    ctx.fillText(xLabel, pad.l + pw * 0.5, h - 3);
  };

  const mode = state.activeMode || 'mode1';

  if (mode === 'mode1') {
    const preset = WALL_PRESETS[state.wallType === 'crumple' ? 'crumple' : 'concrete'];
    const params = {
      wallType: preset.id,
      massKg: state.massKg ?? 1000,
      uMs: state.uMs ?? 15,
      restitution: state.restitution ?? preset.restitution,
      deltaTSec: state.deltaTSec ?? preset.deltaTSec
    };
    const sim = evaluateImpulseTimeline(state.impulseProgress ?? 0, params);
    const curve = sampleForceCurve(params, 70);
    const maxT = Math.max(0.46, Math.ceil((params.deltaTSec ?? 0.04) * 1.12 * 20) / 20);
    const maxF = Math.max(curve.fMaxMag, 200000) * 1.16;
    drawAxes('กราฟแรงดล F(t)', `เวลา t (0–${maxT.toFixed(2)} s)`);

    // 200 kN danger dashed line
    const dy = h - pad.b - (200000 / maxF) * ph;
    ctx.save();
    ctx.strokeStyle = 'rgba(239, 68, 68, 0.72)';
    ctx.setLineDash([4, 3]);
    ctx.beginPath(); ctx.moveTo(pad.l, dy); ctx.lineTo(w - pad.r, dy); ctx.stroke();
    ctx.restore();

    // Shaded ∫F dt up to curTau
    if (sim.tauSec > 0.0005) {
      ctx.fillStyle = 'rgba(249, 115, 22, 0.35)';
      ctx.beginPath();
      ctx.moveTo(pad.l, h - pad.b);
      for (const pt of curve.points) {
        if (pt.t > sim.tauSec) break;
        ctx.lineTo(pad.l + (pt.t / maxT) * pw, h - pad.b - (pt.forceMag / maxF) * ph);
      }
      ctx.lineTo(pad.l + (sim.tauSec / maxT) * pw, h - pad.b - (sim.forceMag / maxF) * ph);
      ctx.lineTo(pad.l + (sim.tauSec / maxT) * pw, h - pad.b);
      ctx.closePath();
      ctx.fill();
    }

    ctx.strokeStyle = c.loss;
    ctx.lineWidth = 2;
    ctx.beginPath();
    curve.points.forEach((pt, i) => {
      const px = pad.l + (pt.t / maxT) * pw;
      const py = h - pad.b - (pt.forceMag / maxF) * ph;
      if (i === 0) ctx.moveTo(px, py); else ctx.lineTo(px, py);
    });
    ctx.stroke();

    const cx = pad.l + (Math.min(maxT, sim.tauSec) / maxT) * pw;
    const cy = h - pad.b - (sim.forceMag / maxF) * ph;
    ctx.fillStyle = c.p;
    ctx.beginPath(); ctx.arc(cx, cy, 4, 0, Math.PI * 2); ctx.fill();
    return;
  }

  if (mode === 'mode2' && state.mode2SubView === '2B') {
    const sol = solveExplosion1D({ m1: state.expM1 ?? 2, m2: state.expM2 ?? 6, springEnergyJ: state.springEnergyJ ?? 24 });
    drawAxes('แบ่งพลังงานจลน์ Ek1 vs Ek2', `|v1/v2| = ${sol.speedRatio.toFixed(2)}×`);
    const maxE = Math.max(sol.ek1, sol.ek2, 1);
    const bh = 16;
    const y1 = pad.t + ph * 0.25;
    const y2 = pad.t + ph * 0.65;
    ctx.fillStyle = c.ek;
    ctx.fillRect(pad.l, y1, (sol.ek1 / maxE) * pw, bh);
    ctx.fillStyle = c.p;
    ctx.fillRect(pad.l, y2, (sol.ek2 / maxE) * pw, bh);
    ctx.fillStyle = c.text;
    ctx.font = '600 9px Sarabun, sans-serif';
    ctx.textAlign = 'right';
    ctx.textBaseline = 'middle';
    ctx.fillText('Ek1', pad.l - 4, y1 + bh * 0.5);
    ctx.fillText('Ek2', pad.l - 4, y2 + bh * 0.5);
    return;
  }

  if (mode === 'mode2') {
    const curE = state.restitution1d ?? 1;
    let maxLoss = 0;
    const pts = [];
    for (let i = 0; i <= 30; i += 1) {
      const e = i / 30;
      const sol = solveCollision1D({ m1: state.m1 ?? 2, m2: state.m2 ?? 2, u1: state.u1 ?? 4, u2: state.u2 ?? 0, e });
      const lp = sol.ekBefore > 1e-6 ? (sol.ekLoss / sol.ekBefore) * 100 : 0;
      if (lp > maxLoss) maxLoss = lp;
      pts.push({ e, lp });
    }
    const yMax = Math.max(12, maxLoss * 1.18);
    drawAxes('สูญเสีย Ek (%) เทียบค่า e', 'สัมประสิทธิ์ e (0 → 1)');
    ctx.strokeStyle = c.ek;
    ctx.lineWidth = 2;
    ctx.beginPath();
    pts.forEach((pt, i) => {
      const px = pad.l + pt.e * pw;
      const py = h - pad.b - (pt.lp / yMax) * ph;
      if (i === 0) ctx.moveTo(px, py); else ctx.lineTo(px, py);
    });
    ctx.stroke();

    const cs = solveCollision1D({ m1: state.m1 ?? 2, m2: state.m2 ?? 2, u1: state.u1 ?? 4, u2: state.u2 ?? 0, e: curE });
    const cl = cs.ekBefore > 1e-6 ? (cs.ekLoss / cs.ekBefore) * 100 : 0;
    ctx.fillStyle = c.p;
    ctx.beginPath(); ctx.arc(pad.l + curE * pw, h - pad.b - (cl / yMax) * ph, 4, 0, Math.PI * 2); ctx.fill();
    return;
  }

  if (mode === 'mode3' && state.mode3SubView === '3A') {
    const sol = solveCollision2D({
      m1: state.m1_2d ?? 1, m2: state.m2_2d ?? 1,
      u1: state.u1_2d ?? 4.5, bRatio: state.bRatio ?? 0.55, e: state.restitution2d ?? 1
    });
    ctx.fillStyle = c.muted;
    ctx.font = '600 9.5px Sarabun, sans-serif';
    ctx.textAlign = 'left';
    ctx.textBaseline = 'top';
    ctx.fillText('สามเหลี่ยมโมเมนตัม p1 + p2 = p0', 8, 4);

    const maxX = Math.max(sol.pBeforeX, sol.p1x, sol.p2x, 0.5);
    const maxZ = Math.max(Math.abs(sol.p1z), Math.abs(sol.p2z), 0.5);
    const sc = Math.min((w - 40) / (maxX * 1.15), (h - 46) / (maxZ * 2.1));
    const ox = 20;
    const oy = h * 0.56;

    const arrow = (x1, y1, x2, y2, color, dash = []) => {
      ctx.save();
      ctx.strokeStyle = color;
      ctx.lineWidth = 2;
      ctx.setLineDash(dash);
      ctx.beginPath(); ctx.moveTo(x1, y1); ctx.lineTo(x2, y2); ctx.stroke();
      ctx.restore();
    };
    arrow(ox, oy, ox + sol.pBeforeX * sc, oy, c.muted, [4, 3]);
    arrow(ox, oy, ox + sol.p1x * sc, oy + sol.p1z * sc, c.ep);
    arrow(ox + sol.p1x * sc, oy + sol.p1z * sc, ox + (sol.p1x + sol.p2x) * sc, oy + (sol.p1z + sol.p2z) * sc, c.p);

    ctx.fillStyle = c.muted;
    ctx.font = '500 9px Sarabun, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'bottom';
    const isHeadOnStop = Math.abs(sol.bRatio) <= 0.03 && sol.speed1 <= 1e-4;
    ctx.fillText(sol.isRightAngle ? 'ตั้งฉาก 90.0° พอดี' : (isHeadOnStop ? 'ชนตรง (v₁ = 0 ไม่นิยามมุม)' : `มุมแยกตัว ${sol.sepAngleDeg.toFixed(1)}°`), w * 0.5, h - 3);
    return;
  }

  if (mode === 'mode3') {
    renderConservationBarsOnCanvas(ctx, w, h, state, isDark);
    return;
  }

  // Mode 4: h(u) parabola
  const ropeL = state.pendulumLenM ?? 1.5;
  const maxSol = solveBallisticPendulum({
    bulletMassKg: (state.bulletMassG ?? 20) / 1000,
    blockMassKg: state.blockMassKg ?? 1.98,
    bulletSpeedMs: 600,
    ropeLengthM: ropeL,
    g: state.g
  });
  const maxHCm = Math.max(20, maxSol.maxHeightM * 100 * 1.15);
  drawAxes('ความสูง h(u) ลูกตุ้ม', 'ความเร็ว u (0–600 m/s)');
  if (ropeL * 100 < maxHCm) {
    const yL = h - pad.b - ((ropeL * 100) / maxHCm) * ph;
    ctx.save();
    ctx.strokeStyle = 'rgba(245, 158, 11, 0.78)';
    ctx.setLineDash([4, 3]);
    ctx.beginPath(); ctx.moveTo(pad.l, yL); ctx.lineTo(w - pad.r, yL); ctx.stroke();
    ctx.restore();
    ctx.fillStyle = isDark ? '#fbbf24' : '#b45309';
    ctx.font = '600 8.5px Sarabun, sans-serif';
    ctx.textAlign = 'right';
    ctx.textBaseline = 'bottom';
    ctx.fillText(`h = L (${(ropeL * 100).toFixed(0)} cm)`, w - pad.r - 2, yL - 1);
  }
  ctx.strokeStyle = c.ep;
  ctx.lineWidth = 2;
  ctx.beginPath();
  for (let i = 0; i <= 24; i += 1) {
    const u = (i / 24) * 600;
    const sol = solveBallisticPendulum({
      bulletMassKg: (state.bulletMassG ?? 20) / 1000,
      blockMassKg: state.blockMassKg ?? 1.98,
      bulletSpeedMs: Math.max(50, u),
      ropeLengthM: state.pendulumLenM ?? 1.5,
      g: state.g
    });
    const hh = u < 5 ? 0 : sol.maxHeightM * 100;
    const px = pad.l + (u / 600) * pw;
    const py = h - pad.b - (hh / maxHCm) * ph;
    if (i === 0) ctx.moveTo(px, py); else ctx.lineTo(px, py);
  }
  ctx.stroke();

  const curU = state.bulletSpeedMs ?? 300;
  const cs = solveBallisticPendulum({
    bulletMassKg: (state.bulletMassG ?? 20) / 1000,
    blockMassKg: state.blockMassKg ?? 1.98,
    bulletSpeedMs: curU,
    ropeLengthM: state.pendulumLenM ?? 1.5,
    g: state.g
  });
  ctx.fillStyle = c.loss;
  ctx.beginPath();
  ctx.arc(pad.l + (curU / 600) * pw, h - pad.b - Math.min(1, (cs.maxHeightM * 100) / maxHCm) * ph, 4, 0, Math.PI * 2);
  ctx.fill();
}

export function renderMiniChart(canvas, state, { view = 'bars', isDark = true } = {}) {
  const prep = prepCanvas(canvas);
  if (!prep) return;
  if (view === 'curve') renderMiniCurve(prep.ctx, prep.w, prep.h, state, isDark);
  else renderConservationBarsOnCanvas(prep.ctx, prep.w, prep.h, state, isDark);
}
