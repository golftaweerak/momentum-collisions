/**
 * Mode 4 Renderer v2: Ballistic Pendulum (4A: 3D Launch & Height h, 4B: 2-Stage Conservation Split)
 * Frameless drawCleanLabel + flushCleanLabels + textbook italic math typography.
 */

import { drawCleanLabel, flushCleanLabels, getCleanLabelColors } from '../../share/canvas-labels.js?v=10';
import { makeCanvasMathOpts } from '../core/math-render.js?v=8';
import { evaluateBallisticAt } from '../core/physics-ballistic.js?v=8';
import { renderBallisticPendulum3D } from './pbr-lab-engine.js?v=8';

export function renderMode4Ballistic(ctx, rect, state, cam, { isDark = true } = {}) {
  const pal = getCleanLabelColors(isDark);
  const isDiag = state.mode4SubView === '4B';
  const tSec = state.simTime4 ?? 0;

  const sim = evaluateBallisticAt(tSec, {
    bulletMassKg: (state.bulletMassG ?? 20) / 1000,
    blockMassKg: state.blockMassKg ?? 1.98,
    bulletSpeedMs: state.bulletSpeedMs ?? 300,
    ropeLengthM: state.pendulumLenM ?? 1.5
  });
  const sol = sim.solution;
  const diagPanelH = isDiag ? 76 : 0;
  const mechSafe = isDiag && state.layers?.showMechBar && rect.w >= 680 ? 116 : (isDiag ? 18 : 0);
  const availH = Math.max(220, rect.h - mechSafe);
  const stageH = isDiag ? Math.max(140, availH - diagPanelH - 10) : rect.h;
  const stageRect = { x: rect.x, y: rect.y, w: rect.w, h: stageH };

  const res = renderBallisticPendulum3D(ctx, stageRect, sim, state, cam, isDark);

  if (res.rendered) {
    const q = [];
    if (res.anchors.block) {
      q.push({
        text: `M = ${sol.blockMassKg.toFixed(2)} kg`,
        sx: res.anchors.block.sx,
        sy: res.anchors.block.sy + 8,
        priority: 1,
        opts: makeCanvasMathOpts({ isDark, tier: 'primary', fontSize: 11, palette: pal })
      });
    }
    if (res.anchors.bullet) {
      q.push({
        text: `u = ${sol.bulletSpeedMs.toFixed(0)} m/s`,
        sx: res.anchors.bullet.sx,
        sy: res.anchors.bullet.sy - 8,
        priority: 1,
        opts: makeCanvasMathOpts({ isDark, color: '#f59e0b', fontSize: 11, weight: '600', palette: pal })
      });
    }
    if (res.anchors.heightRef && res.anchors.baseRef && sim.heightM > 0.01) {
      const midY = (res.anchors.heightRef.sy + res.anchors.baseRef.sy) * 0.5;
      q.push({
        text: `h = ${(sim.heightM * 100).toFixed(1)} cm`,
        sx: res.anchors.heightRef.sx + 10,
        sy: midY,
        priority: 1,
        opts: makeCanvasMathOpts({ isDark, align: 'left', color: '#38bdf8', fontSize: 12, weight: '700', palette: pal })
      });
    }
    if (sim.phase !== 'flight' && res.anchors.vTip && state.layers?.showVelocityVec !== false) {
      q.push({
        text: `V = ${Math.abs(sim.vBlock).toFixed(2)} m/s`,
        sx: res.anchors.vTip.sx,
        sy: res.anchors.vTip.sy + 12,
        priority: 2,
        opts: makeCanvasMathOpts({ isDark, color: '#34d399', fontSize: 11, weight: '600', palette: pal })
      });
    }
    if (sim.phase !== 'flight' && res.anchors.pTip && state.layers?.showMomentumVec !== false) {
      q.push({
        text: `p = ${sim.pNow.toFixed(2)}`,
        sx: res.anchors.pTip.sx,
        sy: res.anchors.pTip.sy - 12,
        priority: 2,
        opts: makeCanvasMathOpts({ isDark, color: '#38bdf8', fontSize: 11, weight: '600', palette: pal })
      });
    }
    const labelBounds = { minX: stageRect.x + 12, maxX: stageRect.x + stageRect.w - 12, minY: stageRect.y + 34, maxY: stageRect.y + stageRect.h - 10 };
    flushCleanLabels(ctx, q, labelBounds, { isDark, minGap: 6, dropSecondary: rect.w < 520, palette: pal });
  }

  const stageBanner = sol.exceedsHorizontal
    ? 'ความเร็วสูงเกินช่วงลูกตุ้ม (h > L): เชือกหย่อนเกิน 90° — เพิ่มมวล M หรือลด u'
    : (sim.phase === 'flight'
      ? 'ก่อนชน: กระสุนพุ่งเข้าหาแท่งไม้'
      : (sim.phase === 'embed'
        ? 'ช่วงที่ 1 กำลังฝังตัว: Σp คงที่ • Ek สูญเสียเป็นความร้อน'
        : 'ช่วงที่ 2 กำลังแกว่งขึ้น: พลังงานกลคงที่ • โมเมนตัมไม่คงที่'));

  drawCleanLabel(
    ctx,
    `${stageBanner}   •   h_max = ${(sol.maxHeightM * 100).toFixed(1)} cm`,
    rect.x + 18,
    rect.y + 18,
    rect,
    makeCanvasMathOpts({ isDark, align: 'left', color: sol.exceedsHorizontal ? '#f59e0b' : (sim.phase === 'embed' ? '#f97316' : '#38bdf8'), fontSize: 12, weight: '600', palette: pal })
  );

  // 4B: 2-Stage Conservation Diagnostic Panel (signed bipolar p, stacked Ek+Ep, live heat %)
  if (isDiag) {
    const px = rect.x + 28;
    const py = rect.y + stageH + 8;
    const pw = Math.max(200, rect.w - 56);
    const ph = diagPanelH;

    ctx.save();
    ctx.fillStyle = isDark ? 'rgba(6, 12, 28, 0.72)' : 'rgba(255, 255, 255, 0.78)';
    ctx.fillRect(px, py, pw, ph);

    const barMaxW = Math.max(120, pw - 235);
    const bx = px + 145;
    const bh = 10;

    const y0 = py + 16;
    // Signed bipolar momentum bar around center 0 tick
    ctx.fillStyle = isDark ? 'rgba(30, 41, 59, 0.8)' : 'rgba(148, 163, 184, 0.35)';
    ctx.fillRect(bx, y0, barMaxW, bh);
    const midX = bx + barMaxW * 0.5;
    const pSignedFrac = Math.max(-1, Math.min(1, sim.pNow / Math.max(1e-6, sol.pInitial)));
    const pDrawW = Math.abs(pSignedFrac) * (barMaxW * 0.5);
    ctx.fillStyle = '#38bdf8';
    ctx.fillRect(pSignedFrac >= 0 ? midX : midX - pDrawW, y0, pDrawW, bh);
    ctx.fillStyle = isDark ? '#f8fafc' : '#0f172a';
    ctx.fillRect(midX - 0.75, y0 - 2, 1.5, bh + 4);
    drawCleanLabel(ctx, 'โมเมนตัม p', bx - 10, y0 + 5, rect, makeCanvasMathOpts({ isDark, align: 'right', tier: 'primary', fontSize: 11, palette: pal }));
    drawCleanLabel(ctx, `${sim.pNow >= 0 ? '+' : ''}${sim.pNow.toFixed(2)} kg·m/s`, bx + barMaxW + 8, y0 + 5, rect, makeCanvasMathOpts({ isDark, align: 'left', color: '#38bdf8', fontSize: 11, weight: '600', palette: pal }));

    // Stacked Ek (amber) + Ep (emerald) normalized to swing budget after embed (or full ekBefore during flight)
    const mechDenom = sim.phase === 'flight' ? Math.max(1e-6, sol.ekBefore) : Math.max(1e-6, sol.ekAfterEmbed);
    const ekFrac = Math.max(0, Math.min(1, sim.ekNow / mechDenom));
    const epFrac = Math.max(0, Math.min(1 - ekFrac, sim.epNow / mechDenom));
    ctx.fillStyle = isDark ? 'rgba(30, 41, 59, 0.8)' : 'rgba(148, 163, 184, 0.35)';
    ctx.fillRect(bx, y0 + 20, barMaxW, bh);
    ctx.fillStyle = '#f59e0b';
    ctx.fillRect(bx, y0 + 20, barMaxW * ekFrac, bh);
    ctx.fillStyle = '#10b981';
    ctx.fillRect(bx + barMaxW * ekFrac, y0 + 20, barMaxW * epFrac, bh);
    drawCleanLabel(ctx, 'Ek + Ep', bx - 10, y0 + 25, rect, makeCanvasMathOpts({ isDark, align: 'right', tier: 'primary', fontSize: 11, palette: pal }));
    drawCleanLabel(ctx, `${sim.ekNow.toFixed(1)} + ${sim.epNow.toFixed(1)} J`, bx + barMaxW + 8, y0 + 25, rect, makeCanvasMathOpts({ isDark, align: 'left', color: '#f59e0b', fontSize: 11, weight: '600', palette: pal }));

    // Live heat loss % (0.0% before bullet hits!)
    const heatPct = (sim.heatJ / Math.max(1e-6, sol.ekBefore)) * 100;
    ctx.fillStyle = isDark ? 'rgba(30, 41, 59, 0.8)' : 'rgba(148, 163, 184, 0.35)';
    ctx.fillRect(bx, y0 + 40, barMaxW, bh);
    ctx.fillStyle = '#f97316';
    ctx.fillRect(bx, y0 + 40, barMaxW * Math.max(0, Math.min(1, heatPct / 100)), bh);
    drawCleanLabel(ctx, 'ความร้อน Q', bx - 10, y0 + 45, rect, makeCanvasMathOpts({ isDark, align: 'right', tier: 'primary', fontSize: 11, palette: pal }));
    drawCleanLabel(ctx, `${sim.heatJ.toFixed(1)} J (${heatPct.toFixed(1)}%)`, bx + barMaxW + 8, y0 + 45, rect, makeCanvasMathOpts({ isDark, align: 'left', color: '#f97316', fontSize: 11, weight: '600', palette: pal }));
    ctx.restore();
  }
}
