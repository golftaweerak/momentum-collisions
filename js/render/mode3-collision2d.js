/**
 * Mode 3 Renderer v2: 2D Glancing Collision (3A) & Chrome Newton's Cradle (3B)
 * Frameless drawCleanLabel + flushCleanLabels + textbook italic math typography.
 */

import { drawCleanLabel, flushCleanLabels, getCleanLabelColors } from '../../share/canvas-labels.js?v=10';
import { getTikzPalette, drawProjectedVectorSet, drawTikzPlaneSymbol } from '../../share/realworld/tikz-diagram-core.js?v=10';
import { makeCanvasMathOpts } from '../core/math-render.js?v=36';
import { evaluateCollision2DAt, evaluateNewtonsCradleAt } from '../core/physics-collision2d.js?v=36';
import { renderBilliard2DTable3D, renderNewtonsCradle3D } from './pbr-lab-engine.js?v=36';

let lastAimHandle = null;
export function getLastBilliardAimHandle() {
  return lastAimHandle;
}

export function renderMode3Collision2D(ctx, rect, state, cam, { isDark = true } = {}) {
  const pal = getCleanLabelColors(isDark);
  const vc = isDark
    ? { v: '#34d399', p: '#38bdf8', ek: '#fbbf24', danger: '#f87171', ok: '#34d399', angle: '#fef08a' }
    : { v: '#047857', p: '#0369a1', ek: '#b45309', danger: '#b91c1c', ok: '#047857', angle: '#854d0e' };
  const isCradle = state.mode3SubView === '3B';

  if (isCradle) {
    lastAimHandle = null;
    const tSec = state.simTime3B ?? 0;
    const sim = evaluateNewtonsCradleAt(tSec, {
      totalBalls: 5,
      liftCount: state.cradleLift ?? 2,
      releaseAngleDeg: 32,
      ropeLengthM: 1.0,
      ballMassKg: 0.25,
      mode: state.cradleMode || 'real',
      g: state.g
    });
    const res = renderNewtonsCradle3D(ctx, rect, sim, state, cam, isDark);
    if (!res.rendered) return { fellBack: true };
    const sol = sim.solution;

    const tPal = getTikzPalette(isDark);
    if (res.rendered) {
      drawProjectedVectorSet(ctx, res.vectors, tPal, { useHalo: true });
      const qTop = [];
      for (const fl of (res.fbdLabels || [])) {
        qTop.push({ text: fl.text, sx: fl.sx, sy: fl.sy, priority: 1, opts: makeCanvasMathOpts({ isDark, color: tPal[fl.kind] || tPal.ink, haloWidth: 3.4, fontSize: 11, weight: '700', palette: pal }) });
      }
      if (qTop.length > 0) flushCleanLabels(ctx, qTop, rect, { isDark, minGap: 4, palette: pal });
    }
    if (res.rendered && res.anchors.top) {
      const wrongTitle = sol.ekRatioPct > 100
        ? 'สมมติฐานผิด: โมเมนตัมคงที่ แต่พลังงานจลน์เกิน!'
        : 'สมมติฐานผิด: โมเมนตัมคงที่ แต่พลังงานจลน์หายไป!';
      drawCleanLabel(
        ctx,
        sol.mode === 'real' ? 'ของจริง: กฎอนุรักษ์โมเมนตัมและพลังงานจลน์' : wrongTitle,
        res.anchors.top.sx,
        Math.max(rect.y + 40, res.anchors.top.sy - 8),
        rect,
        { isDark, color: sol.violatesEnergy ? vc.danger : vc.ok, haloWidth: 3.6, fontSize: 12, weight: '700', palette: pal }
      );
    }

    const barW = Math.min(240, rect.w * 0.36);
    const shiftRight = Boolean(state.layers?.showMechBar && !state.splitActive && rect.w >= 680);
    const cx = shiftRight ? rect.x + rect.w * 0.69 : rect.x + rect.w * 0.52;
    const bx = cx - barW * 0.5;
    const by = rect.y + rect.h - 48;
    const barScaleMax = Math.max(200, sol.ekRatioPct);
    const ref100X = bx + (100 / barScaleMax) * barW;
    ctx.save();
    ctx.fillStyle = isDark ? 'rgba(30, 41, 59, 0.72)' : 'rgba(148, 163, 184, 0.35)';
    ctx.fillRect(bx, by, barW, 8);
    ctx.fillStyle = vc.p;
    ctx.fillRect(bx, by, barW * (100 / barScaleMax), 8);
    drawCleanLabel(ctx, `Σp = 100%`, bx - 8, by + 4, rect, makeCanvasMathOpts({ isDark, align: 'right', color: vc.p, haloWidth: 3.6, fontSize: 11, weight: '600', palette: pal }));

    ctx.fillStyle = isDark ? 'rgba(30, 41, 59, 0.72)' : 'rgba(148, 163, 184, 0.35)';
    ctx.fillRect(bx, by + 18, barW, 8);
    ctx.fillStyle = sol.violatesEnergy ? '#ef4444' : vc.ek;
    const ekFrac = Math.min(1, sol.ekRatioPct / barScaleMax);
    ctx.fillRect(bx, by + 18, barW * ekFrac, 8);
    drawCleanLabel(
      ctx,
      `ΣEk = ${sol.ekRatioPct.toFixed(0)}%${sol.violatesEnergy ? '!' : ''}`,
      bx - 8,
      by + 22,
      rect,
      makeCanvasMathOpts({ isDark, align: 'right', color: sol.violatesEnergy ? vc.danger : vc.ek, haloWidth: 3.6, fontSize: 11, weight: '700', palette: pal })
    );

    // 100% reference dashed tick line
    ctx.strokeStyle = isDark ? 'rgba(248, 250, 252, 0.72)' : 'rgba(15, 23, 42, 0.60)';
    ctx.setLineDash([3, 3]);
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.moveTo(ref100X, by - 4);
    ctx.lineTo(ref100X, by + 30);
    ctx.stroke();
    ctx.setLineDash([]);
    drawCleanLabel(ctx, '100%', ref100X, by - 10, rect, { isDark, align: 'center', tier: 'secondary', fontSize: 9, palette: pal });
    ctx.restore();

    const isNarrow = rect.w < 430;
    drawCleanLabel(
      ctx,
      isNarrow
        ? `ง้าง ${sol.liftCount} ออก ${sol.outCount} • Ek ${sol.ekRatioPct.toFixed(0)}%`
        : `ง้าง ${sol.liftCount} ลูก → ดีดออก ${sol.outCount} ลูก (vout = ${(sol.vOut / sol.vImpact).toFixed(2)}v)   •   ΣEk หลังชน = ${sol.ekRatioPct.toFixed(0)}%`,
      rect.x + 14,
      rect.y + 18,
      rect,
      makeCanvasMathOpts({ isDark, align: 'left', color: sol.violatesEnergy ? vc.danger : pal.primary, haloWidth: 3.6, fontSize: isNarrow ? 10.5 : 12, weight: '600', palette: pal })
    );
    return;
  }

  // 3A: 2D Billiard / Air Hockey Glancing Collision
  const tSec = state.simTime3A ?? 0;
  const sim = evaluateCollision2DAt(tSec, {
    m1: state.m1_2d ?? 1.0,
    m2: state.m2_2d ?? 1.0,
    u1: state.u1_2d ?? 4.5,
    bRatio: state.bRatio ?? 0.55,
    e: state.restitution2d ?? 1.0
  });
  const res = renderBilliard2DTable3D(ctx, rect, sim, state, cam, isDark);
  if (!res.rendered) return { fellBack: true };
  const sol = sim.solution;
  lastAimHandle = res.rendered ? res.anchors.aimHandle : null;

  if (res.rendered) {
    const tPal = getTikzPalette(isDark);
    drawProjectedVectorSet(ctx, res.vectors, tPal, { useHalo: true });
    const q = [];
    for (const fl of (res.fbdLabels || [])) {
      q.push({ text: fl.text, sx: fl.sx, sy: fl.sy, priority: 1, opts: makeCanvasMathOpts({ isDark, color: tPal[fl.kind] || tPal.ink, haloWidth: 3.4, fontSize: 11, weight: '700', palette: pal }) });
    }
    // Top-View vertical equilibrium symbols (⊙ N, ⊗ mg) — NEVER downward mg along table plane!
    if (state.showFBD && Array.isArray(res.topViewFbdAnchors)) {
      for (const a of res.topViewFbdAnchors) {
        drawTikzPlaneSymbol(ctx, a.sx - 12, a.sy, 'out', { r: 5.5, color: tPal.n, fillBg: tPal.halo });
        drawTikzPlaneSymbol(ctx, a.sx + 16, a.sy, 'in', { r: 5.5, color: tPal.mg, fillBg: tPal.halo });
        q.push({ text: 'N', sx: a.sx - 12, sy: a.sy + 14, priority: 2, opts: makeCanvasMathOpts({ isDark, color: tPal.n, fontSize: 10, weight: '700', palette: pal }) });
        q.push({ text: 'mg', sx: a.sx + 16, sy: a.sy + 14, priority: 2, opts: makeCanvasMathOpts({ isDark, color: tPal.mg, fontSize: 10, weight: '700', palette: pal }) });
      }
    }
    if (res.anchors.b1) q.push({ text: `m1 (${sol.m1.toFixed(1)} kg)`, sx: res.anchors.b1.sx, sy: res.anchors.b1.sy - 8, priority: 1, opts: makeCanvasMathOpts({ isDark, tier: 'primary', haloWidth: 3.6, fontSize: 11, palette: pal }) });
    if (res.anchors.b2) q.push({ text: `m2 (${sol.m2.toFixed(1)} kg)`, sx: res.anchors.b2.sx, sy: res.anchors.b2.sy - 8, priority: 1, opts: makeCanvasMathOpts({ isDark, tier: 'primary', haloWidth: 3.6, fontSize: 11, palette: pal }) });
    if (res.anchors.contact && sim.phase === 'after' && sol.speed1 > 0.05 && sol.speed2 > 0.05) {
      const angLabel = sol.isRightAngle ? '90.0°' : `${sol.sepAngleDeg.toFixed(1)}°`;
      q.push({ text: angLabel, sx: res.anchors.contact.sx, sy: res.anchors.contact.sy - 14, priority: 1, opts: { isDark, color: vc.angle, haloWidth: 3.6, fontSize: 13, weight: '700', palette: pal } });
    }
    const liveV1 = Math.hypot(sim.v1x, sim.v1z);
    const liveV2 = Math.hypot(sim.v2x, sim.v2z);
    if (res.anchors.v1 && state.layers?.showVelocityVec !== false) {
      const lbl1 = sim.phase === 'approach' ? `u1 = ${liveV1.toFixed(2)} m/s` : `v1 = ${liveV1.toFixed(2)} m/s`;
      q.push({ text: lbl1, sx: res.anchors.v1.sx, sy: res.anchors.v1.sy - 6, priority: 2, opts: makeCanvasMathOpts({ isDark, color: vc.v, haloWidth: 3.6, fontSize: 11, weight: '700', palette: pal }) });
    }
    if (res.anchors.v2 && state.layers?.showVelocityVec !== false && liveV2 > 0.05) {
      q.push({ text: `v2 = ${liveV2.toFixed(2)} m/s`, sx: res.anchors.v2.sx, sy: res.anchors.v2.sy - 6, priority: 2, opts: makeCanvasMathOpts({ isDark, color: vc.v, haloWidth: 3.6, fontSize: 11, weight: '700', palette: pal }) });
    }
    const labelBounds = { minX: rect.x + 12, maxX: rect.x + rect.w - 12, minY: rect.y + 34, maxY: rect.y + rect.h - 14 };
    flushCleanLabels(ctx, q, labelBounds, { isDark, minGap: 6, dropSecondary: rect.w < 520, palette: pal });
  }

  const isHeadOnStop = Math.abs(sol.bRatio) <= 0.03 && sol.speed1 <= 1e-4;
  const angleNote = sol.isRightAngle
    ? 'มุมแยกตัว 90.0° (ตั้งฉากพอดี!)'
    : (isHeadOnStop ? 'ชนตรง (b = 0): v1 = 0 ไม่นิยามมุมแยกตัว' : `มุมแยกตัว ${sol.sepAngleDeg.toFixed(1)}°`);
  const isNarrow = rect.w < 430;
  drawCleanLabel(
    ctx,
    isNarrow
      ? `${sol.isRightAngle ? '90.0°' : (isHeadOnStop ? 'v1=0' : `${sol.sepAngleDeg.toFixed(1)}°`)} • b=${sol.bRatio.toFixed(2)} • e=${sol.e.toFixed(2)}`
      : `${angleNote}   •   เยื้องศูนย์ b = ${sol.bRatio.toFixed(2)}×(2R)   •   u1 = ${sol.u1.toFixed(1)} m/s   •   e = ${sol.e.toFixed(2)}`,
    rect.x + 14,
    rect.y + 18,
    rect,
    makeCanvasMathOpts({ isDark, align: 'left', color: sol.isRightAngle ? vc.angle : pal.primary, haloWidth: 3.6, fontSize: isNarrow ? 10.5 : 12, weight: '600', palette: pal })
  );
}
