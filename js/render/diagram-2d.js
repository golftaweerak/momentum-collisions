/**
 * Procedural TikZ-Style 2D Diagram Renderer (v10)
 * Textbook-crisp schematics synced 1:1 with the exact same pure physics evaluators
 * as the 3D PBR scenes. Supports:
 *   - Light Mode ("กระดาษขาว" cream) & Dark Mode ("Blueprint" navy)
 *   - Print-ready Transparent PNG export ({ transparentBg: true, isDark: false })
 *   - Physically exact Free-Body Diagram (FBD) overlay toggle:
 *       * Mode 1 & 2 free motion: N = mg balanced ONLY (ZERO horizontal drag/force!)
 *       * Mode 1 impact: F(t) left at exact contact face (adaptive threshold)
 *       * Mode 2 impact/explosion: |F12| === |F21| Newton's 3rd Law pair strictly >= tImpact
 *       * Mode 3A Top View: ⊙ N, ⊗ mg (vertical equilibrium) + line-of-centers F12/F21
 *       * Mode 3B & 4: exact centripetal tension T = M_tot*g*cosθ + M_tot*V²/L clamped below pivot
 *   - Zero roundRect() calls (strict Zero Pill-Badge textbook compliance)
 */

import { flushCleanLabels, getCleanLabelColors } from '../../share/canvas-labels.js?v=10';
import {
  getTikzPalette,
  drawTikzHatchedSurface,
  drawTikzStealthArrow,
  drawTikzCoilSpring,
  drawTikzMassBlock,
  drawTikzDimensionLine,
  drawTikzAngleArc,
  drawTikzRightAngle,
  drawTikzPlaneSymbol
} from '../../share/realworld/tikz-diagram-core.js?v=10';
import { makeCanvasMathOpts } from '../core/math-render.js?v=27';
import { WALL_PRESETS, evaluateImpulseTimeline } from '../core/physics-impulse.js?v=27';
import { evaluateAirTrackAt, evaluateExplosionAt } from '../core/physics-collision1d.js?v=27';
import { evaluateCollision2DAt, evaluateNewtonsCradleAt } from '../core/physics-collision2d.js?v=27';
import { evaluateBallisticAt } from '../core/physics-ballistic.js?v=27';
import { drawImpulseForceGraph } from './mode1-impulse.js?v=27';

const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));

let lastDiagramAimHandle = null;
export function getLastDiagramAimHandle() {
  return lastDiagramAimHandle;
}

function pushLabel(queue, text, sx, sy, { tp, lPal, color, align = 'center', fontSize = 11.5, weight = '600', tier = 'primary', priority = 1 } = {}) {
  const noHalo = Boolean(tp.printWhite || !tp.halo);
  queue.push({
    text,
    sx,
    sy,
    priority,
    opts: makeCanvasMathOpts({
      isDark: tp.isDark,
      color: color || (tier === 'secondary' ? tp.muted : tp.ink),
      haloColor: noHalo ? null : tp.halo,
      haloWidth: noHalo ? 0 : 3.4,
      noHalo,
      align,
      fontSize,
      weight,
      palette: lPal
    })
  });
}

function flushQueue(ctx, queue, rect, tp, lPal, compact) {
  if (!queue.length) return;
  const bounds = {
    minX: rect.x + 10,
    maxX: rect.x + rect.w - 10,
    minY: rect.y + 12,
    maxY: rect.y + rect.h - 10
  };
  flushCleanLabels(ctx, queue, bounds, {
    isDark: tp.isDark,
    minGap: 6,
    dropSecondary: compact,
    palette: lPal
  });
}

function drawDiagramMode1(ctx, rect, state, tp, lPal, { compact = false, hideBottomPanel = false, hideHeader = false, setScrubber = null } = {}) {
  const sub = state.mode1SubView || '1A';
  const showGraph = sub === '1B' && !hideBottomPanel && rect.h >= 200;
  const mechSafe = showGraph && state.layers?.showMechBar && rect.w >= 680 ? 96 : 0;
  const availH = Math.max(120, Math.min(rect.h, rect.h - mechSafe));
  const stageH = showGraph ? Math.max(105, availH * 0.52) : rect.h;
  const sRect = { x: rect.x, y: rect.y, w: rect.w, h: stageH };
  const q = [];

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
  const sim = evaluateImpulseTimeline(state.impulseProgress ?? 0, params);
  const sum = sim.summary;
  const isCrumple = preset.id === 'crumple';
  const layers = state.layers || {};

  const margin = Math.max(22, sRect.w * 0.08);
  const floorY = sRect.y + stageH * 0.68;
  const wallX = sRect.x + sRect.w - margin - 24;
  const blockW = clamp(sRect.w * 0.13, 40, 70);
  const blockH = blockW * 0.72;
  const baseBumperW = isCrumple ? clamp(sRect.w * 0.16, 46, 84) : 0;
  const crushPx = isCrumple ? baseBumperW * clamp(sim.deformFrac * 0.70, 0, 0.70) : 0;
  const bumperLen = Math.max(14, baseBumperW - crushPx);
  const barrierFrontX = isCrumple ? (wallX - bumperLen) : wallX;
  const uncrushedFrontX = isCrumple ? (wallX - baseBumperW) : wallX;

  const pxPerMeter = clamp((uncrushedFrontX - (sRect.x + margin + blockW)) / 4.8, 18, 92);
  let blockRightX = uncrushedFrontX;
  if (sim.phase === 'approach') {
    blockRightX = uncrushedFrontX + sim.cartOffsetM * pxPerMeter;
  } else if (sim.phase === 'impact') {
    blockRightX = barrierFrontX;
  } else {
    blockRightX = barrierFrontX + (sim.cartOffsetM - sim.deformM) * pxPerMeter;
  }
  blockRightX = clamp(blockRightX, sRect.x + margin + blockW * 0.5, barrierFrontX);
  const bx = blockRightX - blockW * 0.5;
  const by = floorY - blockH * 0.5;

  drawTikzHatchedSurface(ctx, sRect.x + margin * 0.5, floorY, wallX + 16, floorY, {
    side: 'below', color: tp.ink, hatchColor: tp.hatch, depth: 11, spacing: 8
  });
  drawTikzHatchedSurface(ctx, wallX, floorY, wallX, floorY - Math.max(82, blockH * 2.1), {
    side: 'right', color: tp.ink, hatchColor: tp.hatch, depth: 14, spacing: 8
  });

  if (isCrumple) {
    const eVal = sum.restitution ?? 0.15;
    if (eVal > 0.65) {
      drawTikzCoilSpring(ctx, wallX, by, barrierFrontX + 5, by, {
        coils: 6, amp: 9.5, lead: 7, color: tp.ink, lineWidth: 1.7
      });
    } else {
      const xStart = barrierFrontX + 5;
      const xEnd = wallX;
      const wBump = Math.max(8, xEnd - xStart);
      const hBump = blockH * 0.82;
      ctx.save();
      ctx.fillStyle = tp.woodFill;
      ctx.strokeStyle = tp.f;
      ctx.lineWidth = 1.5;
      ctx.fillRect(xStart, by - hBump * 0.5, wBump, hBump);
      ctx.strokeRect(xStart, by - hBump * 0.5, wBump, hBump);
      const segs = 6;
      ctx.beginPath();
      for (let i = 0; i <= segs; i += 1) {
        const px = xStart + (wBump * i) / segs;
        const py = by + (i % 2 === 0 ? -hBump * 0.34 : hBump * 0.34);
        if (i === 0) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
      }
      ctx.stroke();
      ctx.restore();
    }
    ctx.save();
    ctx.fillStyle = tp.f;
    ctx.fillRect(barrierFrontX, by - blockH * 0.46, 5, blockH * 0.92);
    ctx.restore();
  }

  drawTikzMassBlock(ctx, bx, by, blockW, blockH, {
    fill: tp.blockFill, stroke: tp.ink, lineWidth: 1.8, comDot: true, comColor: tp.ink
  });
  pushLabel(q, 'm', state.showFBD ? bx - blockW * 0.28 : bx, by + 1, { tp, lPal, fontSize: 13, weight: '700' });
  pushLabel(q, `${sum.massKg.toFixed(0)} kg`, state.showFBD ? bx - blockW * 0.56 : bx, floorY + 24, {
    tp, lPal, align: state.showFBD ? 'right' : 'center', tier: 'secondary', fontSize: 10.5, priority: 2
  });

  // Keep vertical CM axis (x = bx) strictly reserved for N & mg; place v/p laterally beside it!
  const fbdLen = clamp(blockH * 0.90, 26, 38);
  const vDir = sim.vMs >= 0 ? 1 : -1;
  const topY = by - blockH * 0.5;
  const vxStart = state.showFBD ? (bx + vDir * 14) : bx;
  const vy = state.showFBD ? (topY - 14) : (topY - 18);
  const py = state.showFBD ? (topY - 34) : (topY - 40);

  // Velocity & momentum vectors above/beside block (never crossing N!)
  const vPx = clamp(Math.abs(sim.vMs) * 2.9, 0, Math.min(104, sRect.w * 0.22));
  if (layers.showVelocityVec !== false && vPx > 6) {
    drawTikzStealthArrow(ctx, vxStart, vy, vxStart + vDir * vPx, vy, { color: tp.v, lineWidth: 2.1, originDot: true });
    pushLabel(q, `v = ${sim.vMs.toFixed(1)} m/s`, vxStart + vDir * (vPx + 8), vy - 8, {
      tp, lPal, color: tp.v, align: vDir >= 0 ? 'left' : 'right', fontSize: 10.5, priority: 1
    });
  }
  const pPx = clamp(Math.abs(sim.momentum) / 220, 0, Math.min(114, sRect.w * 0.24));
  if (layers.showMomentumVec !== false && pPx > 6) {
    drawTikzStealthArrow(ctx, vxStart, py, vxStart + vDir * pPx, py, { color: tp.p, lineWidth: 2.1, originDot: true });
    pushLabel(q, `p = ${(sim.momentum / 1000).toFixed(1)} kN·s`, vxStart + vDir * (pPx + 8), py - 8, {
      tp, lPal, color: tp.p, align: vDir >= 0 ? 'left' : 'right', fontSize: 10.5, priority: 2
    });
  }

  // Impulsive force F(t) strictly during contact (adaptive threshold!)
  const fThreshold = Math.max(100, sum.fMaxMag * 0.02);
  if (layers.showForceVec !== false && sim.phase === 'impact' && sim.forceMag > fThreshold) {
    const fPx = clamp((sim.forceMag / Math.max(1, sum.fMaxMag)) * Math.min(115, sRect.w * 0.24), 28, Math.min(118, sRect.w * 0.25));
    drawTikzStealthArrow(ctx, barrierFrontX, by, barrierFrontX - fPx, by, { color: tp.f, lineWidth: 2.4, originDot: true });
    pushLabel(q, `F(t) = ${(sim.forceMag / 1000).toFixed(0)} kN`, barrierFrontX - fPx - 8, by - 14, {
      tp, lPal, color: tp.f, align: 'right', fontSize: 11, weight: '700', priority: 1
    });
  }

  // Physically exact FBD: compact N (violet) = mg (red) balanced on CM vertical axis
  if (state.showFBD) {
    drawTikzStealthArrow(ctx, bx, by, bx, by - fbdLen, { color: tp.n, lineWidth: 2.0, originDot: true });
    drawTikzStealthArrow(ctx, bx, by, bx, by + fbdLen, { color: tp.mg, lineWidth: 2.0 });
    const nSide = vDir >= 0 ? -1 : 1;
    pushLabel(q, 'N', bx + nSide * 10, by - fbdLen + 3, {
      tp, lPal, color: tp.n, align: nSide < 0 ? 'right' : 'left', fontSize: 11.5, weight: '700', priority: 1
    });
    pushLabel(q, 'mg', bx + 10, by + fbdLen - 2, { tp, lPal, color: tp.mg, align: 'left', fontSize: 11.5, weight: '700', priority: 1 });
  }

  if (!hideHeader) {
    const safety = sum.isDangerous ? 'เกิน 200 kN' : 'ปลอดภัย';
    const hdr = compact
      ? `Δt = ${sum.deltaTSec.toFixed(2)} s • Fmax = ${(sum.fMaxMag / 1000).toFixed(0)} kN`
      : `Δp = ${(sum.impulseMag / 1000).toFixed(2)} kN·s • Δt = ${sum.deltaTSec.toFixed(2)} s • Fmax = ${(sum.fMaxMag / 1000).toFixed(0)} kN (${safety})`;
    pushLabel(q, hdr, sRect.x + 14, sRect.y + 18, {
      tp, lPal, align: 'left', color: sum.isDangerous ? tp.mg : tp.v, fontSize: compact ? 10.5 : 11.5, priority: 1
    });
  }

  flushQueue(ctx, q, sRect, tp, lPal, compact);

  if (showGraph) {
    const sr = drawImpulseForceGraph(
      ctx,
      { x: rect.x + 54, y: rect.y + stageH + 14, w: Math.max(140, rect.w - 78), h: Math.max(62, availH - stageH - 44) },
      params,
      sim,
      { isDark: tp.isDark, pal: lPal, compact }
    );
    setScrubber?.(sr);
  }
}

function drawDiagramMode2(ctx, rect, state, tp, lPal, { compact = false, hideHeader = false } = {}) {
  const isExp = state.mode2SubView === '2B';
  const sim = isExp
    ? evaluateExplosionAt(state.simTime2 ?? 0, { m1: state.expM1 ?? 2, m2: state.expM2 ?? 6, springEnergyJ: state.springEnergyJ ?? 24 })
    : evaluateAirTrackAt(state.simTime2 ?? 0, { m1: state.m1 ?? 2, m2: state.m2 ?? 2, u1: state.u1 ?? 4, u2: state.u2 ?? 0, e: state.restitution1d ?? 1 });
  const sol = sim.solution;
  const layers = state.layers || {};
  const q = [];

  const margin = Math.max(20, rect.w * 0.06);
  const floorY = rect.y + rect.h * 0.63;
  const trackMinX = rect.x + margin;
  const trackMaxX = rect.x + rect.w - margin;
  const centerX = (trackMinX + trackMaxX) * 0.5;
  const trackHalfPx = (trackMaxX - trackMinX) * 0.44;
  const pxPerU = trackHalfPx / 3.35;

  const w1 = clamp(32 + sol.m1 * 4.4, 34, compact ? 50 : 66);
  const h1 = clamp(w1 * 0.68, 26, 46);
  const w2 = clamp(32 + sol.m2 * 4.4, 34, compact ? 50 : 66);
  const h2 = clamp(w2 * 0.68, 26, 46);

  // Exact world-gap coupling -> 0.00 px flush contact when x2 - x1 === 0.86 (impact or e=0)!
  const gapW = Math.max(0, sim.x2 - sim.x1 - 0.86);
  const midX = centerX + 0.5 * (sim.x1 + sim.x2) * pxPerU;
  const halfGapPx = 0.5 * gapW * pxPerU;
  let x1 = midX - halfGapPx - w1 * 0.5;
  let x2 = midX + halfGapPx + w2 * 0.5;

  if (x1 - w1 * 0.5 < trackMinX + 4) {
    const shift = (trackMinX + 4) - (x1 - w1 * 0.5);
    x1 += shift;
    x2 += shift;
  }
  if (x2 + w2 * 0.5 > trackMaxX - 4) {
    const shift = (x2 + w2 * 0.5) - (trackMaxX - 4);
    x1 -= shift;
    x2 -= shift;
  }
  // Guarantee zero interpenetration
  const f1Right = x1 + w1 * 0.5;
  const f2Left = Math.max(f1Right, x2 - w2 * 0.5);
  x2 = f2Left + w2 * 0.5;

  const y1 = floorY - h1 * 0.5;
  const y2 = floorY - h2 * 0.5;
  const yContact = floorY - Math.min(h1, h2) * 0.5;

  drawTikzHatchedSurface(ctx, trackMinX, floorY, trackMaxX, floorY, {
    side: 'below', color: tp.ink, hatchColor: tp.hatch, depth: 11, spacing: 8
  });

  // Coupler hardware matching physics (2B coil attached flush to Glider 1's right face!)
  if (isExp) {
    const gapPx = Math.max(0, f2Left - f1Right);
    if (gapPx > 6) {
      const springLen = Math.min(gapPx, clamp(gapPx, 18, 68));
      const sStart = f1Right;
      const sEnd = sStart + springLen;
      drawTikzCoilSpring(ctx, sStart, yContact, sEnd, yContact, {
        coils: 5, amp: 7, lead: Math.min(6, springLen * 0.14), color: tp.ink, lineWidth: 1.55
      });
    }
  } else {
    const eVal = sol.e;
    if (eVal <= 0.05) {
      ctx.save();
      ctx.fillStyle = tp.ink;
      ctx.fillRect(f1Right - 1.5, yContact - 7, 1.5, 14);
      ctx.fillRect(f2Left, yContact - 7, 1.5, 14);
      ctx.restore();
    } else if (eVal < 0.95) {
      ctx.save();
      ctx.fillStyle = tp.f;
      ctx.fillRect(f1Right - 2.5, yContact - 6, 5, 12);
      ctx.restore();
    }
  }

  drawTikzMassBlock(ctx, x1, y1, w1, h1, { fill: tp.blockFill, stroke: tp.ink, lineWidth: 1.7 });
  drawTikzMassBlock(ctx, x2, y2, w2, h2, { fill: tp.blockAltFill, stroke: tp.ink, lineWidth: 1.7 });
  pushLabel(q, 'm1', state.showFBD ? x1 - w1 * 0.28 : x1, y1 + 1, { tp, lPal, fontSize: 11.5, weight: '700' });
  pushLabel(q, 'm2', state.showFBD ? x2 + w2 * 0.28 : x2, y2 + 1, { tp, lPal, fontSize: 11.5, weight: '700' });

  // Compact N1/N2 corridors on x=x1, x=x2; place v/p strictly LATERAL so they never cross N!
  const len1 = clamp(22 + sol.m1 * 2.8, 26, 40);
  const len2 = clamp(22 + sol.m2 * 2.8, 26, 40);

  let n1Side = -1;
  let n2Side = 1;
  const drawBlockKinematics = (isLeftBlock, bx, otherX, topY, v, p, tag) => {
    const vPx = clamp(Math.abs(v) * 12.5, 0, Math.min(72, rect.w * 0.16));
    const pPx = clamp(Math.abs(p) * 4.8, 0, Math.min(78, rect.w * 0.18));
    const maxLen = Math.max(vPx, pPx);
    const vy = state.showFBD ? (topY - 12) : (topY - 16);
    const py = state.showFBD ? (topY - 30) : (topY - 36);

    const drawPair = (dir, sx, labelAlign) => {
      if (layers.showVelocityVec !== false && vPx > 5) {
        drawTikzStealthArrow(ctx, sx, vy, sx + dir * vPx, vy, { color: tp.v, lineWidth: 2.0, originDot: true });
        pushLabel(q, `${tag}=${v.toFixed(1)}`, sx + dir * (vPx + 6), vy - 5, {
          tp, lPal, color: tp.v, align: labelAlign, fontSize: 9.5, priority: 1
        });
      }
      if (layers.showMomentumVec !== false && pPx > 5) {
        drawTikzStealthArrow(ctx, sx, py, sx + dir * pPx, py, { color: tp.p, lineWidth: 2.0, originDot: true });
        pushLabel(q, `p=${p.toFixed(1)}`, sx + dir * (pPx + 6), py - 5, {
          tp, lPal, color: tp.p, align: labelAlign, fontSize: 9.5, priority: 2
        });
      }
    };

    if (!state.showFBD) {
      const dir = v >= 0 ? 1 : -1;
      drawPair(dir, bx, dir >= 0 ? 'left' : 'right');
      return;
    }

    if (isLeftBlock) {
      if (v < 0) {
        n1Side = 1;
        drawPair(-1, bx - 14, 'right');
      } else if (bx + 14 + maxLen < otherX - 12) {
        n1Side = -1;
        drawPair(1, bx + 14, 'left');
      } else {
        // Blocks close/touching: place rightward v/p on outer LEFT ending before N1
        n1Side = 1;
        if (layers.showVelocityVec !== false && vPx > 5) {
          const endX = bx - 12;
          drawTikzStealthArrow(ctx, endX - vPx, vy, endX, vy, { color: tp.v, lineWidth: 2.0, originDot: true });
          pushLabel(q, `${tag}=${v.toFixed(1)}`, endX - vPx - 6, vy - 5, {
            tp, lPal, color: tp.v, align: 'right', fontSize: 9.5, priority: 1
          });
        }
        if (layers.showMomentumVec !== false && pPx > 5) {
          const endX = bx - 12;
          drawTikzStealthArrow(ctx, endX - pPx, py, endX, py, { color: tp.p, lineWidth: 2.0, originDot: true });
          pushLabel(q, `p=${p.toFixed(1)}`, endX - pPx - 6, py - 5, {
            tp, lPal, color: tp.p, align: 'right', fontSize: 9.5, priority: 2
          });
        }
      }
    } else {
      if (v > 0) {
        n2Side = -1;
        drawPair(1, bx + 14, 'left');
      } else if (bx - 14 - maxLen > otherX + 12) {
        n2Side = 1;
        drawPair(-1, bx - 14, 'right');
      } else {
        // Blocks close/touching: place leftward v/p on outer RIGHT ending before N2
        n2Side = -1;
        if (layers.showVelocityVec !== false && vPx > 5) {
          const endX = bx + 12;
          drawTikzStealthArrow(ctx, endX + vPx, vy, endX, vy, { color: tp.v, lineWidth: 2.0, originDot: true });
          pushLabel(q, `${tag}=${v.toFixed(1)}`, endX + vPx + 6, vy - 5, {
            tp, lPal, color: tp.v, align: 'left', fontSize: 9.5, priority: 1
          });
        }
        if (layers.showMomentumVec !== false && pPx > 5) {
          const endX = bx + 12;
          drawTikzStealthArrow(ctx, endX + pPx, py, endX, py, { color: tp.p, lineWidth: 2.0, originDot: true });
          pushLabel(q, `p=${p.toFixed(1)}`, endX + pPx + 6, py - 5, {
            tp, lPal, color: tp.p, align: 'left', fontSize: 9.5, priority: 2
          });
        }
      }
    }
  };
  drawBlockKinematics(true, x1, x2, y1 - h1 * 0.5, sim.v1, sim.p1, 'v1');
  drawBlockKinematics(false, x2, x1, y2 - h2 * 0.5, sim.v2, sim.p2, 'v2');

  // Physically exact FBD: N (violet) = mg (red) balanced ONLY; |F12| === |F21| collinear at yContact strictly >= tImpact!
  if (state.showFBD) {
    drawTikzStealthArrow(ctx, x1, y1, x1, y1 - len1, { color: tp.n, lineWidth: 1.9, originDot: true });
    drawTikzStealthArrow(ctx, x1, y1, x1, y1 + len1, { color: tp.mg, lineWidth: 1.9 });
    pushLabel(q, 'N1', x1 + n1Side * 8, y1 - len1 + 2, { tp, lPal, color: tp.n, align: n1Side < 0 ? 'right' : 'left', fontSize: 10, priority: 1 });
    pushLabel(q, 'm1g', x1 - 10, y1 + len1, { tp, lPal, color: tp.mg, align: 'right', fontSize: 10, priority: 1 });

    drawTikzStealthArrow(ctx, x2, y2, x2, y2 - len2, { color: tp.n, lineWidth: 1.9, originDot: true });
    drawTikzStealthArrow(ctx, x2, y2, x2, y2 + len2, { color: tp.mg, lineWidth: 1.9 });
    pushLabel(q, 'N2', x2 + n2Side * 8, y2 - len2 + 2, { tp, lPal, color: tp.n, align: n2Side < 0 ? 'right' : 'left', fontSize: 10, priority: 1 });
    pushLabel(q, 'm2g', x2 + 10, y2 + len2, { tp, lPal, color: tp.mg, align: 'left', fontSize: 10, priority: 1 });

    const inContact = isExp
      ? (sim.phase === 'separated' && sim.springCompress > 0.05)
      : (sim.phase === 'impact' || (sol.e >= 0.99 && sim.tImpact > 0 && sim.tSec >= sim.tImpact && (sim.tSec - sim.tImpact) < 0.04 && (sim.x2 - sim.x1) <= 0.96));
    if (inContact) {
      const fLen = 44; // EXACT EQUAL MAGNITUDE |F12| === |F21| regardless of m1/m2!
      drawTikzStealthArrow(ctx, f1Right, yContact, f1Right - fLen, yContact, { color: tp.f, lineWidth: 2.3, originDot: true });
      drawTikzStealthArrow(ctx, f2Left, yContact, f2Left + fLen, yContact, { color: tp.f, lineWidth: 2.3, originDot: true });
      pushLabel(q, 'F21', f1Right - fLen - 6, yContact - 10, { tp, lPal, color: tp.f, align: 'right', fontSize: 10.5, weight: '700', priority: 1 });
      pushLabel(q, 'F12', f2Left + fLen + 6, yContact - 10, { tp, lPal, color: tp.f, align: 'left', fontSize: 10.5, weight: '700', priority: 1 });
    }
  }

  if (!hideHeader) {
    const hdr = isExp
      ? `Σp = ${sim.pTotal.toFixed(2)} • |v1/v2| = ${sol.speedRatio.toFixed(2)}×`
      : (compact
        ? `e = ${sol.e.toFixed(2)} • Σp = ${sim.pTotal.toFixed(1)}`
        : `e = ${sol.e.toFixed(2)} • Σp = ${sim.pTotal.toFixed(2)} kg·m/s • ΣEk = ${sol.ekBefore > 1e-6 ? ((sim.ekTotal / sol.ekBefore) * 100).toFixed(0) : 100}%`);
    pushLabel(q, hdr, rect.x + 14, rect.y + 18, { tp, lPal, align: 'left', fontSize: compact ? 10.5 : 11.5, priority: 1 });
  }

  flushQueue(ctx, q, rect, tp, lPal, compact);
}

function drawDiagramMode3A(ctx, rect, state, tp, lPal, { compact = false, hideHeader = false } = {}) {
  const sim = evaluateCollision2DAt(state.simTime3A ?? 0, {
    m1: state.m1_2d ?? 1, m2: state.m2_2d ?? 1,
    u1: state.u1_2d ?? 4.5, bRatio: state.bRatio ?? 0.55, e: state.restitution2d ?? 1
  });
  const sol = sim.solution;
  const layers = state.layers || {};
  const q = [];

  const pad = Math.max(18, rect.w * 0.06);
  const tw = rect.w - pad * 2;
  const th = Math.min(rect.h - 70, tw * 0.56);
  const tx = rect.x + pad;
  const ty = rect.y + (rect.h - th) * 0.5 + 8;
  const sc = Math.min(tw / 6.4, th / 3.6);
  const toSX = (wx) => tx + tw * 0.5 + wx * sc;
  const toSY = (wz) => ty + th * 0.5 + wz * sc;

  ctx.save();
  ctx.fillStyle = tp.tableFill;
  ctx.strokeStyle = tp.ink;
  ctx.lineWidth = 1.6;
  ctx.fillRect(tx, ty, tw, th);
  ctx.strokeRect(tx, ty, tw, th);

  ctx.strokeStyle = tp.muted;
  ctx.setLineDash([5, 4]);
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(tx + 8, toSY(0));
  ctx.lineTo(tx + tw - 8, toSY(0));
  ctx.stroke();
  ctx.setLineDash([]);
  ctx.restore();

  const maxX = 3.20 - sol.radius;
  const maxZ = 1.80 - sol.radius;
  const b1x = toSX(clamp(sim.x1, -maxX, maxX)); const b1y = toSY(clamp(sim.z1, -maxZ, maxZ));
  const b2x = toSX(clamp(sim.x2, -maxX, maxX)); const b2y = toSY(clamp(sim.z2, -maxZ, maxZ));
  const rPx = Math.max(11, sol.radius * sc);
  const ix = toSX(sim.contactX1 ?? sim.contactX);
  const iy = toSY(sim.contactZ1 ?? sim.contactZ);

  // Pre-collision dashed aim line + draggable aim handle ring
  const aimX = toSX(-1.6);
  const aimY = toSY(sol.b);
  lastDiagramAimHandle = { sx: aimX, sy: aimY };

  ctx.save();
  ctx.strokeStyle = tp.accent;
  ctx.setLineDash([4, 4]);
  ctx.lineWidth = 1.25;
  ctx.beginPath(); ctx.moveTo(toSX(-2.6), aimY); ctx.lineTo(ix, aimY); ctx.stroke();
  if (sim.phase === 'approach') {
    ctx.setLineDash([]);
    ctx.beginPath(); ctx.arc(aimX, aimY, 7.5, 0, Math.PI * 2); ctx.stroke();
  }
  ctx.restore();

  if (Math.abs(sol.b) > 0.04) {
    drawTikzDimensionLine(ctx, tx + 26, toSY(0), tx + 26, toSY(sol.b), { color: tp.muted, tick: 4.5 });
    pushLabel(q, 'b', tx + 14, (toSY(0) + toSY(sol.b)) * 0.5, { tp, lPal, tier: 'secondary', fontSize: 10.5, priority: 2 });
  }

  // Post-collision dashed trajectories + angle mark (90° right-angle or general arc!)
  if (sim.phase === 'after' && sol.speed1 > 0.05 && sol.speed2 > 0.05) {
    const u1x = sol.v1x / sol.speed1; const u1y = sol.v1z / sol.speed1;
    const u2x = sol.v2x / sol.speed2; const u2y = sol.v2z / sol.speed2;
    const rLen = Math.min(tw, th) * 0.42;
    ctx.save();
    ctx.setLineDash([5, 4]);
    ctx.lineWidth = 1.3;
    ctx.strokeStyle = tp.v;
    ctx.beginPath(); ctx.moveTo(ix, iy); ctx.lineTo(ix + u1x * rLen, iy + u1y * rLen); ctx.stroke();
    ctx.strokeStyle = tp.p;
    ctx.beginPath(); ctx.moveTo(ix, iy); ctx.lineTo(ix + u2x * rLen, iy + u2y * rLen); ctx.stroke();
    ctx.restore();

    if (sol.isRightAngle) {
      drawTikzRightAngle(ctx, ix, iy, u1x, u1y, u2x, u2y, 13, { color: tp.angle, lineWidth: 1.6 });
      pushLabel(q, '90.0°', ix + (u1x + u2x) * 32, iy + (u1y + u2y) * 32, { tp, lPal, color: tp.angle, fontSize: 11, weight: '700', priority: 1 });
    } else {
      const a1 = Math.atan2(u1y, u1x);
      const a2 = Math.atan2(u2y, u2x);
      let diff = a2 - a1;
      while (diff > Math.PI) diff -= Math.PI * 2;
      while (diff < -Math.PI) diff += Math.PI * 2;
      drawTikzAngleArc(ctx, ix, iy, 22, a1, a1 + diff, { color: tp.angle, lineWidth: 1.4, anticlockwise: diff < 0 });
      const midA = a1 + diff * 0.5;
      pushLabel(q, `${sol.sepAngleDeg.toFixed(1)}°`, ix + Math.cos(midA) * 38, iy + Math.sin(midA) * 38, { tp, lPal, color: tp.angle, fontSize: 10.5, weight: '700', priority: 1 });
    }
  }

  const drawBall = (cx, cy, fill, label) => {
    ctx.save();
    ctx.fillStyle = fill;
    ctx.strokeStyle = tp.ink;
    ctx.lineWidth = 1.7;
    ctx.beginPath(); ctx.arc(cx, cy, rPx, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
    ctx.fillStyle = tp.ink;
    ctx.beginPath(); ctx.arc(cx, cy, 2.2, 0, Math.PI * 2); ctx.fill();
    ctx.restore();
    pushLabel(q, label, cx, cy - rPx - 10, { tp, lPal, fontSize: 10.5, weight: '700', priority: 1 });
  };
  drawBall(b1x, b1y, tp.blockFill, 'm1');
  drawBall(b2x, b2y, tp.blockAltFill, 'm2');

  const push2D = (ox, oy, vx, vz, vSc, lat, color) => {
    const m = Math.hypot(vx, vz);
    if (m <= 0.08) return;
    const len = clamp(m * vSc, 14, Math.min(82, tw * 0.20));
    const ux = vx / m; const uy = vz / m;
    const sx = ox + (-uy) * lat; const sy = oy + ux * lat;
    drawTikzStealthArrow(ctx, sx, sy, sx + ux * len, sy + uy * len, { color, lineWidth: 1.9, originDot: true });
  };
  if (layers.showVelocityVec !== false) {
    push2D(b1x, b1y, sim.v1x, sim.v1z, 13, -4.5, tp.v);
    push2D(b2x, b2y, sim.v2x, sim.v2z, 13, -4.5, tp.v);
  }
  if (layers.showMomentumVec !== false) {
    push2D(b1x, b1y, sim.v1x * sol.m1, sim.v1z * sol.m1, 10, 4.5, tp.p);
    push2D(b2x, b2y, sim.v2x * sol.m2, sim.v2z * sol.m2, 10, 4.5, tp.p);
  }

  // Top-View FBD: ⊙ N & ⊗ mg + line-of-centers F12/F21 strictly >= tImpact!
  if (state.showFBD) {
    const px = tx + 32;
    const py = ty + 20;
    drawTikzPlaneSymbol(ctx, px, py, 'out', { r: 5.5, color: tp.n, fillBg: tp.halo });
    drawTikzPlaneSymbol(ctx, px + 26, py, 'in', { r: 5.5, color: tp.mg, fillBg: tp.halo });
    pushLabel(q, 'N', px, py + 13, { tp, lPal, color: tp.n, fontSize: 9.5, weight: '700', priority: 1 });
    pushLabel(q, 'mg', px + 26, py + 13, { tp, lPal, color: tp.mg, fontSize: 9.5, weight: '700', priority: 1 });
    pushLabel(q, 'มุมมองด้านบน (สมดุลแนวดิ่ง)', tx + 76, py + 1, { tp, lPal, align: 'left', tier: 'secondary', fontSize: 9.5, priority: 2 });

    if (sim.tImpact > 0 && sim.tSec >= sim.tImpact && (sim.tSec - sim.tImpact) < 0.045) {
      const cx = toSX(sim.contactX); const cy = toSY(sim.contactZ);
      drawTikzStealthArrow(ctx, cx, cy, cx - sol.nx * 44, cy - sol.nz * 44, { color: tp.f, lineWidth: 2.3, originDot: true });
      drawTikzStealthArrow(ctx, cx, cy, cx + sol.nx * 44, cy + sol.nz * 44, { color: tp.f, lineWidth: 2.3, originDot: true });
      pushLabel(q, 'F21', cx - sol.nx * 54, cy - sol.nz * 54, { tp, lPal, color: tp.f, fontSize: 10.5, weight: '700', priority: 1 });
      pushLabel(q, 'F12', cx + sol.nx * 54, cy + sol.nz * 54, { tp, lPal, color: tp.f, fontSize: 10.5, weight: '700', priority: 1 });
    }
  }

  if (!hideHeader) {
    const isHeadOnStop = Math.abs(sol.bRatio) <= 0.03 && sol.speed1 <= 1e-4;
    const hdrAngle = sol.isRightAngle ? 'มุมฉาก 90.0°' : (isHeadOnStop ? 'ชนตรง (v1 = 0 ไม่นิยามมุม)' : `มุม ${sol.sepAngleDeg.toFixed(1)}°`);
    pushLabel(q, `${hdrAngle} • b/(2R) = ${sol.bRatio.toFixed(2)} • e = ${sol.e.toFixed(2)}`,
      rect.x + 14, rect.y + 18, { tp, lPal, align: 'left', color: sol.isRightAngle ? tp.angle : tp.ink, fontSize: compact ? 10.5 : 11.5, priority: 1 });
  }

  flushQueue(ctx, q, rect, tp, lPal, compact);
}

function drawDiagramMode3B(ctx, rect, state, tp, lPal, { compact = false, hideHeader = false } = {}) {
  const sim = evaluateNewtonsCradleAt(state.simTime3B ?? 0, {
    totalBalls: 5, liftCount: state.cradleLift ?? 2, releaseAngleDeg: 32, ropeLengthM: 1.0, ballMassKg: 0.25, mode: state.cradleMode || 'real', g: state.g
  });
  const sol = sim.solution;
  const layers = state.layers || {};
  const q = [];

  const ceilY = rect.y + Math.max(48, rect.h * 0.20);
  const ropePx = clamp(Math.min(rect.h * 0.46, rect.w * 0.34), 72, 180);
  const ballR = clamp(Math.min(rect.w / 24, ropePx * 0.14), 10, 20);
  const centerX = rect.x + rect.w * 0.5;
  const beamW = Math.min(rect.w * 0.72, ballR * 14);

  drawTikzHatchedSurface(ctx, centerX - beamW * 0.5, ceilY, centerX + beamW * 0.5, ceilY, {
    side: 'above', color: tp.ink, hatchColor: tp.hatch, depth: 10, spacing: 8
  });

  const balls = [];
  for (let i = 0; i < 5; i += 1) {
    const px = centerX + (i - 2) * (ballR * 2 + 1);
    const ang = sim.angles[i] || 0;
    const bx = px + Math.sin(ang) * ropePx;
    const by = ceilY + Math.cos(ang) * ropePx;
    ctx.save();
    ctx.strokeStyle = tp.muted;
    ctx.lineWidth = 1.3;
    ctx.beginPath(); ctx.moveTo(px, ceilY); ctx.lineTo(bx, by); ctx.stroke();
    ctx.fillStyle = tp.blockFill;
    ctx.strokeStyle = tp.ink;
    ctx.lineWidth = 1.6;
    ctx.beginPath(); ctx.arc(bx, by, ballR, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
    ctx.restore();
    balls.push({ px, bx, by, ang, vel: sim.vels[i] || 0 });
  }

  // Tangent velocity vectors matching 3D view
  if (layers.showVelocityVec !== false) {
    for (const b of balls) {
      if (Math.abs(b.vel) > 0.12) {
        const len = clamp(Math.abs(b.vel) * 16, 14, 58);
        const dir = b.vel >= 0 ? 1 : -1;
        const vx = dir * Math.cos(b.ang);
        const vy = -dir * Math.sin(b.ang);
        drawTikzStealthArrow(ctx, b.bx, b.by + ballR + 8, b.bx + vx * len, b.by + ballR + 8 + vy * len, {
          color: tp.v, lineWidth: 1.9, originDot: true
        });
      }
    }
  }

  // Exact centripetal tension FBD on outermost active ball (clamped strictly below ceiling!)
  if (state.showFBD) {
    const idx = sim.activeSide === 'right' ? 4 : 0;
    const b = balls[idx];
    const mg = sol.ballMassKg * sol.g;
    const T = mg * Math.cos(b.ang) + (sol.ballMassKg * b.vel * b.vel) / sol.ropeLengthM;
    const maxLen = Math.max(24, ropePx - 12);
    const nScale = Math.min(44 / Math.max(0.1, mg), maxLen / Math.max(0.1, Math.max(T, mg)));
    const tx = -Math.sin(b.ang); const ty = -Math.cos(b.ang);
    const outSign = idx === 4 ? 1 : -1;
    drawTikzStealthArrow(ctx, b.bx, b.by, b.bx + tx * T * nScale, b.by + ty * T * nScale, { color: tp.t, lineWidth: 2.1, originDot: true });
    drawTikzStealthArrow(ctx, b.bx, b.by, b.bx, b.by + mg * nScale, { color: tp.mg, lineWidth: 2.0 });
    pushLabel(q, 'T', b.bx + tx * T * nScale + outSign * 14, b.by + ty * T * nScale, {
      tp, lPal, color: tp.t, align: outSign > 0 ? 'left' : 'right', fontSize: 11, weight: '700', priority: 1
    });
    pushLabel(q, 'mg', b.bx + outSign * 14, b.by + mg * nScale, {
      tp, lPal, color: tp.mg, align: outSign > 0 ? 'left' : 'right', fontSize: 11, weight: '700', priority: 1
    });
  }

  if (!hideHeader) {
    pushLabel(q, `ง้าง ${sol.liftCount} ออก ${sol.outCount} • ΣEk = ${sol.ekRatioPct.toFixed(0)}%${sol.violatesEnergy ? ' (ผิดกฎพลังงาน!)' : ''}`,
      rect.x + 14, rect.y + 18, { tp, lPal, align: 'left', color: sol.violatesEnergy ? tp.mg : tp.ink, fontSize: compact ? 10.5 : 11.5, priority: 1 });
  }

  flushQueue(ctx, q, rect, tp, lPal, compact);
}

function drawDiagramMode4(ctx, rect, state, tp, lPal, { compact = false, hideHeader = false } = {}) {
  const sim = evaluateBallisticAt(state.simTime4 ?? 0, {
    bulletMassKg: (state.bulletMassG ?? 20) / 1000,
    blockMassKg: state.blockMassKg ?? 1.98,
    bulletSpeedMs: state.bulletSpeedMs ?? 300,
    ropeLengthM: state.pendulumLenM ?? 1.5,
    g: state.g
  });
  const sol = sim.solution;
  const layers = state.layers || {};
  const q = [];

  const ceilY = rect.y + Math.max(46, rect.h * 0.16);
  const pivotX = rect.x + rect.w * 0.50;
  const ropePx = clamp(sol.ropeLengthM * Math.min(rect.h * 0.28, 105), 76, rect.h * 0.50);
  const blockW = clamp(rect.w * 0.09, 34, 52);
  const blockH = blockW * 0.72;
  const ang = sim.angleRad || 0;
  const bx = pivotX + Math.sin(ang) * ropePx;
  const by = ceilY + Math.cos(ang) * ropePx;
  const restY = ceilY + ropePx;

  drawTikzHatchedSurface(ctx, pivotX - 74, ceilY, pivotX + 74, ceilY, {
    side: 'above', color: tp.ink, hatchColor: tp.hatch, depth: 10, spacing: 8
  });

  ctx.save();
  ctx.strokeStyle = tp.muted;
  ctx.setLineDash([4, 4]);
  ctx.lineWidth = 1.1;
  ctx.beginPath(); ctx.moveTo(pivotX, ceilY); ctx.lineTo(pivotX, restY); ctx.stroke();
  ctx.strokeRect(pivotX - blockW * 0.5, restY - blockH * 0.5, blockW, blockH);
  ctx.restore();

  ctx.save();
  ctx.strokeStyle = tp.ink;
  ctx.lineWidth = 1.6;
  ctx.beginPath(); ctx.moveTo(pivotX, ceilY); ctx.lineTo(bx, by); ctx.stroke();
  ctx.restore();
  pushLabel(q, 'L', pivotX + Math.sin(ang) * ropePx * 0.30 - 12, ceilY + Math.cos(ang) * ropePx * 0.30, {
    tp, lPal, tier: 'secondary', fontSize: 11, priority: 2
  });
  if (Math.abs(ang) > 0.05) {
    drawTikzAngleArc(ctx, pivotX, ceilY, Math.min(34, ropePx * 0.28), Math.PI * 0.5 - Math.max(0, ang), Math.PI * 0.5 - Math.min(0, ang), { color: tp.angle });
    pushLabel(q, 'θ', pivotX + Math.sin(ang * 0.5) * 44, ceilY + Math.cos(ang * 0.5) * 44, {
      tp, lPal, color: tp.angle, fontSize: 10.5, priority: 1
    });
  }

  // Height h dimension line with >= 86px safe margin (flips left if bx nears right edge!)
  if (sim.heightM > 0.01) {
    const rightSpace = (rect.x + rect.w) - (Math.max(pivotX, bx) + blockW * 0.6);
    const putLeft = rightSpace < 92;
    const dimX = putLeft
      ? Math.max(rect.x + 86, Math.min(pivotX, bx) - blockW * 0.9 - 22)
      : Math.min(rect.x + rect.w - 88, Math.max(pivotX, bx) + blockW * 0.9 + 22);
    ctx.save();
    ctx.strokeStyle = tp.p;
    ctx.setLineDash([3, 3]);
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(bx, by); ctx.lineTo(dimX + (putLeft ? -6 : 6), by);
    ctx.moveTo(pivotX + (putLeft ? -blockW * 0.5 : blockW * 0.5), restY); ctx.lineTo(dimX + (putLeft ? -6 : 6), restY);
    ctx.stroke();
    ctx.restore();
    drawTikzDimensionLine(ctx, dimX, by, dimX, restY, { color: tp.p, tick: 5 });
    pushLabel(q, `h = ${(sim.heightM * 100).toFixed(1)} cm`, dimX + (putLeft ? -8 : 8), (by + restY) * 0.5, {
      tp, lPal, color: tp.p, align: putLeft ? 'right' : 'left', fontSize: 10.5, priority: 1
    });
  }

  ctx.save();
  ctx.translate(bx, by);
  ctx.rotate(-ang);
  drawTikzMassBlock(ctx, 0, 0, blockW, blockH, { fill: tp.woodFill, stroke: tp.ink, lineWidth: 1.7 });
  ctx.restore();
  pushLabel(q, sim.embedded ? 'm+M' : 'M', state.showFBD ? bx - blockW * 0.28 : bx, by + 1, {
    tp, lPal, fontSize: 10.5, weight: '700', priority: 1
  });

  if (!sim.embedded) {
    const frac = clamp(1 + sim.bulletRelX / 2.2, 0, 1);
    const startX = rect.x + Math.max(26, rect.w * 0.12);
    const hitX = pivotX - blockW * 0.5 - 10;
    const bullX = startX + (hitX - startX) * frac;
    ctx.save();
    ctx.fillStyle = tp.ek;
    ctx.strokeStyle = tp.ink;
    ctx.lineWidth = 1.4;
    ctx.fillRect(bullX - 8, restY - 4, 16, 8);
    ctx.strokeRect(bullX - 8, restY - 4, 16, 8);
    ctx.restore();
    if (layers.showVelocityVec !== false) {
      drawTikzStealthArrow(ctx, bullX + 8, restY - 12, Math.min(hitX, bullX + 54), restY - 12, { color: tp.v, lineWidth: 2.0, originDot: true });
      pushLabel(q, `u = ${sol.bulletSpeedMs.toFixed(0)} m/s`, bullX, restY - 24, { tp, lPal, color: tp.v, fontSize: 10.5, priority: 1 });
    }
    if (layers.showMomentumVec !== false && Math.abs(sim.pNow) > 0.05) {
      const pLen = clamp(Math.abs(sim.pNow) * 7.5, 16, Math.min(62, Math.max(18, hitX - bullX)));
      drawTikzStealthArrow(ctx, bullX + 8, restY - 36, Math.min(hitX, bullX + 8 + pLen), restY - 36, { color: tp.p, lineWidth: 2.0, originDot: true });
      pushLabel(q, `p = ${sim.pNow.toFixed(2)}`, bullX, restY - 48, { tp, lPal, color: tp.p, fontSize: 10, priority: 2 });
    }
  } else {
    if (layers.showVelocityVec !== false && Math.abs(sim.vBlock) > 0.08) {
      const sign = sim.vBlock >= 0 ? 1 : -1;
      const vx = sign * Math.cos(ang);
      const vy = -sign * Math.sin(ang);
      const vLen = clamp(Math.abs(sim.vBlock) * 14, 18, 66);
      drawTikzStealthArrow(ctx, bx, by, bx + vx * vLen, by + vy * vLen, { color: tp.v, lineWidth: 2.0, originDot: true });
      pushLabel(q, 'V', bx + vx * (vLen + 10), by + vy * (vLen + 10), { tp, lPal, color: tp.v, fontSize: 11, weight: '700', priority: 1 });
    }
    if (layers.showMomentumVec !== false && Math.abs(sim.pNow) > 0.08) {
      const sign = sim.pNow >= 0 ? 1 : -1;
      const vx = sign * Math.cos(ang);
      const vy = -sign * Math.sin(ang);
      const pLen = clamp(Math.abs(sim.pNow) * 7.5, 18, 68);
      const pOffX = Math.sin(ang) * 16;
      const pOffY = Math.cos(ang) * 16;
      drawTikzStealthArrow(ctx, bx + pOffX, by + pOffY, bx + pOffX + vx * pLen, by + pOffY + vy * pLen, { color: tp.p, lineWidth: 2.0, originDot: true });
      pushLabel(q, 'p', bx + pOffX + vx * (pLen + 10), by + pOffY + vy * (pLen + 10), { tp, lPal, color: tp.p, fontSize: 10.5, weight: '700', priority: 2 });
    }
  }

  // Exact centripetal tension FBD clamped strictly below pivot!
  if (state.showFBD) {
    const mTot = sim.embedded ? sol.totalMassKg : sol.blockMassKg;
    const mLbl = sim.embedded ? '(m+M)g' : 'Mg';
    const mg = mTot * sol.g;
    const vNow = sim.embedded ? sim.vBlock : 0;
    const T = mg * Math.cos(ang) + (mTot * vNow * vNow) / sol.ropeLengthM;
    const maxLen = Math.max(26, ropePx - 12);
    const nScale = Math.min(50 / Math.max(0.5, mg), maxLen / Math.max(0.5, Math.max(T, mg)));
    const tx = -Math.sin(ang); const ty = -Math.cos(ang);
    const sgn = ang >= 0 ? 1 : -1;
    drawTikzStealthArrow(ctx, bx, by, bx + tx * T * nScale, by + ty * T * nScale, { color: tp.t, lineWidth: 2.1, originDot: true });
    drawTikzStealthArrow(ctx, bx, by, bx, by + mg * nScale, { color: tp.mg, lineWidth: 2.0 });
    pushLabel(q, 'T', bx + tx * T * nScale + 12 * sgn, by + ty * T * nScale, {
      tp, lPal, color: tp.t, align: sgn > 0 ? 'left' : 'right', fontSize: 11, weight: '700', priority: 1
    });
    pushLabel(q, mLbl, bx + 20 * sgn, by + mg * nScale, {
      tp, lPal, color: tp.mg, align: sgn > 0 ? 'left' : 'right', fontSize: 10.5, weight: '700', priority: 1
    });

    if (Math.abs(ang) > 0.06) {
      const cosL = mg * Math.cos(ang) * nScale;
      const sinL = mg * Math.sin(ang) * nScale;
      drawTikzStealthArrow(ctx, bx, by, bx + Math.sin(ang) * cosL, by + Math.cos(ang) * cosL, { color: tp.mg, dashed: true, lineWidth: 1.4 });
      drawTikzStealthArrow(ctx, bx, by, bx - Math.cos(ang) * sinL, by + Math.sin(ang) * sinL, { color: tp.mg, dashed: true, lineWidth: 1.4 });
      pushLabel(q, `${mLbl} cosθ`, bx + Math.sin(ang) * cosL + 18 * sgn, by + Math.cos(ang) * cosL + 6, {
        tp, lPal, color: tp.mg, align: sgn > 0 ? 'left' : 'right', fontSize: 9, priority: 2
      });
      pushLabel(q, `${mLbl} sinθ`, bx - Math.cos(ang) * sinL - 18 * sgn, by + Math.sin(ang) * sinL + 6, {
        tp, lPal, color: tp.mg, align: sgn > 0 ? 'right' : 'left', fontSize: 9, priority: 2
      });
    }
  }

  if (!hideHeader) {
    const note = sol.exceedsHorizontal
      ? 'เชือกเริ่มหย่อน (h > L, θ > 90°)'
      : `hmax = ${(sol.maxHeightM * 100).toFixed(1)} cm • V = ${sol.vAfterEmbed.toFixed(2)} m/s`;
    pushLabel(q, note, rect.x + 14, rect.y + 18, { tp, lPal, align: 'left', color: sol.exceedsHorizontal ? tp.ek : tp.ink, fontSize: compact ? 10.5 : 11.5, priority: 1 });
  }

  flushQueue(ctx, q, rect, tp, lPal, compact);
}

export function renderModeDiagram2D(ctx, rect, state, { isDark = true, transparentBg = false, printWhite = false, compact = false, hideBottomPanel = false, hideHeader = false, setScrubber = null } = {}) {
  lastDiagramAimHandle = null;
  const tp = getTikzPalette(isDark, { transparentBg, printWhite });
  const lPal = getCleanLabelColors(tp.isDark);
  const effHideHeader = printWhite ? true : hideHeader;

  ctx.save();
  ctx.beginPath();
  ctx.rect(rect.x, rect.y, rect.w, rect.h);
  ctx.clip();

  if (printWhite) {
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(rect.x, rect.y, rect.w, rect.h);
  } else if (!transparentBg) {
    ctx.fillStyle = tp.bg;
    ctx.fillRect(rect.x, rect.y, rect.w, rect.h);
  }

  const mode = state.activeMode || 'mode1';
  if (mode === 'mode1') drawDiagramMode1(ctx, rect, state, tp, lPal, { compact, hideBottomPanel, hideHeader: effHideHeader, setScrubber });
  else if (mode === 'mode2') drawDiagramMode2(ctx, rect, state, tp, lPal, { compact, hideHeader: effHideHeader });
  else if (mode === 'mode3' && state.mode3SubView === '3B') drawDiagramMode3B(ctx, rect, state, tp, lPal, { compact, hideHeader: effHideHeader });
  else if (mode === 'mode3') drawDiagramMode3A(ctx, rect, state, tp, lPal, { compact, hideHeader: effHideHeader });
  else drawDiagramMode4(ctx, rect, state, tp, lPal, { compact, hideHeader: effHideHeader });

  ctx.restore();
}
