/**
 * Mode 2 Renderer v2: 1D Air Track Collisions (2A) & Spring Explosion Recoil (2B)
 * Frameless drawCleanLabel + flushCleanLabels + textbook italic math typography.
 */

import { drawCleanLabel, flushCleanLabels, getCleanLabelColors } from '../../share/canvas-labels.js?v=10';
import { getTikzPalette, drawProjectedVectorSet } from '../../share/realworld/tikz-diagram-core.js?v=10';
import { makeCanvasMathOpts } from '../core/math-render.js?v=24';
import { evaluateAirTrackAt, evaluateExplosionAt } from '../core/physics-collision1d.js?v=24';
import { renderAirTrack3D } from './pbr-lab-engine.js?v=24';

function drawDualConservationBars(ctx, rect, { pRatio, ekRatio, pLabel, ekLabel, isDark, pal, shiftRight = false, bipolarZero = false, pColor = '#38bdf8', ekColor = '#f59e0b' }) {
  const barW = Math.min(240, rect.w * 0.36);
  const cx = shiftRight ? rect.x + rect.w * 0.69 : rect.x + rect.w * 0.52;
  const bx = cx - barW * 0.5;
  const by = rect.y + rect.h - 48;
  const bh = 8;

  ctx.save();
  ctx.fillStyle = isDark ? 'rgba(30, 41, 59, 0.72)' : 'rgba(148, 163, 184, 0.35)';
  ctx.fillRect(bx, by, barW, bh);
  if (bipolarZero) {
    // Center 0 tick for net-zero explosion momentum
    const midX = bx + barW * 0.5;
    ctx.fillStyle = pColor;
    ctx.fillRect(midX - 2, by - 3, 4, bh + 6);
    drawCleanLabel(ctx, '0', midX, by - 9, rect, { isDark, align: 'center', tier: 'secondary', fontSize: 9, palette: pal });
  } else {
    ctx.fillStyle = pColor;
    ctx.fillRect(bx, by, barW * Math.max(0, Math.min(1, pRatio)), bh);
  }
  drawCleanLabel(ctx, pLabel, bx - 8, by + 4, rect, makeCanvasMathOpts({ isDark, align: 'right', color: pColor, haloWidth: 3.6, fontSize: 11, weight: '600', palette: pal }));

  ctx.fillStyle = isDark ? 'rgba(30, 41, 59, 0.72)' : 'rgba(148, 163, 184, 0.35)';
  ctx.fillRect(bx, by + 18, barW, bh);
  ctx.fillStyle = ekColor;
  ctx.fillRect(bx, by + 18, barW * Math.max(0, Math.min(1, ekRatio)), bh);
  drawCleanLabel(ctx, ekLabel, bx - 8, by + 22, rect, makeCanvasMathOpts({ isDark, align: 'right', color: ekColor, haloWidth: 3.6, fontSize: 11, weight: '600', palette: pal }));
  ctx.restore();
}

export function renderMode2Collision1D(ctx, rect, state, cam, { isDark = true } = {}) {
  const pal = getCleanLabelColors(isDark);
  const vc = isDark
    ? { v: '#34d399', p: '#38bdf8', ek: '#fbbf24' }
    : { v: '#047857', p: '#0369a1', ek: '#b45309' };
  const isExplosion = state.mode2SubView === '2B';
  const tSec = state.simTime2 ?? 0;
  const labelBounds = { minX: rect.x + 12, maxX: rect.x + rect.w - 12, minY: rect.y + 34, maxY: rect.y + rect.h - 68 };
  const shiftRight = Boolean(state.layers?.showMechBar && !state.splitActive && rect.w >= 680);

  if (isExplosion) {
    const sim = evaluateExplosionAt(tSec, {
      m1: state.expM1 ?? 2,
      m2: state.expM2 ?? 6,
      springEnergyJ: state.springEnergyJ ?? 24
    });
    const res = renderAirTrack3D(ctx, rect, sim, state, cam, isDark, true);
    if (!res.rendered) return { fellBack: true };
    if (res.rendered) {
      const tPal = getTikzPalette(isDark);
      drawProjectedVectorSet(ctx, res.vectors, tPal, { useHalo: true });
      const q = [];
      for (const fl of (res.fbdLabels || [])) {
        q.push({ text: fl.text, sx: fl.sx, sy: fl.sy, priority: 1, opts: makeCanvasMathOpts({ isDark, color: tPal[fl.kind] || tPal.ink, haloWidth: 3.4, fontSize: 11, weight: '700', palette: pal }) });
      }
      if (res.anchors.g1) q.push({ text: `m1 = ${sim.solution.m1.toFixed(1)} kg`, sx: res.anchors.g1.sx, sy: res.anchors.g1.sy, priority: 1, opts: makeCanvasMathOpts({ isDark, tier: 'primary', haloWidth: 3.6, fontSize: 11, palette: pal }) });
      if (res.anchors.g2) q.push({ text: `m2 = ${sim.solution.m2.toFixed(1)} kg`, sx: res.anchors.g2.sx, sy: res.anchors.g2.sy, priority: 1, opts: makeCanvasMathOpts({ isDark, tier: 'primary', haloWidth: 3.6, fontSize: 11, palette: pal }) });
      if (res.anchors.v1) q.push({ text: `v1 = ${sim.v1.toFixed(2)} m/s`, sx: res.anchors.v1.sx, sy: res.anchors.v1.sy + 14, priority: 2, opts: makeCanvasMathOpts({ isDark, color: vc.v, haloWidth: 3.6, fontSize: 11, weight: '600', palette: pal }) });
      if (res.anchors.v2) q.push({ text: `v2 = +${sim.v2.toFixed(2)} m/s`, sx: res.anchors.v2.sx, sy: res.anchors.v2.sy + 14, priority: 2, opts: makeCanvasMathOpts({ isDark, color: vc.v, haloWidth: 3.6, fontSize: 11, weight: '600', palette: pal }) });
      if (res.anchors.p1) q.push({ text: `p1 = ${sim.p1.toFixed(2)}`, sx: res.anchors.p1.sx, sy: res.anchors.p1.sy - 14, priority: 1, opts: makeCanvasMathOpts({ isDark, color: vc.p, haloWidth: 3.6, fontSize: 11, weight: '600', palette: pal }) });
      if (res.anchors.p2) q.push({ text: `p2 = +${sim.p2.toFixed(2)}`, sx: res.anchors.p2.sx, sy: res.anchors.p2.sy - 14, priority: 1, opts: makeCanvasMathOpts({ isDark, color: vc.p, haloWidth: 3.6, fontSize: 11, weight: '600', palette: pal }) });
      flushCleanLabels(ctx, q, labelBounds, { isDark, minGap: 6, dropSecondary: rect.w < 520, palette: pal });
    }
    const isNarrow = rect.w < 430;
    drawCleanLabel(
      ctx,
      isNarrow
        ? `Σp = ${sim.pTotal.toFixed(2)} • |v1/v2| = ${sim.solution.speedRatio.toFixed(2)}×`
        : `p1 + p2 = ${sim.pTotal.toFixed(2)} kg·m/s (สมดุลเป็นศูนย์เสมอ)   •   |v1 / v2| = ${sim.solution.speedRatio.toFixed(2)}×`,
      rect.x + 14,
      rect.y + 18,
      rect,
      makeCanvasMathOpts({ isDark, align: 'left', color: vc.p, haloWidth: 3.6, fontSize: isNarrow ? 10.5 : 12, weight: '600', palette: pal })
    );
    drawDualConservationBars(ctx, rect, {
      pRatio: 0,
      ekRatio: sim.ekTotal / Math.max(1e-6, sim.solution.springEnergyJ),
      pLabel: `Σp = ${sim.pTotal.toFixed(2)}`,
      ekLabel: `ΣEk = ${sim.ekTotal.toFixed(1)} J`,
      isDark,
      pal,
      shiftRight,
      bipolarZero: true,
      pColor: vc.p,
      ekColor: vc.ek
    });
    return;
  }

  const sim = evaluateAirTrackAt(tSec, {
    m1: state.m1 ?? 2,
    m2: state.m2 ?? 2,
    u1: state.u1 ?? 4,
    u2: state.u2 ?? 0,
    e: state.restitution1d ?? 1
  });
  const res = renderAirTrack3D(ctx, rect, sim, state, cam, isDark, false);
  if (!res.rendered) return { fellBack: true };
  const sol = sim.solution;

  if (res.rendered) {
    const tPal = getTikzPalette(isDark);
    drawProjectedVectorSet(ctx, res.vectors, tPal, { useHalo: true });
    const q = [];
    for (const fl of (res.fbdLabels || [])) {
      q.push({ text: fl.text, sx: fl.sx, sy: fl.sy, priority: 1, opts: makeCanvasMathOpts({ isDark, color: tPal[fl.kind] || tPal.ink, haloWidth: 3.4, fontSize: 11, weight: '700', palette: pal }) });
    }
    if (res.anchors.g1) q.push({ text: `m1 = ${sol.m1.toFixed(1)} kg`, sx: res.anchors.g1.sx, sy: res.anchors.g1.sy, priority: 1, opts: makeCanvasMathOpts({ isDark, tier: 'primary', haloWidth: 3.6, fontSize: 11, palette: pal }) });
    if (res.anchors.g2) q.push({ text: `m2 = ${sol.m2.toFixed(1)} kg`, sx: res.anchors.g2.sx, sy: res.anchors.g2.sy, priority: 1, opts: makeCanvasMathOpts({ isDark, tier: 'primary', haloWidth: 3.6, fontSize: 11, palette: pal }) });
    if (res.anchors.v1) q.push({ text: `v1 = ${sim.v1.toFixed(2)} m/s`, sx: res.anchors.v1.sx, sy: res.anchors.v1.sy + 14, priority: 1, opts: makeCanvasMathOpts({ isDark, color: vc.v, haloWidth: 3.6, fontSize: 11, weight: '600', palette: pal }) });
    if (res.anchors.v2) q.push({ text: `v2 = ${sim.v2.toFixed(2)} m/s`, sx: res.anchors.v2.sx, sy: res.anchors.v2.sy + 14, priority: 1, opts: makeCanvasMathOpts({ isDark, color: vc.v, haloWidth: 3.6, fontSize: 11, weight: '600', palette: pal }) });
    if (res.anchors.p1) q.push({ text: `p1 = ${sim.p1.toFixed(1)}`, sx: res.anchors.p1.sx, sy: res.anchors.p1.sy - 14, priority: 2, opts: makeCanvasMathOpts({ isDark, color: vc.p, haloWidth: 3.6, fontSize: 11, weight: '600', palette: pal }) });
    if (res.anchors.p2) q.push({ text: `p2 = ${sim.p2.toFixed(1)}`, sx: res.anchors.p2.sx, sy: res.anchors.p2.sy - 14, priority: 2, opts: makeCanvasMathOpts({ isDark, color: vc.p, haloWidth: 3.6, fontSize: 11, weight: '600', palette: pal }) });
    flushCleanLabels(ctx, q, labelBounds, { isDark, minGap: 6, dropSecondary: rect.w < 520, palette: pal });
  }

  const endNote = sim.hitEndStop ? '   •   ชนปลายราง (แรงภายนอก)' : '';
  const isNarrow = rect.w < 430;
  const ekPct = sol.ekBefore > 1e-6 ? ((sim.ekTotal / sol.ekBefore) * 100).toFixed(0) : '100';
  drawCleanLabel(
    ctx,
    isNarrow
      ? `e = ${sol.e.toFixed(2)} • Σp = ${sim.pTotal.toFixed(1)} • Ek ${ekPct}%`
      : `e = ${sol.e.toFixed(2)}   •   Σp = ${sim.pTotal.toFixed(2)} kg·m/s   •   ΣEk = ${sim.ekTotal.toFixed(2)} J (คงเหลือ ${ekPct}%)${endNote}`,
    rect.x + 14,
    rect.y + 18,
    rect,
    makeCanvasMathOpts({ isDark, align: 'left', tier: 'primary', fontSize: isNarrow ? 10.5 : 12, palette: pal })
  );

  drawDualConservationBars(ctx, rect, {
    pRatio: sol.pBefore !== 0 ? Math.min(1, Math.abs(sim.pTotal / sol.pBefore)) : 1,
    ekRatio: sol.ekBefore > 1e-6 ? sim.ekTotal / sol.ekBefore : 1,
    pLabel: `Σp ${sim.pTotal.toFixed(1)}`,
    ekLabel: `ΣEk ${sol.ekBefore > 1e-6 ? ((sim.ekTotal / sol.ekBefore) * 100).toFixed(0) : 100}%`,
    isDark,
    pal,
    shiftRight,
    pColor: vc.p,
    ekColor: vc.ek
  });
}
