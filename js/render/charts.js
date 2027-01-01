/**
 * Live Scientific Charts Panel (#panelCharts & Desktop Split 50:50)
 * 4 honest 0-based charts with numeric X/Y axis ticks, >= 10% headroom,
 * auto-scaled small-loss ΔEk curve, and live current-state marker dots.
 */

import { WALL_PRESETS, evaluateImpulseTimeline, sampleForceCurve } from '../core/physics-impulse.js?v=43';
import { solveCollision1D } from '../core/physics-collision1d.js?v=43';
import { solveCollision2D } from '../core/physics-collision2d.js?v=43';
import { solveBallisticPendulum } from '../core/physics-ballistic.js?v=43';
import { renderConservationBarsOnCanvas } from './mini-chart.js?v=43';
import { tokenizeCanvasMath, drawMcMathTokens } from '../core/math-render.js?v=43';

function prepCanvas(canvas) {
  if (!canvas) return null;
  const r = canvas.getBoundingClientRect();
  if (r.width < 40 || r.height < 40) return null;
  const dpr = Math.min(window.devicePixelRatio || 1, 2);
  canvas.width = Math.round(r.width * dpr);
  canvas.height = Math.round(r.height * dpr);
  const ctx = canvas.getContext('2d');
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  return { ctx, w: r.width, h: r.height };
}

function drawFrame(ctx, w, h, isDark, xLabel, yLabel, xTicks = [], yTicks = []) {
  const pad = { l: 54, r: 16, t: 22, b: 38 };
  const pw = w - pad.l - pad.r;
  const ph = h - pad.t - pad.b;

  ctx.fillStyle = isDark ? 'rgba(9, 17, 34, 0.92)' : 'rgba(248, 250, 252, 0.98)';
  ctx.fillRect(0, 0, w, h);

  // Subtle horizontal gridlines
  ctx.strokeStyle = isDark ? 'rgba(148, 163, 184, 0.12)' : 'rgba(51, 65, 85, 0.10)';
  ctx.lineWidth = 1;
  yTicks.forEach((tk) => {
    const gy = h - pad.b - tk.frac * ph;
    ctx.beginPath(); ctx.moveTo(pad.l, gy); ctx.lineTo(w - pad.r, gy); ctx.stroke();
  });

  // Axes
  ctx.strokeStyle = isDark ? 'rgba(148, 163, 184, 0.34)' : 'rgba(51, 65, 85, 0.30)';
  ctx.lineWidth = 1.2;
  ctx.beginPath();
  ctx.moveTo(pad.l, pad.t);
  ctx.lineTo(pad.l, h - pad.b);
  ctx.lineTo(w - pad.r, h - pad.b);
  ctx.stroke();

  // Numeric tick labels
  ctx.fillStyle = isDark ? '#94a3b8' : '#475569';
  ctx.font = '500 10px Sarabun, sans-serif';
  ctx.textAlign = 'right';
  ctx.textBaseline = 'middle';
  yTicks.forEach((tk) => {
    const gy = h - pad.b - tk.frac * ph;
    ctx.fillText(tk.label, pad.l - 6, gy);
  });

  ctx.textAlign = 'center';
  ctx.textBaseline = 'top';
  xTicks.forEach((tk) => {
    const gx = pad.l + tk.frac * pw;
    ctx.fillText(tk.label, gx, h - pad.b + 4);
  });

  ctx.fillStyle = isDark ? '#cbd5e1' : '#334155';
  ctx.font = '600 10px Sarabun, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'bottom';
  ctx.fillText(xLabel, pad.l + pw * 0.5, h - 4);
  ctx.textAlign = 'left';
  ctx.textBaseline = 'top';
  ctx.fillText(yLabel, 8, 5);
  return { pad, pw, ph };
}

function renderImpulseChart(state, isDark) {
  const prep = prepCanvas(document.getElementById('mcChartImpulse'));
  if (!prep) return;
  const { ctx, w, h } = prep;
  const presetKey = state.wallType === 'crumple' ? 'crumple' : 'concrete';
  const altKey = presetKey === 'concrete' ? 'crumple' : 'concrete';
  const activeDt = state.deltaTSec ?? WALL_PRESETS[presetKey].deltaTSec;
  const base = { massKg: state.massKg ?? 1000, uMs: state.uMs ?? 15, restitution: state.restitution ?? 0.15, dangerThresholdN: 200000, g: state.g };
  const cActive = sampleForceCurve({ ...base, deltaTSec: activeDt }, 80);
  const cAlt = sampleForceCurve({ ...base, deltaTSec: WALL_PRESETS[altKey].deltaTSec }, 80);
  const maxF = Math.max(cActive.fMaxMag, cAlt.fMaxMag, 200000) * 1.15;
  const maxT = Math.max(0.46, Math.ceil(Math.max(activeDt, WALL_PRESETS[altKey].deltaTSec) * 1.12 * 20) / 20);
  const maxFKn = maxF / 1000;

  const { pad, pw, ph } = drawFrame(
    ctx, w, h, isDark,
    'เวลา t (s)', 'แรง F (kN)',
    [{ frac: 0, label: '0' }, { frac: 0.5, label: `${(maxT * 0.5).toFixed(2)}` }, { frac: 1, label: `${maxT.toFixed(2)}` }],
    [{ frac: 0, label: '0' }, { frac: 0.5, label: `${(maxFKn * 0.5).toFixed(0)}` }, { frac: 1, label: `${maxFKn.toFixed(0)}` }]
  );

  const drawCurve = (curve, color, dash = []) => {
    ctx.save();
    ctx.strokeStyle = color;
    ctx.lineWidth = 2.2;
    ctx.setLineDash(dash);
    ctx.beginPath();
    curve.points.forEach((pt, i) => {
      const x = pad.l + (pt.t / maxT) * pw;
      const y = h - pad.b - (pt.forceMag / maxF) * ph;
      if (i === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
    });
    ctx.stroke();
    ctx.restore();
  };

  drawCurve(cAlt, isDark ? '#34d399' : '#047857', [5, 3]);
  drawCurve(cActive, isDark ? '#fb923c' : '#c2410c', []);

  // Live dot synced to timeline progress
  const sim = evaluateImpulseTimeline(state.impulseProgress ?? 0, { ...base, wallType: presetKey, deltaTSec: activeDt });
  ctx.fillStyle = isDark ? '#38bdf8' : '#0369a1';
  ctx.beginPath();
  ctx.arc(pad.l + (Math.min(maxT, sim.tauSec) / maxT) * pw, h - pad.b - (sim.forceMag / maxF) * ph, 4.5, 0, Math.PI * 2);
  ctx.fill();

  const dy = h - pad.b - (200000 / maxF) * ph;
  ctx.strokeStyle = isDark ? 'rgba(251, 113, 133, 0.85)' : 'rgba(190, 18, 60, 0.78)';
  ctx.setLineDash([4, 4]);
  ctx.beginPath(); ctx.moveTo(pad.l, dy); ctx.lineTo(w - pad.r, dy); ctx.stroke();
  ctx.setLineDash([]);
}

function renderRestitutionChart(state, isDark) {
  const prep = prepCanvas(document.getElementById('mcChartRestitution'));
  if (!prep) return;
  const { ctx, w, h } = prep;
  const curE = state.restitution1d ?? 1.0;

  const pts = [];
  let maxLoss = 0;
  for (let i = 0; i <= 50; i += 1) {
    const e = i / 50;
    const sol = solveCollision1D({ m1: state.m1 ?? 2, m2: state.m2 ?? 2, u1: state.u1 ?? 4, u2: state.u2 ?? 0, e });
    const lossPct = sol.ekBefore > 1e-6 ? (sol.ekLoss / sol.ekBefore) * 100 : 0;
    if (lossPct > maxLoss) maxLoss = lossPct;
    pts.push({ e, lossPct });
  }
  const yMax = Math.max(12, Math.ceil((maxLoss * 1.18) / 5) * 5);

  const { pad, pw, ph } = drawFrame(
    ctx, w, h, isDark,
    'สัมประสิทธิ์การคืนตัว e', '',
    [{ frac: 0, label: '0.0' }, { frac: 0.5, label: '0.5' }, { frac: 1, label: '1.0' }],
    [{ frac: 0, label: '0%' }, { frac: 0.5, label: `${(yMax * 0.5).toFixed(0)}%` }, { frac: 1, label: `${yMax.toFixed(0)}%` }]
  );
  drawMcMathTokens(ctx, tokenizeCanvasMath('สูญเสีย Ek (%)'), 8, 10, isDark ? '#cbd5e1' : '#334155', 10, '600', 'Sarabun, Kanit, sans-serif', 'left', null);

  ctx.strokeStyle = isDark ? '#fbbf24' : '#b45309';
  ctx.lineWidth = 2.3;
  ctx.beginPath();
  pts.forEach((pt, i) => {
    const x = pad.l + pt.e * pw;
    const y = h - pad.b - (pt.lossPct / yMax) * ph;
    if (i === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
  });
  ctx.stroke();

  const curSol = solveCollision1D({ m1: state.m1 ?? 2, m2: state.m2 ?? 2, u1: state.u1 ?? 4, u2: state.u2 ?? 0, e: curE });
  if (!curSol.willCollide) {
    ctx.fillStyle = isDark ? '#94a3b8' : '#475569';
    ctx.font = '600 11px Sarabun, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('รถไม่ชนกัน (u₁ ≤ u₂)', pad.l + pw * 0.5, pad.t + ph * 0.45);
  }
  const curLoss = curSol.ekBefore > 1e-6 ? (curSol.ekLoss / curSol.ekBefore) * 100 : 0;
  ctx.fillStyle = '#38bdf8';
  ctx.beginPath();
  ctx.arc(pad.l + curE * pw, h - pad.b - (curLoss / yMax) * ph, 5, 0, Math.PI * 2);
  ctx.fill();
}

function renderAngle2DChart(state, isDark) {
  const prep = prepCanvas(document.getElementById('mcChartAngle2D'));
  if (!prep) return;
  const { ctx, w, h } = prep;
  // Full 0°..180° range so m1 < m2 head-on rebounds are never clipped at 140°!
  const maxAng = 180;

  const { pad, pw, ph } = drawFrame(
    ctx, w, h, isDark,
    'ระยะเยื้องศูนย์ |b| / (2R)', 'มุมแยกตัว (°)',
    [{ frac: 0, label: '0.0' }, { frac: 0.5, label: '0.5' }, { frac: 1, label: '0.96' }],
    [{ frac: 0, label: '0°' }, { frac: 0.5, label: '90°' }, { frac: 1, label: '180°' }]
  );

  // Reference 90° line
  const y90 = h - pad.b - (90 / maxAng) * ph;
  ctx.save();
  ctx.strokeStyle = 'rgba(250, 204, 21, 0.65)';
  ctx.setLineDash([5, 4]);
  ctx.beginPath(); ctx.moveTo(pad.l, y90); ctx.lineTo(w - pad.r, y90); ctx.stroke();
  ctx.restore();

  ctx.strokeStyle = isDark ? '#38bdf8' : '#0369a1';
  ctx.lineWidth = 2.3;
  ctx.beginPath();
  for (let i = 0; i <= 50; i += 1) {
    const br = 0.06 + (i / 50) * 0.86;
    const sol = solveCollision2D({ m1: state.m1_2d ?? 1, m2: state.m2_2d ?? 1, u1: state.u1_2d ?? 4.5, bRatio: br, e: state.restitution2d ?? 1 });
    const x = pad.l + (br / 0.96) * pw;
    const y = h - pad.b - (Math.min(maxAng, sol.sepAngleDeg) / maxAng) * ph;
    if (i === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
  }
  ctx.stroke();

  // Live current-state marker dot (special hollow dot at b=0 when v₁=0)
  const curBR = Math.abs(state.bRatio ?? 0.55);
  const curSol = solveCollision2D({ m1: state.m1_2d ?? 1, m2: state.m2_2d ?? 1, u1: state.u1_2d ?? 4.5, bRatio: curBR, e: state.restitution2d ?? 1 });
  const isHeadOnStop = curBR <= 0.03 && curSol.speed1 <= 1e-4;
  if (isHeadOnStop) {
    ctx.save();
    ctx.strokeStyle = '#f97316';
    ctx.lineWidth = 2;
    ctx.fillStyle = isDark ? '#0f172a' : '#ffffff';
    ctx.beginPath();
    ctx.arc(pad.l, h - pad.b, 5, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = isDark ? '#fbbf24' : '#b45309';
    ctx.font = '600 9.5px Sarabun, sans-serif';
    ctx.textAlign = 'left';
    ctx.textBaseline = 'bottom';
    ctx.fillText('b = 0: v₁ = 0 (ไม่นิยามมุม)', pad.l + 8, h - pad.b - 6);
    ctx.restore();
  } else {
    ctx.fillStyle = '#f97316';
    ctx.beginPath();
    ctx.arc(pad.l + Math.min(1, curBR / 0.96) * pw, h - pad.b - (Math.min(maxAng, curSol.sepAngleDeg) / maxAng) * ph, 5, 0, Math.PI * 2);
    ctx.fill();
  }
}

function renderBallisticChart(state, isDark) {
  const prep = prepCanvas(document.getElementById('mcChartBallistic'));
  if (!prep) return;
  const { ctx, w, h } = prep;
  const curU = state.bulletSpeedMs ?? 300;
  const ropeL = state.pendulumLenM ?? 1.5;
  const maxSol = solveBallisticPendulum({
    bulletMassKg: (state.bulletMassG ?? 20) / 1000,
    blockMassKg: state.blockMassKg ?? 1.98,
    bulletSpeedMs: 600,
    ropeLengthM: ropeL,
    g: state.g
  });
  const maxHCm = Math.max(20, maxSol.maxHeightM * 100 * 1.15);

  const { pad, pw, ph } = drawFrame(
    ctx, w, h, isDark,
    'ความเร็วกระสุน u (m/s)', 'ความสูง h (cm)',
    [{ frac: 0, label: '0' }, { frac: 0.5, label: '300' }, { frac: 1, label: '600' }],
    [{ frac: 0, label: '0' }, { frac: 0.5, label: `${(maxHCm * 0.5).toFixed(0)}` }, { frac: 1, label: `${maxHCm.toFixed(0)}` }]
  );

  // Horizontal dashed h = L reference line (90° slack limit)
  if (ropeL * 100 < maxHCm) {
    const yL = h - pad.b - ((ropeL * 100) / maxHCm) * ph;
    ctx.save();
    ctx.strokeStyle = 'rgba(245, 158, 11, 0.72)';
    ctx.setLineDash([4, 4]);
    ctx.beginPath(); ctx.moveTo(pad.l, yL); ctx.lineTo(w - pad.r, yL); ctx.stroke();
    ctx.restore();
    ctx.fillStyle = isDark ? '#fbbf24' : '#b45309';
    ctx.font = '600 9.5px Sarabun, sans-serif';
    ctx.textAlign = 'right';
    ctx.textBaseline = 'bottom';
    ctx.fillText(w < 320 ? 'h = L (เชือกเริ่มหย่อน)' : `h = L (${(ropeL * 100).toFixed(0)} cm • เชือกเริ่มหย่อน)`, w - pad.r - 4, yL - 2);
  }

  ctx.strokeStyle = isDark ? '#34d399' : '#047857';
  ctx.lineWidth = 2.3;
  ctx.beginPath();
  for (let i = 0; i <= 40; i += 1) {
    const u = (i / 40) * 600;
    const sol = solveBallisticPendulum({
      bulletMassKg: (state.bulletMassG ?? 20) / 1000,
      blockMassKg: state.blockMassKg ?? 1.98,
      bulletSpeedMs: Math.max(50, u),
      ropeLengthM: ropeL,
      g: state.g
    });
    const hh = u < 1 ? 0 : sol.maxHeightM * 100;
    const x = pad.l + (u / 600) * pw;
    const y = h - pad.b - (hh / maxHCm) * ph;
    if (i === 0) ctx.moveTo(x, pyOr(y, h - pad.b)); else ctx.lineTo(x, y);
  }
  ctx.stroke();

  const curSol = solveBallisticPendulum({
    bulletMassKg: (state.bulletMassG ?? 20) / 1000,
    blockMassKg: state.blockMassKg ?? 1.98,
    bulletSpeedMs: curU,
    ropeLengthM: ropeL,
    g: state.g
  });
  const dotX = Math.max(pad.l, Math.min(pad.l + pw, pad.l + (curU / 600) * pw));
  const dotY = Math.max(pad.t, Math.min(h - pad.b, h - pad.b - ((curSol.maxHeightM * 100) / maxHCm) * ph));
  ctx.fillStyle = '#f97316';
  ctx.beginPath();
  ctx.arc(dotX, dotY, 5, 0, Math.PI * 2);
  ctx.fill();
}

function pyOr(v, fallback) {
  return Number.isFinite(v) ? v : fallback;
}

function renderConservationChart(state, isDark) {
  const prep = prepCanvas(document.getElementById('mcChartConservation'));
  if (!prep) return;
  renderConservationBarsOnCanvas(prep.ctx, prep.w, prep.h, state, isDark);
}

export function renderLiveCharts(state, isDark = true) {
  const grp = state.chartsParamGroup || '1';
  const effMode = state.activeMode === 'charts'
    ? ((grp === '2A' || grp === '2B' || grp === '2') ? 'mode2' : (grp === '3A' || grp === '3B') ? 'mode3' : grp === '4' ? 'mode4' : 'mode1')
    : state.activeMode;
  const effSub2 = grp === '2B' ? '2B' : (grp === '2A' ? '2A' : state.mode2SubView);
  const effSub3 = grp === '3B' ? '3B' : state.mode3SubView;
  const effState = { ...state, activeMode: effMode, mode2SubView: effSub2, mode3SubView: effSub3 };

  if (typeof document !== 'undefined') {
    const titleEl = document.getElementById('mcChartConservationTitle');
    const formEl = document.getElementById('mcChartConservationFormula');
    const subEl = document.getElementById('mcChartConservationSub');
    if (effMode === 'mode1') {
      if (titleEl) titleEl.innerHTML = 'ระบบเปิด: แรงดลกำแพงเปลี่ยนโมเมนตัม (Σp • ΣE<sub>k</sub> • ΔE<sub>loss</sub>)';
      if (formEl) formEl.innerHTML = 'J = ∫F(t) dt = Δp = m(v − u) • ระบบเปิด กำแพงออกแรงดลเปลี่ยนโมเมนตัม';
      if (subEl) subEl.textContent = 'เส้นประ 100% แทนค่าก่อนชน กำแพงออกแรงภายนอกทำให้โมเมนตัมรวมเปลี่ยนทิศ';
    } else if (effMode === 'mode2' && effSub2 === '2B') {
      if (titleEl) titleEl.innerHTML = 'แยกส่วน 1D: Σp = 0 คงตัว • พลังงานสปริง → ΣE<sub>k</sub>';
      if (formEl) formEl.innerHTML = 'Σp = m<sub>1</sub>v<sub>1</sub> + m<sub>2</sub>v<sub>2</sub> = 0 • E<sub>sp</sub> → ΣE<sub>k</sub> เพิ่มขึ้น';
      if (subEl) subEl.textContent = 'พลังงานศักย์สปริงเปลี่ยนเป็นพลังงานจลน์รวม (ไม่ใช่การชนสูญเสียพลังงาน)';
    } else if (effMode === 'mode4') {
      if (titleEl) titleEl.innerHTML = 'ลูกตุ้มขีปนศาสตร์: แยก 2 ช่วง (Σp • E<sub>k</sub> • E<sub>p</sub> • Q)';
      if (formEl) formEl.innerHTML = 'ช่วง 1 ฝังตัว: อนุรักษ์ Σp เหลือ E<sub>k,หลังชน</sub> = [m/(m+M)]E<sub>k0</sub> • ช่วง 2 แกว่งขึ้น: E<sub>k</sub> → E<sub>p</sub>';
      if (subEl) subEl.textContent = 'ช่วงฝังตัวเสียพลังงานจลน์เป็นความร้อน Q สูงมาก • ช่วงแกว่งขึ้นจึงอนุรักษ์พลังงานกล';
    } else {
      if (titleEl) titleEl.innerHTML = 'ระบบปิด: เปรียบเทียบโมเมนตัมและพลังงานจลน์ (Σp • ΣE<sub>k</sub> • ΔE<sub>loss</sub>)';
      if (formEl) formEl.innerHTML = 'Σp<sub>i</sub> = Σp<sub>f</sub> คงตัว • ΣE<sub>k,ก่อนชน</sub> = ΣE<sub>k</sub> + ΔE<sub>loss</sub>';
      if (subEl) subEl.textContent = 'เส้นประ 100% แทนค่าก่อนชน ชนยืดหยุ่น (e = 1) เสียพลังงาน 0%';
    }
  }

  renderConservationChart(effState, isDark);
  renderImpulseChart(state, isDark);
  renderRestitutionChart(state, isDark);
  renderAngle2DChart(state, isDark);
  renderBallisticChart(state, isDark);
}
