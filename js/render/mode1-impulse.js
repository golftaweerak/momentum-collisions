/**
 * Mode 1 Renderer v2: Impulse Force & Crumple Zone (1A: 3D Crash, 1B: Synced F-t Graph)
 * Zero roundRect pill boxes on Canvas — frameless drawCleanLabel + flushCleanLabels
 * + textbook italic serif math typography (zero raw underscores!).
 */

import { drawCleanLabel, flushCleanLabels, getCleanLabelColors } from '../../share/canvas-labels.js?v=10';
import { getTikzPalette, drawProjectedVectorSet } from '../../share/realworld/tikz-diagram-core.js?v=10';
import { makeCanvasMathOpts } from '../core/math-render.js?v=26';
import {
  WALL_PRESETS,
  evaluateImpulseTimeline,
  sampleForceCurve
} from '../core/physics-impulse.js?v=26';
import { renderImpulseLab3D } from './pbr-lab-engine.js?v=26';

let lastScrubberRect = null;
export function getLastImpulseScrubberRect() {
  return lastScrubberRect;
}

export function drawImpulseForceGraph(ctx, graphRect, params, simData, { isDark = true, pal = getCleanLabelColors(isDark), compact = false } = {}) {
  const gx = graphRect.x;
  const gy = graphRect.y;
  const gw = Math.max(120, graphRect.w);
  const gh = Math.max(60, graphRect.h);
  const tAxisMax = Math.max(0.46, Math.ceil((params.deltaTSec ?? 0.04) * 1.12 * 20) / 20);
  const presetId = params.wallType === 'crumple' ? 'crumple' : 'concrete';
  const sum = simData.summary;

  ctx.save();
  ctx.fillStyle = isDark ? 'rgba(6, 12, 28, 0.72)' : 'rgba(255, 255, 255, 0.78)';
  ctx.fillRect(gx, gy, gw, gh);

  const curveActive = sampleForceCurve(params, 100);
  const curveAlt = sampleForceCurve({
    ...params,
    wallType: presetId === 'concrete' ? 'crumple' : 'concrete',
    deltaTSec: WALL_PRESETS[presetId === 'concrete' ? 'crumple' : 'concrete'].deltaTSec
  }, 100);

  const fAxisMax = Math.max(curveActive.fMaxMag, curveAlt.fMaxMag, params.dangerThresholdN) * 1.16;

  const toX = (t) => gx + (t / tAxisMax) * gw;
  const toY = (f) => gy + gh - (f / fAxisMax) * gh;

  ctx.strokeStyle = isDark ? 'rgba(148, 163, 184, 0.18)' : 'rgba(51, 65, 85, 0.22)';
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(gx, gy);
  ctx.lineTo(gx, gy + gh);
  ctx.lineTo(gx + gw, gy + gh);
  ctx.stroke();

  const dangerY = toY(params.dangerThresholdN);
  if (dangerY > gy && dangerY < gy + gh) {
    ctx.save();
    ctx.strokeStyle = 'rgba(239, 68, 68, 0.78)';
    ctx.setLineDash([6, 5]);
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.moveTo(gx, dangerY);
    ctx.lineTo(gx + gw, dangerY);
    ctx.stroke();
    ctx.restore();
    drawCleanLabel(ctx, compact ? '200 kN' : 'ขีดอันตราย 200 kN', gx + gw - 6, dangerY - 10, { x: gx - 48, y: gy - 12, w: gw + 64, h: gh + 44 }, {
      isDark, align: 'right', color: '#f87171', fontSize: compact ? 9.5 : 10, palette: pal
    });
  }

  ctx.save();
  ctx.strokeStyle = isDark ? 'rgba(148, 163, 184, 0.42)' : 'rgba(71, 85, 105, 0.40)';
  ctx.setLineDash([4, 4]);
  ctx.lineWidth = 1.6;
  ctx.beginPath();
  curveAlt.points.forEach((pt, idx) => {
    const px = toX(pt.t);
    const py = toY(pt.forceMag);
    if (idx === 0) ctx.moveTo(px, py);
    else ctx.lineTo(px, py);
  });
  ctx.stroke();
  ctx.restore();

  const curTau = simData.tauSec;
  if (curTau > 0.0005) {
    ctx.save();
    const grad = ctx.createLinearGradient(0, gy, 0, gy + gh);
    grad.addColorStop(0, 'rgba(249, 115, 22, 0.56)');
    grad.addColorStop(1, 'rgba(249, 115, 22, 0.08)');
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.moveTo(toX(0), gy + gh);
    for (const pt of curveActive.points) {
      if (pt.t > curTau) break;
      ctx.lineTo(toX(pt.t), toY(pt.forceMag));
    }
    ctx.lineTo(toX(curTau), toY(simData.forceMag));
    ctx.lineTo(toX(curTau), gy + gh);
    ctx.closePath();
    ctx.fill();
    ctx.restore();
  }

  ctx.strokeStyle = '#f97316';
  ctx.lineWidth = 2.4;
  ctx.beginPath();
  curveActive.points.forEach((pt, idx) => {
    const px = toX(pt.t);
    const py = toY(pt.forceMag);
    if (idx === 0) ctx.moveTo(px, py);
    else ctx.lineTo(px, py);
  });
  ctx.stroke();

  const curX = toX(Math.min(tAxisMax, curTau));
  const curY = toY(simData.forceMag);
  ctx.strokeStyle = '#38bdf8';
  ctx.lineWidth = 1.6;
  ctx.beginPath();
  ctx.moveTo(curX, gy);
  ctx.lineTo(curX, gy + gh);
  ctx.stroke();

  ctx.fillStyle = '#f97316';
  ctx.beginPath();
  ctx.arc(curX, curY, 4.5, 0, Math.PI * 2);
  ctx.fill();

  const labelBox = { x: gx - 54, y: gy - 12, w: gw + 74, h: gh + 44 };
  drawCleanLabel(ctx, 'F (kN)', gx - 8, gy + 8, labelBox, makeCanvasMathOpts({ isDark, align: 'right', fontSize: 10, palette: pal }));
  drawCleanLabel(ctx, '0', gx - 6, gy + gh, labelBox, { isDark, align: 'right', tier: 'secondary', fontSize: 9, palette: pal });
  drawCleanLabel(ctx, `${(fAxisMax / 2000).toFixed(0)}`, gx - 6, gy + gh * 0.5, labelBox, { isDark, align: 'right', tier: 'secondary', fontSize: 9, palette: pal });
  drawCleanLabel(ctx, `${(fAxisMax / 1000).toFixed(0)}`, gx - 6, gy + 20, labelBox, { isDark, align: 'right', tier: 'secondary', fontSize: 9, palette: pal });
  drawCleanLabel(ctx, '0', gx, gy + gh + 10, labelBox, { isDark, align: 'center', tier: 'secondary', fontSize: 9, palette: pal });
  drawCleanLabel(ctx, `${(tAxisMax * 0.5).toFixed(2)} s`, gx + gw * 0.5, gy + gh + 10, labelBox, { isDark, align: 'center', tier: 'secondary', fontSize: 9, palette: pal });
  drawCleanLabel(ctx, `${tAxisMax.toFixed(2)} s`, gx + gw, gy + gh + 10, labelBox, { isDark, align: 'right', tier: 'secondary', fontSize: 9, palette: pal });
  if (!compact) {
    drawCleanLabel(ctx, 'เวลา t (s) — ลากบนกราฟเพื่อย้อนดูการยุบตัว', gx + gw * 0.5, gy + gh + 24, labelBox, makeCanvasMathOpts({
      isDark, tier: 'secondary', fontSize: 10, palette: pal
    }));
  }
  drawCleanLabel(
    ctx,
    `∫F dt = ${(simData.integralJ / 1000).toFixed(2)} / ${(sum.impulseMag / 1000).toFixed(2)} kN·s`,
    gx + gw - 8,
    gy + 14,
    labelBox,
    makeCanvasMathOpts({ isDark, align: 'right', color: '#38bdf8', fontSize: compact ? 10 : 11, weight: '600', palette: pal })
  );
  ctx.restore();

  return { x: gx, y: gy, w: gw, h: gh, tAxisMax };
}

export function renderMode1Impulse(ctx, rect, state, cam, { isDark = true, hideBottomPanel = false, compact = false } = {}) {
  const pal = getCleanLabelColors(isDark);
  const sub = state.mode1SubView || '1A';
  const preset = WALL_PRESETS[state.wallType === 'crumple' ? 'crumple' : 'concrete'];
  const params = {
    wallType: preset.id,
    massKg: state.massKg ?? 1000,
    uMs: state.uMs ?? 15,
    restitution: state.restitution ?? preset.restitution,
    deltaTSec: state.deltaTSec ?? preset.deltaTSec,
    maxDeformM: preset.maxDeformM,
    dangerThresholdN: preset.dangerThresholdN,
    g: state.g
  };

  const progress = state.impulseProgress ?? 0;
  const simData = evaluateImpulseTimeline(progress, params);
  const isSplit1B = sub === '1B' && !hideBottomPanel;
  const mechSafe = isSplit1B && state.layers?.showMechBar && rect.w >= 680 ? 122 : 0;
  const availH = Math.max(120, Math.min(rect.h, rect.h - mechSafe));
  const stageH = isSplit1B ? Math.max(110, availH * 0.48) : rect.h;
  const stageRect = { x: rect.x, y: rect.y, w: rect.w, h: stageH };

  const res3d = renderImpulseLab3D(ctx, stageRect, simData, state, cam, isDark);
  if (!res3d.rendered) return { fellBack: true };

  const vc = isDark
    ? { v: '#34d399', p: '#38bdf8', f: '#fb923c', danger: '#f87171', ok: '#34d399' }
    : { v: '#047857', p: '#0369a1', f: '#c2410c', danger: '#b91c1c', ok: '#047857' };

  const sum = simData.summary;
  const fKn = (simData.forceMag / 1000).toFixed(0);
  const pKnS = (simData.momentum / 1000).toFixed(1);
  const showSec = state.layers?.showSecondaryLabels !== false;

  // Draw projected TikZ Stealth vector overlay + collision-guarded labels
  if (res3d.rendered) {
    const tPal = getTikzPalette(isDark);
    drawProjectedVectorSet(ctx, res3d.vectors, tPal, { useHalo: true });
    const queue = [];
    for (const fl of (res3d.fbdLabels || [])) {
      queue.push({ text: fl.text, sx: fl.sx, sy: fl.sy, priority: 1, opts: makeCanvasMathOpts({ isDark, color: tPal[fl.kind] || tPal.ink, haloWidth: 3.4, fontSize: 11, weight: '700', palette: pal }) });
    }
    if (res3d.anchors.cart) {
      queue.push({
        text: `m = ${sum.massKg.toFixed(0)} kg`,
        sx: res3d.anchors.cart.sx,
        sy: res3d.anchors.cart.sy - 12,
        priority: 1,
        opts: makeCanvasMathOpts({ isDark, tier: 'primary', fontSize: 12, palette: pal })
      });
    }
    if (res3d.anchors.wall && showSec) {
      queue.push({
        text: preset.labelTh,
        sx: res3d.anchors.wall.sx,
        sy: res3d.anchors.wall.sy - 14,
        priority: 2,
        opts: { isDark, tier: 'secondary', fontSize: 11, palette: pal }
      });
    }
    if (res3d.anchors.forceTip && simData.forceMag > Math.max(100, sum.fMaxMag * 0.02) && state.layers?.showForceVec !== false) {
      queue.push({
        text: `F(t) = ${fKn} kN`,
        sx: res3d.anchors.forceTip.sx - 10,
        sy: res3d.anchors.forceTip.sy - 8,
        priority: 1,
        opts: makeCanvasMathOpts({ isDark, color: vc.f, haloWidth: 3.6, fontSize: 12, weight: '700', palette: pal })
      });
    }
    if (res3d.anchors.velTip && state.layers?.showVelocityVec !== false) {
      queue.push({
        text: `v = ${simData.vMs.toFixed(1)} m/s`,
        sx: res3d.anchors.velTip.sx,
        sy: res3d.anchors.velTip.sy + 14,
        priority: 1,
        opts: makeCanvasMathOpts({ isDark, color: vc.v, haloWidth: 3.6, fontSize: 11, weight: '600', palette: pal })
      });
    }
    if (res3d.anchors.momTip && showSec && state.layers?.showMomentumVec !== false) {
      queue.push({
        text: `p = ${pKnS} kN·s`,
        sx: res3d.anchors.momTip.sx,
        sy: res3d.anchors.momTip.sy - 14,
        priority: 2,
        opts: makeCanvasMathOpts({ isDark, color: vc.p, haloWidth: 3.6, fontSize: 11, weight: '600', palette: pal })
      });
    }
    const labelBounds = { minX: stageRect.x + 12, maxX: stageRect.x + stageRect.w - 12, minY: stageRect.y + 34, maxY: stageRect.y + stageRect.h - 10 };
    flushCleanLabels(ctx, queue, labelBounds, { isDark, minGap: 6, dropSecondary: rect.w < 520, palette: pal });
  }

  // Top-left live telemetry (compact on narrow panes)
  const safetyColor = sum.isDangerous ? vc.danger : vc.ok;
  const safetyText = sum.isDangerous ? 'อันตราย (> 200 kN)' : 'ปลอดภัย (< 200 kN)';
  const isNarrow = compact || rect.w < 430;
  const teleText = isNarrow
    ? `Δt = ${sum.deltaTSec.toFixed(2)} s • Fmax = ${(sum.fMaxMag / 1000).toFixed(0)} kN`
    : `Δp = ${(sum.impulseMag / 1000).toFixed(2)} kN·s   •   Δt = ${sum.deltaTSec.toFixed(2)} s   •   Fmax = ${(sum.fMaxMag / 1000).toFixed(1)} kN (${safetyText})`;
  drawCleanLabel(
    ctx,
    teleText,
    rect.x + 14,
    rect.y + 18,
    rect,
    makeCanvasMathOpts({ isDark, align: 'left', color: safetyColor, fontSize: isNarrow ? 10.5 : 12, weight: '600', palette: pal })
  );

  // 1B: Synchronized Real-Time F(t) Graph
  if (isSplit1B) {
    lastScrubberRect = drawImpulseForceGraph(
      ctx,
      { x: rect.x + 56, y: rect.y + stageH + 22, w: Math.max(140, rect.w - 84), h: Math.max(68, availH - stageH - 52) },
      params,
      simData,
      { isDark, pal, compact: isNarrow }
    );
  } else {
    lastScrubberRect = null;
  }
}
