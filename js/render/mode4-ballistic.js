/**
 * Mode 4 Renderer v2: Ballistic Pendulum (4A: 3D Launch & Height h, 4B: 2-Stage Conservation Split)
 * Frameless drawCleanLabel + flushCleanLabels + textbook italic math typography.
 */

import { drawCleanLabel, flushCleanLabels, getCleanLabelColors } from '../../share/canvas-labels.js?v=10';
import { getTikzPalette, drawProjectedVectorSet } from '../../share/realworld/tikz-diagram-core.js?v=10';
import { makeCanvasMathOpts } from '../core/math-render.js?v=22';
import { evaluateBallisticAt } from '../core/physics-ballistic.js?v=22';
import { renderBallisticPendulum3D } from './pbr-lab-engine.js?v=22';

export function drawBallisticDiagnosticPanel(ctx, panelRect, sim, { isDark = true, pal = getCleanLabelColors(isDark), compact = false } = {}) {
  const sol = sim.solution;
  const px = panelRect.x;
  const py = panelRect.y;
  const pw = Math.max(180, panelRect.w);
  const ph = Math.max(66, panelRect.h);
  const labelBox = { x: px, y: py, w: pw, h: ph };

  ctx.save();
  ctx.fillStyle = isDark ? 'rgba(6, 12, 28, 0.72)' : 'rgba(255, 255, 255, 0.78)';
  ctx.fillRect(px, py, pw, ph);

  const labelPad = compact ? 92 : 145;
  const readoutPad = compact ? 84 : 112;
  const barMaxW = Math.max(70, pw - labelPad - readoutPad);
  const bx = px + labelPad;
  const bh = 10;

  const y0 = py + 14;
  ctx.fillStyle = isDark ? 'rgba(30, 41, 59, 0.8)' : 'rgba(148, 163, 184, 0.35)';
  ctx.fillRect(bx, y0, barMaxW, bh);
  const midX = bx + barMaxW * 0.5;
  const pSignedFrac = Math.max(-1, Math.min(1, sim.pNow / Math.max(1e-6, sol.pInitial)));
  const pDrawW = Math.abs(pSignedFrac) * (barMaxW * 0.5);
  ctx.fillStyle = '#38bdf8';
  ctx.fillRect(pSignedFrac >= 0 ? midX : midX - pDrawW, y0, pDrawW, bh);
  ctx.fillStyle = isDark ? '#f8fafc' : '#0f172a';
  ctx.fillRect(midX - 0.75, y0 - 2, 1.5, bh + 4);
  drawCleanLabel(ctx, compact ? 'p' : 'โมเมนตัม p', bx - 8, y0 + 5, labelBox, makeCanvasMathOpts({ isDark, align: 'right', tier: 'primary', fontSize: compact ? 10 : 11, palette: pal }));
  drawCleanLabel(ctx, `${sim.pNow >= 0 ? '+' : ''}${sim.pNow.toFixed(2)}`, bx + barMaxW + 6, y0 + 5, labelBox, makeCanvasMathOpts({ isDark, align: 'left', color: '#38bdf8', fontSize: compact ? 10 : 11, weight: '600', palette: pal }));

  const mechDenom = sim.phase === 'flight' ? Math.max(1e-6, sol.ekBefore) : Math.max(1e-6, sol.ekAfterEmbed);
  const ekFrac = Math.max(0, Math.min(1, sim.ekNow / mechDenom));
  const epFrac = Math.max(0, Math.min(1 - ekFrac, sim.epNow / mechDenom));
  ctx.fillStyle = isDark ? 'rgba(30, 41, 59, 0.8)' : 'rgba(148, 163, 184, 0.35)';
  ctx.fillRect(bx, y0 + 20, barMaxW, bh);
  ctx.fillStyle = '#f59e0b';
  ctx.fillRect(bx, y0 + 20, barMaxW * ekFrac, bh);
  ctx.fillStyle = '#10b981';
  ctx.fillRect(bx + barMaxW * ekFrac, y0 + 20, barMaxW * epFrac, bh);
  drawCleanLabel(ctx, 'Ek + Ep', bx - 8, y0 + 25, labelBox, makeCanvasMathOpts({ isDark, align: 'right', tier: 'primary', fontSize: compact ? 10 : 11, palette: pal }));
  drawCleanLabel(ctx, `${sim.ekNow.toFixed(1)} + ${sim.epNow.toFixed(1)} J`, bx + barMaxW + 6, y0 + 25, labelBox, makeCanvasMathOpts({ isDark, align: 'left', color: '#f59e0b', fontSize: compact ? 10 : 11, weight: '600', palette: pal }));

  const heatPct = (sim.heatJ / Math.max(1e-6, sol.ekBefore)) * 100;
  ctx.fillStyle = isDark ? 'rgba(30, 41, 59, 0.8)' : 'rgba(148, 163, 184, 0.35)';
  ctx.fillRect(bx, y0 + 40, barMaxW, bh);
  ctx.fillStyle = '#f97316';
  ctx.fillRect(bx, y0 + 40, barMaxW * Math.max(0, Math.min(1, heatPct / 100)), bh);
  drawCleanLabel(ctx, compact ? 'ความร้อน Q' : 'ความร้อน Q', bx - 8, y0 + 45, labelBox, makeCanvasMathOpts({ isDark, align: 'right', tier: 'primary', fontSize: compact ? 10 : 11, palette: pal }));
  drawCleanLabel(ctx, `${heatPct.toFixed(1)}%`, bx + barMaxW + 6, y0 + 45, labelBox, makeCanvasMathOpts({ isDark, align: 'left', color: '#f97316', fontSize: compact ? 10 : 11, weight: '600', palette: pal }));
  ctx.restore();
}

export function renderMode4Ballistic(ctx, rect, state, cam, { isDark = true, hideBottomPanel = false, compact = false } = {}) {
  const pal = getCleanLabelColors(isDark);
  const isDiag = state.mode4SubView === '4B' && !hideBottomPanel;
  const tSec = state.simTime4 ?? 0;

  const sim = evaluateBallisticAt(tSec, {
    bulletMassKg: (state.bulletMassG ?? 20) / 1000,
    blockMassKg: state.blockMassKg ?? 1.98,
    bulletSpeedMs: state.bulletSpeedMs ?? 300,
    ropeLengthM: state.pendulumLenM ?? 1.5,
    g: state.g
  });
  const sol = sim.solution;
  const diagPanelH = isDiag ? 76 : 0;
  const mechSafe = isDiag && state.layers?.showMechBar && rect.w >= 680 ? 116 : (isDiag ? 18 : 0);
  const availH = Math.max(120, Math.min(rect.h, rect.h - mechSafe));
  const stageH = isDiag ? Math.max(100, availH - diagPanelH - 10) : rect.h;
  const stageRect = { x: rect.x, y: rect.y, w: rect.w, h: stageH };

  const res = renderBallisticPendulum3D(ctx, stageRect, sim, state, cam, isDark);
  if (!res.rendered) return { fellBack: true };

  if (res.rendered) {
    const tPal = getTikzPalette(isDark);
    drawProjectedVectorSet(ctx, res.vectors, tPal, { useHalo: true });
    const q = [];
    for (const fl of (res.fbdLabels || [])) {
      q.push({ text: fl.text, sx: fl.sx, sy: fl.sy, priority: 1, opts: makeCanvasMathOpts({ isDark, color: tPal[fl.kind] || tPal.ink, haloWidth: 3.4, fontSize: 11, weight: '700', palette: pal }) });
    }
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

  const isNarrow = compact || rect.w < 430;
  drawCleanLabel(
    ctx,
    isNarrow
      ? `hmax = ${(sol.maxHeightM * 100).toFixed(1)} cm • V = ${sol.vAfterEmbed.toFixed(2)} m/s`
      : `${stageBanner}   •   hmax = ${(sol.maxHeightM * 100).toFixed(1)} cm`,
    rect.x + 14,
    rect.y + 18,
    rect,
    makeCanvasMathOpts({ isDark, align: 'left', color: sol.exceedsHorizontal ? '#f59e0b' : (sim.phase === 'embed' ? '#f97316' : '#38bdf8'), fontSize: isNarrow ? 10.5 : 12, weight: '600', palette: pal })
  );

  // 4B: 2-Stage Conservation Diagnostic Panel
  if (isDiag) {
    drawBallisticDiagnosticPanel(
      ctx,
      { x: rect.x + 20, y: rect.y + stageH + 8, w: Math.max(180, rect.w - 40), h: diagPanelH },
      sim,
      { isDark, pal, compact: isNarrow }
    );
  }
}
