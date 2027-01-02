import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

import {
  WALL_PRESETS,
  computeImpulseSummary,
  evaluateImpulseForceAt,
  evaluateImpulseTimeline,
  sampleForceCurve
} from '../js/core/physics-impulse.js';
import {
  PRESETS_1D,
  solveCollision1D,
  evaluateAirTrackAt,
  solveExplosion1D,
  evaluateExplosionAt
} from '../js/core/physics-collision1d.js';
import {
  solveCollision2D,
  evaluateCollision2DAt,
  solveNewtonsCradle,
  evaluateNewtonsCradleAt
} from '../js/core/physics-collision2d.js';
import {
  solveBallisticPendulum,
  evaluateBallisticAt
} from '../js/core/physics-ballistic.js';
import { QUICK_SCENARIOS, computeDynamicMechanismSummary, MC_BRIDGE_SCHEMA } from '../js/core/scenarios.js';
import { LAB_MISSIONS, GLOSSARY_TERMS, canUnlockMissionSolve, evaluateMission } from '../js/core/missions.js';
import { tokenizeCanvasMath, renderOfflineTexToHtml, renderOfflineMixedHtml } from '../js/core/math-render.js';
import { renderMode1Impulse } from '../js/render/mode1-impulse.js';
import { renderMode2Collision1D } from '../js/render/mode2-collision1d.js';
import { renderMode3Collision2D } from '../js/render/mode3-collision2d.js';
import { renderMode4Ballistic } from '../js/render/mode4-ballistic.js';
import { computeBallisticLaserEndX } from '../js/render/pbr-lab-engine.js';
import { renderConservationBarsOnCanvas, renderMiniChart } from '../js/render/mini-chart.js';
import { renderModeDiagram2D } from '../js/render/diagram-2d.js';
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const tikzModUrl = fs.existsSync(path.join(ROOT, 'share', 'realworld', 'tikz-diagram-core.js'))
  ? new URL('../share/realworld/tikz-diagram-core.js', import.meta.url).href
  : new URL('../share/realworld/tikz-diagram-core.js', import.meta.url).href;
const {
  getTikzPalette,
  drawTikzHatchedSurface,
  drawTikzStealthArrow,
  drawTikzCoilSpring,
  drawTikzMassBlock,
  drawTikzDimensionLine,
  drawTikzAngleArc,
  drawTikzRightAngle,
  drawTikzPlaneSymbol
} = await import(tikzModUrl);

function makeMockCtx() {
  const counts = { roundRect: 0, fillText: 0, strokeText: 0 };
  const noop = () => {};
  const grad = () => ({ addColorStop: noop });
  return new Proxy(
    {
      counts,
      roundRect() { counts.roundRect += 1; },
      fillText() { counts.fillText += 1; },
      strokeText() { counts.strokeText += 1; },
      measureText(txt) { return { width: String(txt || '').length * 6.5 }; },
      createLinearGradient: grad,
      createRadialGradient: grad
    },
    {
      get(target, prop) { return prop in target ? target[prop] : noop; },
      set(target, prop, value) { target[prop] = value; return true; }
    }
  );
}

test('Mode 1: Impulse, F_max = 2*F_avg, exact sin^2 integral = |Δp| & crumple safety', () => {
  const conc = computeImpulseSummary({ massKg: 1000, uMs: 15, restitution: 0.15, deltaTSec: WALL_PRESETS.concrete.deltaTSec });
  const crum = computeImpulseSummary({ massKg: 1000, uMs: 15, restitution: 0.15, deltaTSec: WALL_PRESETS.crumple.deltaTSec });

  // Exact same impulse magnitude Δp regardless of Δt
  assert.ok(Math.abs(conc.impulseMag - crum.impulseMag) < 1e-6);
  assert.ok(Math.abs(conc.fMaxMag - 2 * conc.fAvgMag) < 1e-6);
  assert.equal(conc.isDangerous, true);
  assert.equal(crum.isDangerous, false);

  // Integral ∫_0^Δt F(t) dt == |Δp|
  const endEval = evaluateImpulseForceAt(conc.deltaTSec, { massKg: 1000, uMs: 15, restitution: 0.15, deltaTSec: conc.deltaTSec });
  assert.ok(Math.abs(endEval.integralJ - conc.impulseMag) < 1e-3);

  const curve = sampleForceCurve({ massKg: 1000, uMs: 15, restitution: 0.15, deltaTSec: 0.28 }, 200);
  assert.ok(Math.abs(curve.trapezoidalArea - curve.impulseMag) / curve.impulseMag < 0.005);

  const tl = evaluateImpulseTimeline(0.39, { wallType: 'concrete', massKg: 1000, uMs: 15, restitution: 0.15, deltaTSec: 0.04 });
  assert.equal(tl.phase, 'impact');

  // Visual rebound speed must match restitution e exactly (e=1 -> 1.0x, e=0.5 -> 0.5x)
  const eps = 0.01;
  const p1a = evaluateImpulseTimeline(0.10, { wallType: 'concrete', restitution: 1.0, deltaTSec: 0.04 });
  const p1b = evaluateImpulseTimeline(0.10 + eps, { wallType: 'concrete', restitution: 1.0, deltaTSec: 0.04 });
  const vInVis = Math.abs(p1b.cartOffsetM - p1a.cartOffsetM) / eps;

  const p2a = evaluateImpulseTimeline(p1a.tEndImpact + 0.05, { wallType: 'concrete', restitution: 1.0, deltaTSec: 0.04 });
  const p2b = evaluateImpulseTimeline(p1a.tEndImpact + 0.05 + eps, { wallType: 'concrete', restitution: 1.0, deltaTSec: 0.04 });
  const vOut1 = Math.abs(p2b.cartOffsetM - p2a.cartOffsetM) / eps;
  assert.ok(Math.abs(vOut1 / vInVis - 1.0) < 0.01, `Expected e=1 visual speed ratio 1.0, got ${vOut1 / vInVis}`);

  const p3a = evaluateImpulseTimeline(p1a.tEndImpact + 0.05, { wallType: 'concrete', restitution: 0.5, deltaTSec: 0.04 });
  const p3b = evaluateImpulseTimeline(p1a.tEndImpact + 0.05 + eps, { wallType: 'concrete', restitution: 0.5, deltaTSec: 0.04 });
  const vOut05 = Math.abs(p3b.cartOffsetM - p3a.cartOffsetM) / eps;
  assert.ok(Math.abs(vOut05 / vInVis - 0.5) < 0.01, `Expected e=0.5 visual speed ratio 0.5, got ${vOut05 / vInVis}`);
});

test('Mode 2: 1D elastic/inelastic collisions, exact energy loss & spring explosion', () => {
  const eq = solveCollision1D(PRESETS_1D['equal-elastic']);
  assert.ok(Math.abs(eq.v1) < 1e-9);
  assert.ok(Math.abs(eq.v2 - 4) < 1e-9);
  assert.ok(Math.abs(eq.pBefore - eq.pAfter) < 1e-9);
  assert.ok(Math.abs(eq.ekLoss) < 1e-9);

  const hl = solveCollision1D(PRESETS_1D['heavy-hits-light']);
  assert.ok(hl.v2 > 1.8 * hl.u1 && hl.v2 < 2.0 * hl.u1);

  const st = solveCollision1D(PRESETS_1D['sticky-inelastic']);
  assert.ok(Math.abs(st.v1 - st.v2) < 1e-9);
  assert.ok(Math.abs(st.ekLoss - st.ekLossAnalytical) < 1e-9);
  assert.ok(Math.abs(st.pBefore - st.pAfter) < 1e-9);

  // Air track momentum conserved strictly at every instant including mid-impact (before hitting track end-stop)
  for (const t of [0.2, 0.9, 1.4, 1.45, 1.5, 1.8]) {
    const ev = evaluateAirTrackAt(t, { m1: 3, m2: 2, u1: 5, u2: 0, e: 0.6 });
    assert.ok(Math.abs(ev.pTotal - 15) < 1e-6, `Momentum drifted at t=${t}`);
  }

  // Air track elastic collision (e = 1.0) separates instantaneously with zero sticky clinging!
  const scaleEq = 1.8 / 4.0;
  const tImpactEq = 2.4 / (4.0 * scaleEq);
  const justAfter = evaluateAirTrackAt(tImpactEq + 0.005, PRESETS_1D['equal-elastic']);
  assert.equal(justAfter.phase, 'after');
  assert.ok(Math.abs(justAfter.v1) < 1e-6);
  assert.ok(Math.abs(justAfter.v2 - 4.0) < 1e-6);
  assert.ok(justAfter.x2 - justAfter.x1 >= 0.84);

  // Explosion: p1 + p2 === 0 and total Ek === springEnergyJ
  const exp = solveExplosion1D({ m1: 2, m2: 6, springEnergyJ: 24 });
  assert.ok(Math.abs(exp.pTotal) < 1e-9);
  assert.ok(Math.abs(exp.ekTotal - 24) < 1e-9);
  assert.ok(Math.abs(exp.speedRatio - 3) < 1e-9);
  const expEv = evaluateExplosionAt(1.5, { m1: 2, m2: 6, springEnergyJ: 24 });
  assert.ok(Math.abs(expEv.pTotal) < 1e-9);
});

test('Mode 3: 2D exact 90° theorem & Newton Cradle 200% energy violation', () => {
  for (const br of [-0.7, -0.3, 0.25, 0.55, 0.85]) {
    const sol = solveCollision2D({ m1: 1.5, m2: 1.5, u1: 5, bRatio: br, e: 1.0 });
    assert.ok(Math.abs(sol.dotV) < 1e-6, `dotV not zero for bRatio=${br}`);
    assert.ok(Math.abs(sol.sepAngleDeg - 90) < 0.05);
    assert.equal(sol.isRightAngle, true);
    assert.ok(Math.abs(sol.pBeforeX - sol.pAfterX) < 1e-6);
    assert.ok(Math.abs(sol.pAfterZ) < 1e-6);
  }
  const ev2d = evaluateCollision2DAt(1.8, { m1: 1, m2: 1, u1: 4.5, bRatio: 0.5, e: 1.0 });
  assert.equal(ev2d.phase, 'after');

  const real = solveNewtonsCradle({ liftCount: 2, mode: 'real' });
  assert.equal(real.outCount, 2);
  assert.ok(Math.abs(real.ekRatioPct - 100) < 1e-6);
  assert.equal(real.violatesEnergy, false);

  const wrong = solveNewtonsCradle({ liftCount: 2, mode: 'hypothetical-wrong' });
  assert.equal(wrong.outCount, 1);
  assert.ok(Math.abs(wrong.pIn - wrong.pOut) < 1e-6); // momentum conserved!
  assert.ok(Math.abs(wrong.ekRatioPct - 200) < 1e-6); // Ek doubled!
  assert.equal(wrong.violatesEnergy, true);

  const evCradle = evaluateNewtonsCradleAt(0.35, { liftCount: 2, mode: 'real' });
  assert.equal(evCradle.angles.length, 5);
});

test('Mode 4: Ballistic pendulum 2-stage conservation & speed reconstruction', () => {
  const sol = solveBallisticPendulum({ bulletMassKg: 0.02, blockMassKg: 1.98, bulletSpeedMs: 300, ropeLengthM: 1.5 });
  assert.ok(Math.abs(sol.vAfterEmbed - 3.0) < 1e-9);
  assert.ok(Math.abs(sol.ekLossFraction - 0.99) < 1e-9);
  assert.ok(Math.abs(sol.reconstructedBulletSpeed - 300) < 1e-6);

  const midSwing = evaluateBallisticAt(1.0, { bulletMassKg: 0.02, blockMassKg: 1.98, bulletSpeedMs: 300, ropeLengthM: 1.5 });
  assert.equal(midSwing.phase, 'swing');
  assert.ok(Math.abs((midSwing.ekNow + midSwing.epNow) - sol.ekAfterEmbed) < 1e-4);

  // Smooth harmonic swing MUST reach negative angle on second half of period (no invisible wall bounce!)
  const omega = Math.sqrt(sol.g / 1.5);
  const tNeg = 0.72 + (1.5 * Math.PI) / omega;
  const negSwing = evaluateBallisticAt(tNeg, { bulletMassKg: 0.02, blockMassKg: 1.98, bulletSpeedMs: 300, ropeLengthM: 1.5 });
  assert.ok(negSwing.angleRad < -0.1, `Expected negative pendulum angle, got ${negSwing.angleRad}`);
  assert.ok(Math.abs((negSwing.ekNow + negSwing.epNow) - sol.ekAfterEmbed) < 1e-4);

  // 1D air track end-stop non-interpenetration for heavy-hits-light at late time
  const late = evaluateAirTrackAt(4.5, PRESETS_1D['heavy-hits-light']);
  assert.ok(late.x2 - late.x1 >= 0.86, `Gliders interpenetrated: x1=${late.x1}, x2=${late.x2}`);
});

test('Missions (8) solve cleanly & Scenarios (10) return valid summaries', () => {
  assert.equal(LAB_MISSIONS.length, 8);
  for (const m of LAB_MISSIONS) {
    const ev = evaluateMission(m.id, m.solvePatch);
    assert.ok(ev && ev.completed, `Mission ${m.id} must pass with solvePatch`);
  }
  assert.equal(QUICK_SCENARIOS.length, 10);
  for (const sc of QUICK_SCENARIOS) {
    const sum = computeDynamicMechanismSummary(sc.patch);
    assert.ok(sum.titleTh.length > 0 && sum.bodyTh.length > 0);
  }
});

test('Smoke render all 8 sub-views with ZERO roundRect pill boxes on Canvas', () => {
  const cases = [
    { activeMode: 'mode1', mode1SubView: '1A', wallType: 'concrete' },
    { activeMode: 'mode1', mode1SubView: '1B', wallType: 'crumple' },
    { activeMode: 'mode2', mode2SubView: '2A', m1: 2, m2: 2, u1: 4, u2: 0, restitution1d: 1 },
    { activeMode: 'mode2', mode2SubView: '2B', expM1: 2, expM2: 6, springEnergyJ: 24 },
    { activeMode: 'mode3', mode3SubView: '3A', m1_2d: 1, m2_2d: 1, u1_2d: 4.5, bRatio: 0.55, restitution2d: 1 },
    { activeMode: 'mode3', mode3SubView: '3B', cradleLift: 2, cradleMode: 'hypothetical-wrong' },
    { activeMode: 'mode4', mode4SubView: '4A', bulletMassG: 20, blockMassKg: 1.98, bulletSpeedMs: 300 },
    { activeMode: 'mode4', mode4SubView: '4B', bulletMassG: 20, blockMassKg: 1.98, bulletSpeedMs: 360 }
  ];
  for (const st of cases) {
    const ctx = makeMockCtx();
    const rect = { x: 0, y: 50, w: 800, h: 520 };
    if (st.activeMode === 'mode1') renderMode1Impulse(ctx, rect, st, {}, { isDark: true });
    else if (st.activeMode === 'mode2') renderMode2Collision1D(ctx, rect, st, {}, { isDark: true });
    else if (st.activeMode === 'mode3') renderMode3Collision2D(ctx, rect, st, {}, { isDark: true });
    else renderMode4Ballistic(ctx, rect, st, {}, { isDark: true });
    assert.equal(ctx.counts.roundRect, 0, `roundRect detected in ${st.activeMode}`);
  }
});

test('Hygiene: Zero Emoji, Night-Vision Policy, PMREMGenerator, matchMedia Split guard & SW precache', () => {
  const emojiRe = /\p{Extended_Pictographic}/gu;
  const walk = (dir) => fs.readdirSync(dir, { withFileTypes: true }).flatMap((d) => {
    if (d.name === '.git' || d.name === 'node_modules') return [];
    const p = path.join(dir, d.name);
    if (d.isDirectory()) return walk(p);
    return /\.(html|css|js|mjs|webmanifest)$/.test(d.name) ? [p] : [];
  });
  for (const f of walk(ROOT)) {
    const src = fs.readFileSync(f, 'utf8');
    const hits = src.match(emojiRe);
    assert.equal(hits, null, `Emoji found in ${path.relative(ROOT, f)}: ${hits}`);
  }

  const html = fs.readFileSync(path.join(ROOT, 'index.html'), 'utf8');
  assert.match(html, /id="nightVisionBtn"[^>]*hidden[^>]*data-disable-night-vision="true"/);
  assert.match(html, /data-sim-category="physics"/);

  const shellCssPath = fs.existsSync(path.join(ROOT, 'share', 'physics-lab-shell.css'))
    ? path.join(ROOT, 'share', 'physics-lab-shell.css')
    : path.resolve(ROOT, '..', '..', 'share', 'physics-lab-shell.css');
  const css = fs.readFileSync(shellCssPath, 'utf8');
  assert.match(css, /\.pl-canvas[\s\S]*?touch-action:\s*none;/);

  const pbr = fs.readFileSync(path.join(ROOT, 'js/render/pbr-lab-engine.js'), 'utf8');
  assert.match(pbr, /physics-lab-core\.js/);
  assert.match(pbr, /compositeRetinaWebGL/);
  assert.match(pbr, /velcro1/);
  assert.match(pbr, /rubberDamper/);
  assert.match(pbr, /midCoil/);

  const corePath = fs.existsSync(path.join(ROOT, 'share', 'realworld', 'physics-lab-core.js'))
    ? path.join(ROOT, 'share', 'realworld', 'physics-lab-core.js')
    : path.resolve(ROOT, '..', '..', 'share', 'realworld', 'physics-lab-core.js');
  const core = fs.readFileSync(corePath, 'utf8');
  assert.match(core, /ACESFilmicToneMapping/);
  assert.match(core, /PCFSoftShadowMap/);
  assert.match(core, /getMaxAnisotropy/);
  assert.match(core, /PMREMGenerator/);

  const app = fs.readFileSync(path.join(ROOT, 'js/app.js'), 'utf8');
  assert.match(app, /matchMedia\('\(max-width: 1099px\)'\)/);
  assert.match(app, /impulseProgress:\s*0,/);
  assert.match(app, /simTime2:\s*0,/);
  assert.match(app, /simTime3A:\s*0,/);
  assert.match(app, /simTime3B:\s*0,/);
  assert.match(app, /simTime4:\s*0,/);

  const sw = fs.readFileSync(path.join(ROOT, 'sw.js'), 'utf8');
  const swCorePath = fs.existsSync(path.join(ROOT, 'share', 'sw-core.js'))
    ? path.join(ROOT, 'share', 'sw-core.js')
    : path.resolve(ROOT, '..', '..', 'share', 'sw-core.js');
  const swCore = fs.readFileSync(swCorePath, 'utf8');
  assert.match(sw, /CACHE_NAME\s*=\s*'momentum-collisions-v47'/);
  assert.match(sw, /sw-core\.js/);
  assert.match(swCore, /physics-lab-core\.js/);
  assert.match(swCore, /tikz-diagram-core\.js/);
  assert.match(sw, /diagram-2d\.js/);
  assert.match(sw, /math-render\.js/);
  assert.match(sw, /mini-chart\.js/);
  assert.match(swCore, /ignoreSearch:\s*true/);
  assert.match(sw, /pbr-lab-engine\.js/);
  assert.match(swCore, /three\.module\.min\.js/);
  assert.match(swCore, /diorama-core\.js/);
  assert.match(swCore, /physics-solvers\.js/);
  assert.match(swCore, /sim-bridge\.js/);
});

test('Offline-First Math: zero external CDN links, stacked fractions, radicals & Canvas tokens', () => {
  const tokens = tokenizeCanvasMath('F_max = 120 kN, v1 = 4 m/s, Ek = 16 J, h_max = 0.45 m');
  assert.ok(tokens.some((t) => t.kind === 'var' && t.value === 'F'));
  assert.ok(tokens.some((t) => t.kind === 'sub' && t.value === 'max'));
  assert.ok(tokens.some((t) => t.kind === 'var' && t.value === 'v'));
  assert.ok(tokens.some((t) => t.kind === 'sub' && t.value === '1'));
  assert.ok(tokens.some((t) => t.kind === 'var' && t.value === 'E'));
  assert.ok(tokens.some((t) => t.kind === 'sub' && t.value === 'k'));
  assert.ok(tokens.some((t) => t.kind === 'var' && t.value === 'h'));

  const html = fs.readFileSync(path.join(ROOT, 'index.html'), 'utf8');
  assert.equal(/ระยะเวลายุดตัว/.test(html), false, 'Thai typo ระยะเวลายุดตัว must be fixed');
  assert.match(html, /สัมประสิทธิ์การคืนตัว.*อัตราส่วนความเร็วแยกออกหลังชน/);
  assert.equal(/https?:\/\/cdn\./i.test(html), false, 'index.html must NOT load external CDN URLs');
  assert.equal(/jsdelivr/i.test(html), false, 'index.html must NOT reference jsdelivr');
  assert.equal(/<(?:link|script)[^>]+(?:href|src)=["']https?:\/\//i.test(html), false, 'index.html must be 100% offline-first');
  assert.match(html, /id="mcMechFormula"/);
  const latexCount = (html.match(/data-latex="/g) || []).length;
  assert.ok(latexCount >= 20, `Expected >= 20 [data-latex] spans, got ${latexCount}`);

  const fracHtml = renderOfflineTexToHtml('u = \\frac{m+M}{m}\\sqrt{2gh}');
  assert.match(fracHtml, /class="gg-frac"/);
  assert.match(fracHtml, /class="gg-sqrt"/);
  assert.match(fracHtml, /<var>u<\/var>/);
  assert.equal(/\\frac|\\sqrt/.test(fracHtml), false);

  const mixed = renderOfflineMixedHtml('ยอด $F_{\\max} = 2F_{\\mathrm{avg}}$ ปลอดภัย');
  assert.match(mixed, /<sub>/);
  assert.equal(/\\max|\\mathrm/.test(mixed), false);

  const degHtml = renderOfflineTexToHtml('(90^\\circ)');
  assert.match(degHtml, /90°/);
  assert.equal(/\\circ/.test(degHtml), false);

  const sc = computeDynamicMechanismSummary({ activeMode: 'mode1', mode1SubView: '1B' });
  assert.ok(sc.formulaTex && sc.formulaTex.length > 5);
  assert.ok(sc.bodyTex && sc.bodyTex.includes('$'));
});

test('Golden UX v18: Glossary terms, Mission Solve Lock, Progressive Disclosure & Mobile Sheet anchors', () => {
  const keys = Object.keys(GLOSSARY_TERMS);
  assert.ok(keys.length >= 6, `Expected >= 6 glossary terms, got ${keys.length}`);
  const bannedRe = /สสวท|สอวน|\bIPST\b|\bPOSN\b|\bIPhO\b|ว30162/i;
  for (const k of keys) {
    assert.ok(GLOSSARY_TERMS[k].title && GLOSSARY_TERMS[k].body.length > 20);
    assert.equal(bannedRe.test(GLOSSARY_TERMS[k].body), false, `Banned acronym in glossary ${k}`);
  }
  assert.equal(canUnlockMissionSolve({ attempts: 0, hintViewed: false }), false);
  assert.equal(canUnlockMissionSolve({ attempts: 1, hintViewed: false }), true);
  assert.equal(canUnlockMissionSolve({ attempts: 0, hintViewed: true }), true);
  for (const m of LAB_MISSIONS) {
    assert.ok(m.solveExplanationTh && m.solveExplanationTh.length > 20, `Missing solveExplanationTh on ${m.id}`);
    assert.equal(bannedRe.test(m.solveExplanationTh), false, `Banned acronym in ${m.id}`);
  }
  const html = fs.readFileSync(path.join(ROOT, 'index.html'), 'utf8');
  for (const token of ['chkShowAllParams', 'pl-advanced-details', 'mcTermPopover', 'mcChartsSheetBtn', 'mcMissionProgress', 'mcMissionHudExplain', 'เฉลยตั้งค่า', 'ขั้นตอนย่อย']) {
    assert.ok(html.includes(token), `index.html missing Golden UX token: ${token}`);
  }
  // Zero split ES module ?v= imports inside js/
  const walkJs = (dir) => fs.readdirSync(dir, { withFileTypes: true }).flatMap((d) => {
    const p = path.join(dir, d.name);
    return d.isDirectory() ? walkJs(p) : (d.name.endsWith('.js') ? [p] : []);
  });
  for (const f of walkJs(path.join(ROOT, 'js'))) {
    const src = fs.readFileSync(f, 'utf8');
    const relImports = [...src.matchAll(/from\s+['"](\.\.?\/(?:core\/|render\/)?[a-z0-9\-]+\.js(?:\?v=\d+)?)['"]/gi)];
    for (const m of relImports) {
      assert.ok(m[1].endsWith('?v=47'), `Split/stale import ${m[1]} in ${path.relative(ROOT, f)}`);
    }
  }
  // Zero pre-satisfied missions at initialState (0/8)
  const initialMc = {
    activeMode: 'mode1', mode1SubView: '1A', mode2SubView: '2A', mode3SubView: '3A', mode4SubView: '4A',
    wallType: 'concrete', massKg: 1000, uMs: 15, restitution: 0.15, deltaTSec: 0.04,
    m1: 2.0, m2: 2.0, u1: 4.0, u2: 0.0, restitution1d: 1.0,
    expM1: 2.0, expM2: 6.0, springEnergyJ: 24,
    m1_2d: 1.0, m2_2d: 1.0, u1_2d: 4.5, bRatio: 0.55, restitution2d: 1.0,
    cradleLift: 2, cradleMode: 'real',
    bulletMassG: 20, blockMassKg: 1.98, bulletSpeedMs: 300, pendulumLenM: 1.5, g: 9.8
  };
  const prePassed = LAB_MISSIONS.filter((m) => evaluateMission(m.id, initialMc)?.completed);
  assert.equal(prePassed.length, 0, `Expected 0/8 auto-pass missions, got: ${prePassed.map((x) => x.id).join(', ')}`);
});

test('v8 Realism: elasto-plastic crumple dx/dτ===v, exact embed conservation, smooth turning point & zero pill mini-chart', () => {
  // Mode 1: e = 0 plastic crush is strictly monotonic and retains 100% permanent deformation
  const pEnd0 = evaluateImpulseForceAt(0.28, { restitution: 0.0, deltaTSec: 0.28 });
  assert.ok(Math.abs(pEnd0.residualDeformFrac - 1.0) < 1e-6);
  const pMid0 = evaluateImpulseForceAt(0.14, { restitution: 0.0, deltaTSec: 0.28 });
  const pLate0 = evaluateImpulseForceAt(0.24, { restitution: 0.0, deltaTSec: 0.28 });
  assert.ok(pLate0.deformFrac > pMid0.deformFrac, 'Plastic crush must increase while v > 0');

  // Mode 1: e = 0.15 retains permanent plastic crush (> 0.9), e = 1.0 springs back to 0
  const pEnd15 = evaluateImpulseForceAt(0.28, { restitution: 0.15, deltaTSec: 0.28 });
  assert.ok(pEnd15.residualDeformFrac > 0.9, `Expected residual crush > 0.9, got ${pEnd15.residualDeformFrac}`);
  const pEnd1 = evaluateImpulseForceAt(0.28, { restitution: 1.0, deltaTSec: 0.28 });
  assert.ok(Math.abs(pEnd1.residualDeformFrac) < 1e-6);

  // Mode 2B: primed spring gap starts symmetrically at ±0.52
  const exp0 = evaluateExplosionAt(0, { m1: 2, m2: 6, springEnergyJ: 24 });
  assert.ok(Math.abs(exp0.x1 + 0.52) < 1e-6);
  assert.ok(Math.abs(exp0.x2 - 0.52) < 1e-6);

  // Mode 4: exact embed momentum & energy conservation + zero velocity teleportation when h > L
  const emb = evaluateBallisticAt(0.52, { bulletMassKg: 0.02, blockMassKg: 1.98, bulletSpeedMs: 300, ropeLengthM: 1.5 });
  assert.equal(emb.phase, 'embed');
  const pSumEmbed = 0.02 * emb.vBullet + 1.98 * emb.vBlock;
  assert.ok(Math.abs(pSumEmbed - emb.solution.pInitial) < 1e-6, `Embed momentum mismatch: ${pSumEmbed}`);
  assert.ok(Math.abs((emb.ekNow + emb.heatJ) - emb.solution.ekBefore) < 1e-4, 'Embed energy mismatch');

  const highSol = solveBallisticPendulum({ bulletMassKg: 0.08, blockMassKg: 0.5, bulletSpeedMs: 550, ropeLengthM: 0.8 });
  assert.equal(highSol.exceedsHorizontal, true);
  const peakHigh = evaluateBallisticAt(highSol.ropeLengthM > 0 ? (0.28 + 0.17 + (Math.PI * 0.5) / Math.sqrt(highSol.g / 0.8)) : 1, {
    bulletMassKg: 0.08, blockMassKg: 0.5, bulletSpeedMs: 550, ropeLengthM: 0.8
  });
  assert.ok(Math.abs(peakHigh.vBlock) < 0.05, `Expected smooth turnaround v≈0, got ${peakHigh.vBlock}`);

  // Mini-chart & conservation bars render with ZERO roundRect calls across all modes
  for (const activeMode of ['mode1', 'mode2', 'mode3', 'mode4']) {
    const ctx = makeMockCtx();
    renderConservationBarsOnCanvas(ctx, 260, 122, { activeMode }, true);
    assert.equal(ctx.counts.roundRect, 0, `roundRect found in mini-chart ${activeMode}`);
    renderMiniChart({ width: 260, height: 122, getBoundingClientRect: () => ({ width: 260, height: 122 }), getContext: () => ctx }, { activeMode }, { view: 'curve', isDark: true });
    assert.equal(ctx.counts.roundRect, 0, `roundRect found in mini-curve ${activeMode}`);
  }

  // Canonical Thai terminology: zero ขีปนาวุธลูกตุ้ม remaining
  for (const rel of ['index.html', 'js/core/scenarios.js', 'js/core/missions.js', 'js/app.js']) {
    const txt = fs.readFileSync(path.join(ROOT, rel), 'utf8');
    assert.equal(/ขีปนาวุธลูกตุ้ม/.test(txt), false, `Found deprecated term ขีปนาวุธลูกตุ้ม in ${rel}`);
  }
});

test('v9 TikZ Diagram Engine, exact FBD invariants & projected 3D Stealth arrows (zero roundRect)', () => {
  // 1) Shared TikZ core primitives execute cleanly with ZERO roundRect
  const c0 = makeMockCtx();
  const tp = getTikzPalette(false);
  drawTikzHatchedSurface(c0, 20, 100, 200, 100, { side: 'below', color: tp.ink, hatchColor: tp.hatch });
  drawTikzStealthArrow(c0, 40, 80, 120, 80, { color: tp.v, originDot: true });
  drawTikzCoilSpring(c0, 40, 50, 120, 50, { coils: 5, color: tp.ink });
  drawTikzMassBlock(c0, 80, 60, 40, 30, { fill: tp.blockFill, stroke: tp.ink });
  drawTikzDimensionLine(c0, 40, 20, 120, 20, { color: tp.muted });
  drawTikzAngleArc(c0, 80, 80, 24, 0, Math.PI * 0.25, { color: tp.angle });
  drawTikzRightAngle(c0, 80, 80, 1, 0, 0, 1, 10, { color: tp.angle });
  drawTikzPlaneSymbol(c0, 160, 60, 'out', { color: tp.n });
  drawTikzPlaneSymbol(c0, 180, 60, 'in', { color: tp.mg });
  assert.equal(c0.counts.roundRect, 0);

  // 2) Render all 8 subviews in Diagram mode (Light & Dark, FBD on & off) with ZERO roundRect
  const subviews = [
    { activeMode: 'mode1', mode1SubView: '1A', wallType: 'concrete', impulseProgress: 0.1 },
    { activeMode: 'mode1', mode1SubView: '1B', wallType: 'crumple', impulseProgress: 0.45 },
    { activeMode: 'mode2', mode2SubView: '2A', m1: 8, m2: 0.5, u1: 3, u2: 0, restitution1d: 1, simTime2: 0.2 },
    { activeMode: 'mode2', mode2SubView: '2B', expM1: 2, expM2: 6, springEnergyJ: 24, simTime2: 0.5 },
    { activeMode: 'mode3', mode3SubView: '3A', m1_2d: 1, m2_2d: 1, u1_2d: 4.5, bRatio: 0.55, restitution2d: 1, simTime3A: 1.0 },
    { activeMode: 'mode3', mode3SubView: '3B', cradleLift: 2, cradleMode: 'real', simTime3B: 0.3 },
    { activeMode: 'mode4', mode4SubView: '4A', bulletMassG: 20, blockMassKg: 1.98, bulletSpeedMs: 300, simTime4: 0.1 },
    { activeMode: 'mode4', mode4SubView: '4B', bulletMassG: 20, blockMassKg: 1.98, bulletSpeedMs: 300, simTime4: 1.1 }
  ];
  for (const base of subviews) {
    for (const isDark of [true, false]) {
      for (const showFBD of [false, true]) {
        const ctx = makeMockCtx();
        renderModeDiagram2D(ctx, { x: 0, y: 0, w: 640, h: 420 }, { ...base, showFBD }, { isDark });
        assert.equal(ctx.counts.roundRect, 0, `roundRect in diagram ${base.activeMode}/${showFBD}`);
      }
    }
  }

  // 3) 3D engine must NOT use chunky Cylinder+Cone createVectorArrow3D meshes anymore
  const pbr = fs.readFileSync(path.join(ROOT, 'js/render/pbr-lab-engine.js'), 'utf8');
  assert.equal(/createVectorArrow3D|setArrow3D/.test(pbr), false, 'Chunky 3D plastic arrows must be replaced with projected TikZ Stealth overlay');
  assert.match(pbr, /projectVec3D/);

  // 4) Mode 1 free motion must emit zero impulsive force (phase === 'approach')
  const freeM1 = evaluateImpulseTimeline(0.15, { wallType: 'concrete', massKg: 1000, uMs: 15, deltaTSec: 0.04 });
  assert.equal(freeM1.phase, 'approach');
  assert.equal(freeM1.forceMag, 0);

  // 5) Mode 4 centripetal tension T = M_tot*g*cosθ + M_tot*V²/L strictly exceeds M_tot*g*cosθ when V > 0
  const swing = evaluateBallisticAt(0.75, { bulletMassKg: 0.02, blockMassKg: 1.98, bulletSpeedMs: 300, ropeLengthM: 1.5 });
  assert.equal(swing.phase, 'swing');
  assert.ok(Math.abs(swing.vBlock) > 0.5);
  const mgCos = swing.solution.totalMassKg * swing.solution.g * Math.cos(swing.angleRad);
  const T = mgCos + (swing.solution.totalMassKg * swing.vBlock * swing.vBlock) / swing.solution.ropeLengthM;
  assert.ok(T > mgCos, `Expected T (${T}) > mg cos θ (${mgCos})`);
});

test('v10 Fixes: helical coil loops, print-ready PNG halo, zero pre-contact F21/F12, 0px Mode 2 contact & clamped T', () => {
  // 1) Print-ready transparent palette uses pure white halo
  const printPal = getTikzPalette(false, { transparentBg: true });
  assert.equal(printPal.halo, 'rgba(255, 255, 255, 0.94)');

  // 2) drawTikzCoilSpring creates genuine helical back-curling loops (dx < 0 in interior!)
  const pts = [];
  const coilCtx = new Proxy(
    {
      moveTo(x, y) { pts.push({ x, y }); },
      lineTo(x, y) { pts.push({ x, y }); }
    },
    {
      get(target, prop) { return prop in target ? target[prop] : () => {}; },
      set(target, prop, value) { target[prop] = value; return true; }
    }
  );
  drawTikzCoilSpring(coilCtx, 0, 50, 120, 50, { coils: 5, amp: 8, lead: 8, color: '#000' });
  let backCurlCount = 0;
  let signedArea = 0;
  for (let i = 1; i < pts.length; i += 1) {
    if (pts[i].x < pts[i - 1].x - 0.05) backCurlCount += 1;
    signedArea += (pts[i - 1].x * pts[i].y - pts[i].x * pts[i - 1].y) * 0.5;
  }
  assert.ok(backCurlCount >= 10, `Coil spring must curl backward to form loops (got ${backCurlCount})`);
  assert.ok(Math.abs(signedArea) > 1, `Coil spring must have nonzero loop area (got ${signedArea})`);

  // 3) Mode 2A pre-contact emits ZERO F21/F12 labels; impact/sticky emits F21 & F12 at 0px gap
  const recordLabels = (state) => {
    const labels = [];
    const blocks = [];
    const c = new Proxy(
      {
        fillRect(x, y, w, h) { if (h >= 24 && w >= 28 && w < 100) blocks.push({ x, y, w, h }); },
        fillText(txt) { labels.push(String(txt)); },
        strokeText() {},
        measureText(txt) { return { width: String(txt || '').length * 6.5 }; },
        createLinearGradient: () => ({ addColorStop() {} }),
        createRadialGradient: () => ({ addColorStop() {} })
      },
      {
        get(target, prop) { return prop in target ? target[prop] : () => {}; },
        set(target, prop, value) { target[prop] = value; return true; }
      }
    );
    renderModeDiagram2D(c, { x: 0, y: 0, w: 640, h: 420 }, state, { isDark: false });
    return { labels, blocks };
  };

  const pre2A = evaluateAirTrackAt(0, { m1: 2, m2: 2, u1: 4, u2: 0, e: 0 });
  const preRes = recordLabels({
    activeMode: 'mode2', mode2SubView: '2A', m1: 2, m2: 2, u1: 4, u2: 0, restitution1d: 0,
    simTime2: Math.max(0, pre2A.tImpact - 0.03), showFBD: true
  });
  assert.equal(preRes.labels.some((s) => s.includes('F21') || s.includes('F12')), false, 'F21/F12 must NOT fire pre-contact!');

  const stickyRes = recordLabels({
    activeMode: 'mode2', mode2SubView: '2A', m1: 2, m2: 2, u1: 4, u2: 0, restitution1d: 0,
    simTime2: pre2A.tImpact + 0.05, showFBD: true
  });
  assert.ok(stickyRes.blocks.length >= 2, 'Expected 2 mass blocks in Mode 2A diagram');
  const sorted = stickyRes.blocks.slice(0, 2).sort((a, b) => a.x - b.x);
  const gapPx = sorted[1].x - (sorted[0].x + sorted[0].w);
  assert.ok(Math.abs(gapPx) < 0.5, `Expected 0 px flush contact for e=0, got ${gapPx} px`);

  // 4) Mode 4 FBD tension T never shoots past ceiling pivot (min y of tension arrow >= ceilY)
  const ceilY = Math.max(46, 420 * 0.16);
  let minArrowY = Infinity;
  const tCtx = new Proxy(
    {
      moveTo(x, y) { if (y < minArrowY) minArrowY = y; },
      lineTo(x, y) { if (y < minArrowY) minArrowY = y; },
      measureText(txt) { return { width: String(txt || '').length * 6.5 }; },
      createLinearGradient: () => ({ addColorStop() {} }),
      createRadialGradient: () => ({ addColorStop() {} })
    },
    {
      get(target, prop) { return prop in target ? target[prop] : () => {}; },
      set(target, prop, value) { target[prop] = value; return true; }
    }
  );
  // High-speed swing right after embed (large V²/L centripetal term)
  renderModeDiagram2D(tCtx, { x: 0, y: 0, w: 640, h: 420 }, {
    activeMode: 'mode4', mode4SubView: '4A',
    bulletMassG: 60, blockMassKg: 1.0, bulletSpeedMs: 450, pendulumLenM: 1.2,
    simTime4: 0.46, showFBD: true
  }, { isDark: false });
  assert.ok(minArrowY >= ceilY - 12, `Tension arrow should stay below ceiling (${ceilY}), got minY=${minArrowY}`);

  // 5) Canvas math tokenizer handles FBD symbols (F12, F21, N1, N2, m1g, m2g, Fmax)
  const fbdToks = tokenizeCanvasMath('F12 = F21, N1 = m1g, Fmax');
  assert.ok(fbdToks.some((t) => t.kind === 'sub' && t.value === '12'));
  assert.ok(fbdToks.some((t) => t.kind === 'sub' && t.value === '21'));
  assert.ok(fbdToks.some((t) => t.kind === 'var' && t.value === 'N'));
  assert.ok(fbdToks.some((t) => t.kind === 'var' && t.value === 'g'));
});

test('v11 Polish: violet N/T distinct from cyan p & Mode 1 Diagram uses TikZ coil spring', () => {
  const darkPal = getTikzPalette(true);
  const lightPal = getTikzPalette(false, { transparentBg: true });
  assert.equal(darkPal.n, '#c084fc');
  assert.equal(lightPal.n, '#7c3aed');
  assert.notEqual(darkPal.n, darkPal.p);
  assert.notEqual(lightPal.n, lightPal.p);
});

test('v13 Shared Engine: printWhite PNG export, g=9.8/10 missions, sim-bridge & zero raw underscores', async () => {
  const fills = [];
  const pCtx = new Proxy(
    {
      counts: { roundRect: 0, strokeText: 0 },
      fillStyle: '',
      fillRect(x, y, w, h) { fills.push({ style: this.fillStyle, x, y, w, h }); },
      roundRect() { this.counts.roundRect += 1; },
      strokeText() { this.counts.strokeText += 1; },
      measureText(txt) { return { width: String(txt || '').length * 6.5 }; }
    },
    { get(t, p) { return p in t ? t[p] : () => {}; }, set(t, p, v) { t[p] = v; return true; } }
  );
  renderModeDiagram2D(pCtx, { x: 0, y: 0, w: 800, h: 450 }, {
    activeMode: 'mode4', mode4SubView: '4A', bulletMassG: 20, blockMassKg: 1.98, bulletSpeedMs: 300, pendulumLenM: 1.5, simTime4: 0.9, showFBD: true, g: 10
  }, { isDark: false, printWhite: true, hideHeader: true });
  assert.equal(pCtx.counts.roundRect, 0);
  assert.equal(pCtx.counts.strokeText, 0, 'printWhite must NOT emit halo strokeText');
  assert.ok(fills.some((f) => f.style === '#ffffff' && f.w === 800 && f.h === 450), 'printWhite must fill solid #ffffff');

  for (const gVal of [9.8, 10]) {
    for (const m of LAB_MISSIONS) {
      const ev = evaluateMission(m.id, { ...m.solvePatch, g: gVal });
      assert.ok(ev && ev.completed, `Mission ${m.id} failed at g=${gVal}`);
    }
  }

  const shareDir = fs.existsSync(path.join(ROOT, 'share', 'sim-bridge.js'))
    ? path.join(ROOT, 'share')
    : path.resolve(ROOT, '..', '..', 'share');
  const { pathToFileURL } = await import('node:url');
  const bridge = await import(pathToFileURL(path.join(shareDir, 'sim-bridge.js')).href);
  const p = bridge.parseSimBridgeParams('?embed=1&sub=4B&fbd=1&mb=30&M=2');
  assert.equal(p.isEmbed, true);
  assert.equal(p.patch.activeMode, 'mode4');
  assert.equal(p.patch.viewMode, 'diagram');
  assert.equal(p.patch.g, 10);

  const miniSrc = fs.readFileSync(path.join(ROOT, 'js', 'render', 'mini-chart.js'), 'utf8');
  assert.equal(/epLabel:\s*'E_sp'/.test(miniSrc), false, 'mini-chart.js must not have raw underscore E_sp');
});

test('Fix-All Regressions: 8/8 subview quiz link round-trip & zero mc-quick-hint', async () => {
  const shareDir = fs.existsSync(path.join(ROOT, 'share', 'sim-bridge.js'))
    ? path.join(ROOT, 'share')
    : path.resolve(ROOT, '..', '..', 'share');
  const { pathToFileURL } = await import('node:url');
  const bridge = await import(pathToFileURL(path.join(shareDir, 'sim-bridge.js')).href);

  const cases = [
    { sub: '1A', patch: { wallType: 'crumple', massKg: 1200, uMs: 20, restitution: 0.35, deltaTSec: 0.25 }, check: { wallType: 'crumple', massKg: 1200, uMs: 20, restitution: 0.35, deltaTSec: 0.25 } },
    { sub: '1B', patch: { wallType: 'concrete', massKg: 900, uMs: 18, restitution: 0.1, deltaTSec: 0.05 }, check: { wallType: 'concrete', massKg: 900, uMs: 18, restitution: 0.1, deltaTSec: 0.05 } },
    { sub: '2A', patch: { m1: 3.5, m2: 1.5, u1: 6.0, u2: -2.0, restitution1d: 0.6 }, check: { m1: 3.5, m2: 1.5, u1: 6.0, u2: -2.0, restitution1d: 0.6 } },
    { sub: '2B', patch: { expM1: 2.5, expM2: 7.5, springEnergyJ: 40 }, check: { expM1: 2.5, expM2: 7.5, springEnergyJ: 40 } },
    { sub: '3A', patch: { m1_2d: 1.5, m2_2d: 2.0, u1_2d: 5.5, bRatio: 0.45, restitution2d: 0.85 }, check: { m1_2d: 1.5, m2_2d: 2.0, u1_2d: 5.5, bRatio: 0.45, restitution2d: 0.85 } },
    { sub: '3B', patch: { cradleLift: 3, cradleMode: 'hypothetical-wrong' }, check: { cradleLift: 3, cradleMode: 'hypothetical-wrong' } },
    { sub: '4A', patch: { bulletMassG: 35, blockMassKg: 2.5, bulletSpeedMs: 420, pendulumLenM: 1.8 }, check: { bulletMassG: 35, blockMassKg: 2.5, bulletSpeedMs: 420, pendulumLenM: 1.8 } },
    { sub: '4B', patch: { bulletMassG: 15, blockMassKg: 1.25, bulletSpeedMs: 280, pendulumLenM: 1.2 }, check: { bulletMassG: 15, blockMassKg: 1.25, bulletSpeedMs: 280, pendulumLenM: 1.2 } }
  ];
  for (const c of cases) {
    const modeParams = bridge.serializeModeParams(c.patch, c.sub, MC_BRIDGE_SCHEMA);
    const url = bridge.buildQuizEmbedUrl({
      standaloneUrl: 'https://golftaweerak.github.io/momentum-collisions/',
      sub: c.sub,
      view: 'compare',
      fbd: true,
      g: 10,
      modeParams,
      includeEmbed: true
    });
    const parsed = bridge.parseSimBridgeParams(new URL(url).search, MC_BRIDGE_SCHEMA);
    assert.equal(parsed.patch.g, 10, `g mismatch for ${c.sub}`);
    assert.equal(parsed.patch.showFBD, true, `fbd mismatch for ${c.sub}`);
    for (const [k, v] of Object.entries(c.check)) {
      assert.equal(parsed.patch[k], v, `Round-trip mismatch in ${c.sub} key ${k}: got ${parsed.patch[k]}, want ${v}`);
    }
  }

  const appSrc = fs.readFileSync(path.join(ROOT, 'js', 'app.js'), 'utf8');
  assert.equal(/mc-quick-hint/.test(appSrc), false, 'momentum-collisions/js/app.js must use pl-quick-hint, not mc-quick-hint');
  assert.match(appSrc, /attachSharedLabControls/);
});

test('v24 Ship-Audit: 1D/2D restitution copy, reduced mass μ, b=0 & ballistic h>L/h>=2L edge cases, Fmax KPI', () => {
  const html = fs.readFileSync(path.join(ROOT, 'index.html'), 'utf8');
  const appSrc = fs.readFileSync(path.join(ROOT, 'js', 'app.js'), 'utf8');
  const missionsSrc = fs.readFileSync(path.join(ROOT, 'js', 'core', 'missions.js'), 'utf8');

  // 1) Separate 1D vs 2D restitution hints
  assert.match(html, /id="slRestitution1d"[\s\S]{0,220}e = \(v<sub>2<\/sub> − v<sub>1<\/sub>\)\/\(u<sub>1<\/sub> − u<sub>2<\/sub>\)/);
  assert.match(html, /id="slRestitution2d"[\s\S]{0,260}v<sub>2n<\/sub>[\s\S]{0,220}u<sub>1t<\/sub>/);
  assert.match(appSrc, /v₂ₙ−v₁ₙ/);

  // 2) Reduced mass μ clarified on ΔEloss chart and mission explanation
  assert.match(html, /โดย μ = m<sub>1<\/sub>m<sub>2<\/sub>\/\(m<sub>1<\/sub> \+ m<sub>2<\/sub>\) คือมวลลดทอน/);
  assert.match(missionsSrc, /มวลลดทอน/);

  // 3) 2D 90° theorem condition 0 < b < 2R & b = 0 head-on zero NaN
  assert.match(html, /0 &lt; b &lt; 2R/);
  const headOn = solveCollision2D({ m1: 1, m2: 1, u1: 4.5, bRatio: 0, e: 1 });
  for (const [k, v] of Object.entries(headOn)) {
    if (typeof v === 'number') assert.ok(Number.isFinite(v), `headOn.${k} must be finite, got ${v}`);
  }
  assert.ok(headOn.speed1 < 1e-6, `Expected speed1 ≈ 0 at b=0, got ${headOn.speed1}`);
  assert.equal(headOn.isRightAngle, false);
  const headOnTl = evaluateCollision2DAt(1.2, { m1: 1, m2: 1, u1: 4.5, bRatio: 0, e: 1 });
  for (const [k, v] of Object.entries(headOnTl)) {
    if (typeof v === 'number') assert.ok(Number.isFinite(v), `headOnTl.${k} must be finite, got ${v}`);
  }
  const headOnMech = computeDynamicMechanismSummary({ activeMode: 'mode3', mode3SubView: '3A', m1_2d: 1, m2_2d: 1, u1_2d: 4.5, bRatio: 0, restitution2d: 1 });
  assert.match(headOnMech.bodyTh, /ชนตรง \(b = 0\)/);

  const recLabels = (state) => {
    const labels = [];
    const c = new Proxy(
      { fillText(t) { labels.push(String(t)); }, strokeText() {}, measureText(t) { return { width: String(t || '').length * 6.5 }; } },
      { get(t, p) { return p in t ? t[p] : () => {}; }, set(t, p, v) { t[p] = v; return true; } }
    );
    renderModeDiagram2D(c, { x: 0, y: 0, w: 640, h: 420 }, state, { isDark: false });
    return labels;
  };
  const h2dLabels = recLabels({ activeMode: 'mode3', mode3SubView: '3A', m1_2d: 1, m2_2d: 1, u1_2d: 4.5, bRatio: 0, restitution2d: 1, simTime3A: 1.2 });
  assert.equal(h2dLabels.some((s) => /NaN|Infinity/.test(s)), false, '2D b=0 diagram must emit zero NaN/Infinity');
  assert.ok(h2dLabels.some((s) => s.includes('ไม่นิยามมุม')), '2D b=0 diagram must explain undefined separation angle');

  // 4) Ballistic pendulum extreme speeds (h > L and h >= 2L) zero NaN & consistent soft-rope text
  const balCases = [
    { bulletMassKg: 0.08, blockMassKg: 0.5, bulletSpeedMs: 550, ropeLengthM: 0.8, expectOver: true },
    { bulletMassKg: 0.2, blockMassKg: 0.5, bulletSpeedMs: 700, ropeLengthM: 0.6, expectOver: true }
  ];
  for (const bc of balCases) {
    const sol = solveBallisticPendulum(bc);
    assert.equal(sol.exceedsHorizontal, true);
    if (bc.bulletSpeedMs >= 700) assert.equal(sol.overTheTop, true);
    for (const [k, v] of Object.entries(sol)) {
      if (typeof v === 'number') assert.ok(Number.isFinite(v), `ballistic.${k} must be finite, got ${v}`);
    }
    const tl = evaluateBallisticAt(0.8, bc);
    for (const [k, v] of Object.entries(tl)) {
      if (typeof v === 'number') assert.ok(Number.isFinite(v), `ballisticTl.${k} must be finite, got ${v}`);
    }
    const labels = recLabels({
      activeMode: 'mode4', mode4SubView: '4A',
      bulletMassG: bc.bulletMassKg * 1000, blockMassKg: bc.blockMassKg,
      bulletSpeedMs: bc.bulletSpeedMs, pendulumLenM: bc.ropeLengthM, simTime4: 0.8
    });
    assert.equal(labels.some((s) => /NaN|Infinity/.test(s)), false, 'Ballistic extreme diagram must emit zero NaN/Infinity');
    assert.ok(labels.join(' ').includes('เชือกเริ่มหย่อน'), 'Ballistic h>L diagram must show soft-rope status');
  }

  // 5) Mode 1 Fmax KPI & Mode 4 textbook synonym
  assert.match(html, /id="mcDockStatus">Δt 0\.04 s • F<sub>max<\/sub> 862\.5 kN</);
  assert.match(appSrc, /F<sub>max<\/sub> \$\{\(tl\.summary\.fMaxMag \/ 1000\)\.toFixed\(1\)\}/);
  assert.match(html, /ลูกตุ้มขีปนศาสตร์ \(ลูกตุ้มบัลลิสติก \/ กระสุนฝังเป้าไม้\)/);
});

test('v27 Fixes: Mode 4 laser forward direction, Light Mode palette safety, crumple/saddle/ruler geometry', () => {
  // 1) Mode 4 laser always shoots forward beyond wood block even at L = 3.0 m, θ > 52° up to 90°
  const visRopeL = Math.min(2.55, Math.max(1.0, 3.0 * 1.25));
  const pivotX = 0.35;
  for (const deg of [0, 30, 52, 65, 80, 90]) {
    const bx = pivotX + Math.sin((deg * Math.PI) / 180) * visRopeL;
    const endX = computeBallisticLaserEndX(bx, 2.35);
    assert.ok(endX > bx + 0.30, `Laser shot backwards or too short at L=3.0m, theta=${deg}°: bx=${bx}, endX=${endX}`);
  }

  // 2) Light Mode palette safety: no hardcoded dark-mode neon hex colors in mode1-impulse.js / mode4-ballistic.js
  const neonHexRe = /#(?:38bdf8|34d399|f87171|f59e0b|f97316|10b981|fb923c|fbbf24|fef08a)/i;
  const m1Src = fs.readFileSync(path.join(ROOT, 'js', 'render', 'mode1-impulse.js'), 'utf8');
  const m4Src = fs.readFileSync(path.join(ROOT, 'js', 'render', 'mode4-ballistic.js'), 'utf8');
  assert.equal(neonHexRe.test(m1Src), false, 'mode1-impulse.js must use getTikzPalette(isDark) instead of hardcoded neon hex colors');
  assert.equal(neonHexRe.test(m4Src), false, 'mode4-ballistic.js must use getTikzPalette(isDark) instead of hardcoded neon hex colors');

  // 3) Mode 1 crumple plateMid hidden & emissiveIntensity <= 0.40; rulers use MeshStandardMaterial
  const pbrSrc = fs.readFileSync(path.join(ROOT, 'js', 'render', 'pbr-lab-engine.js'), 'utf8');
  assert.match(pbrSrc, /s\.plateMid\.visible\s*=\s*isElasticSpring;/);
  assert.match(pbrSrc, /clamp\(simData\.deformFrac\s*\*\s*0\.40,\s*0,\s*0\.40\)/);
  assert.match(pbrSrc, /barrelMountFlange/);
  assert.match(pbrSrc, /barrelPedestalRear/);
  assert.match(pbrSrc, /barrelPedestalFront/);
  assert.match(pbrSrc, /gliderProfile/);
  assert.match(pbrSrc, /fin\.position\.set\(0,\s*0\.41,\s*-0\.30\)/);
  assert.match(pbrSrc, /s\.midCoil\.mesh\.position\.x\s*=\s*f1Right;/);
  assert.equal(/MeshBasicMaterial\(\{\s*map:\s*makeHighResRulerTexture/.test(pbrSrc), false, '3D rulers must use MeshStandardMaterial, not unlit MeshBasicMaterial');

  // 4) 2D Diagram checks: crumple block vs spring, Mode 4 p vector, Mode 3A bounds clamp
  const d2Src = fs.readFileSync(path.join(ROOT, 'js', 'render', 'diagram-2d.js'), 'utf8');
  assert.match(d2Src, /eVal\s*>\s*0\.65/);
  assert.match(d2Src, /const sStart = f1Right;/);
  assert.match(d2Src, /toSX\(clamp\(sim\.x1,\s*-maxX,\s*maxX\)\)/);

  // Smoke render Mode 4 2D diagram with momentum vector enabled in Light Mode
  const ctx = makeMockCtx();
  renderModeDiagram2D(ctx, { x: 0, y: 0, w: 720, h: 460 }, {
    activeMode: 'mode4', mode4SubView: '4A',
    bulletMassG: 20, blockMassKg: 1.98, bulletSpeedMs: 300, pendulumLenM: 3.0, simTime4: 0.9,
    layers: { showVelocityVec: true, showMomentumVec: true }
  }, { isDark: false });
  assert.equal(ctx.counts.roundRect, 0);
});

// Wave 2 Gate 28 Flagship Expansion (MC v43: >= 50 tests & >= 200 asserts)
test('Wave 2 MC: zero visible 3D strings in SUB_VIEWS & index.html', () => {
  const appSrc = fs.readFileSync(path.join(ROOT, 'js', 'app.js'), 'utf8');
  assert.equal(/ทดสอบการชน\s*3D/.test(appSrc), false);
  assert.equal(/ยิงฝังแท่งไม้\s*3D/.test(appSrc), false);
  assert.match(appSrc, /label:\s*'ทดสอบการชน'/);
  assert.match(appSrc, /label:\s*'ยิงฝังแท่งไม้'/);
});

test('Wave 2 MC: index.html ships gg-embed-mode early boot & data-disable-night-vision', () => {
  const html = fs.readFileSync(path.join(ROOT, 'index.html'), 'utf8');
  assert.match(html, /data-disable-night-vision="true"/);
  assert.match(html, /classList\.add\('gg-embed-mode',\s*'pl-embed-mode'\)/);
  assert.match(html, /class="pl-term-popover-formula"/);
});

test('Wave 2 MC: all GLOSSARY_TERMS entries ship valid offline formulaLatex', async () => {
  const { GLOSSARY_TERMS } = await import(pathToFileURL(path.join(ROOT, 'js', 'core', 'missions.js')).href);
  const { renderOfflineTexToHtml } = await import(pathToFileURL(path.join(ROOT, 'js', 'core', 'math-render.js')).href);
  const keys = Object.keys(GLOSSARY_TERMS);
  assert.ok(keys.length >= 6);
  for (const k of keys) {
    const tex = GLOSSARY_TERMS[k].formulaLatex;
    assert.ok(typeof tex === 'string' && tex.length > 0, `Missing formulaLatex for ${k}`);
    const html = renderOfflineTexToHtml(tex, false);
    assert.ok(html.includes('gg-math'));
  }
});

test('Wave 2 MC: smooth 3D trajectory ribbons used & precached in sw.js', () => {
  const pbr = fs.readFileSync(path.join(ROOT, 'js', 'render', 'pbr-lab-engine.js'), 'utf8');
  const sw = fs.readFileSync(path.join(ROOT, 'sw.js'), 'utf8');
  assert.match(pbr, /trajectory-ribbons-3d\.js\?v=13/);
  assert.match(pbr, /createOrbitRibbon3D/);
  assert.match(pbr, /updateOrbitRibbon3D/);
  assert.match(sw, /trajectory-ribbons-3d\.js/);
});

test('Wave 2 MC: color-matched .pl-chart-legend present in index.html & WCAG AA CSS', () => {
  const html = fs.readFileSync(path.join(ROOT, 'index.html'), 'utf8');
  const css = fs.readFileSync(path.join(ROOT, 'styles', 'main.css'), 'utf8');
  assert.ok((html.match(/class="pl-chart-legend"/g) || []).length >= 5);
  assert.ok(css.includes('.pl-chart-legend') && css.includes('#0369a1') && css.includes('#c2410c'));
});

test('Wave 2 MC: impulse Fmax = 2 * Favg and Δt scaling reduces peak force inversely', () => {
  const sShort = computeImpulseSummary({ massKg: 1000, uMs: 15, restitution: 0.15, deltaTSec: 0.04, g: 10 });
  const sLong = computeImpulseSummary({ massKg: 1000, uMs: 15, restitution: 0.15, deltaTSec: 0.28, g: 10 });
  assert.ok(Math.abs(sShort.fMaxMag - 2 * sShort.fAvgMag) < 1e-6);
  assert.ok(Math.abs(sShort.impulseMag - sLong.impulseMag) < 1e-6);
  assert.ok(Math.abs(sShort.fMaxMag / sLong.fMaxMag - 7) < 1e-6);
});

test('Wave 2 MC: impulse concrete preset exceeds danger threshold while crumple stays safe', () => {
  const c1 = computeImpulseSummary({ massKg: 1000, uMs: 15, restitution: 0.15, deltaTSec: 0.04, g: 9.8 });
  const c2 = computeImpulseSummary({ massKg: 1000, uMs: 15, restitution: 0.15, deltaTSec: 0.28, g: 9.8 });
  assert.equal(c1.isDangerous, true);
  assert.equal(c2.isDangerous, false);
});

test('Wave 2 MC: 1D elastic collision conserves both momentum and kinetic energy', () => {
  const s = solveCollision1D({ m1: 3.5, m2: 1.5, u1: 6, u2: -2, e: 1.0 });
  assert.equal(s.willCollide, true);
  assert.ok(Math.abs(s.pAfter - s.pBefore) < 1e-9);
  assert.ok(Math.abs(s.ekAfter - s.ekBefore) < 1e-9);
  assert.ok(Math.abs(s.ekLoss) < 1e-9);
});

test('Wave 2 MC: 1D inelastic ΔEk matches reduced-mass identity 0.5*μ*(u1-u2)^2*(1-e^2)', () => {
  const m1 = 4; const m2 = 6; const u1 = 5; const u2 = -1; const e = 0.4;
  const s = solveCollision1D({ m1, m2, u1, u2, e });
  const mu = (m1 * m2) / (m1 + m2);
  const expectedLoss = 0.5 * mu * (u1 - u2) * (u1 - u2) * (1 - e * e);
  assert.ok(Math.abs(s.ekLoss - expectedLoss) < 1e-9);
});

test('Wave 2 MC: 1D non-colliding case when u1 <= u2 sets willCollide = false', () => {
  const s = solveCollision1D({ m1: 2, m2: 2, u1: 1, u2: 3, e: 1 });
  assert.equal(s.willCollide, false);
});

test('Wave 2 MC: 1D explosion conserves Σp = 0 and satisfies kinetic energy ratio m2/m1', () => {
  const s = solveExplosion1D({ m1: 1.5, m2: 6.0, springEnergyJ: 40 });
  assert.ok(Math.abs(s.pTotal) < 1e-9);
  assert.ok(Math.abs(s.ek1 + s.ek2 - 40) < 1e-9);
  assert.ok(Math.abs(s.ek1 / s.ek2 - 4.0) < 1e-6);
});

test('Wave 2 MC: 2D oblique collision conserves px & pz across arbitrary restitution', () => {
  const s = solveCollision2D({ m1: 2.0, m2: 1.2, u1: 5.0, bRatio: 0.6, e: 0.75 });
  assert.ok(Math.abs(s.pAfterX - s.pBeforeX) < 1e-6);
  assert.ok(Math.abs(s.pAfterZ) < 1e-6);
});

test('Wave 2 MC: 2D equal-mass elastic oblique collision separates at 90 deg', () => {
  for (const br of [0.25, 0.55, 0.8]) {
    const s = solveCollision2D({ m1: 1, m2: 1, u1: 4.5, bRatio: br, e: 1.0 });
    assert.equal(s.isRightAngle, true);
    assert.ok(Math.abs(s.sepAngleDeg - 90) < 0.2);
  }
});

test('Wave 2 MC: Newton cradle real mode conserves energy; hypothetical-wrong violates it', () => {
  const real = solveNewtonsCradle({ liftCount: 2, mode: 'real', g: 9.8 });
  const wrong = solveNewtonsCradle({ liftCount: 2, mode: 'hypothetical-wrong', g: 9.8 });
  assert.equal(real.violatesEnergy, false);
  assert.ok(Math.abs(real.ekRatioPct - 100) < 1e-6);
  assert.equal(wrong.violatesEnergy, true);
  assert.ok(wrong.ekRatioPct >= 199);
});

test('Wave 2 MC: ballistic pendulum 2-phase conservation under both g = 9.8 and g = 10', () => {
  for (const g of [9.8, 10]) {
    const s = solveBallisticPendulum({ bulletMassKg: 0.02, blockMassKg: 1.98, bulletSpeedMs: 300, ropeLengthM: 1.5, g });
    assert.ok(Math.abs(s.vAfterEmbed - 3.0) < 1e-6);
    assert.ok(Math.abs(s.maxHeightM - (9 / (2 * g))) < 1e-6);
  }
});

test('Wave 2 MC: all 8 mission solvePatch entries pass under both g = 9.8 and g = 10', async () => {
  const { LAB_MISSIONS, evaluateMission } = await import(pathToFileURL(path.join(ROOT, 'js', 'core', 'missions.js')).href);
  assert.equal(LAB_MISSIONS.length, 8);
  for (const g of [9.8, 10]) {
    for (const m of LAB_MISSIONS) {
      const res = evaluateMission(m.id, { ...m.solvePatch, g });
      assert.equal(res.completed, true, `MC mission ${m.id} failed solvePatch under g=${g}`);
    }
  }
});

test('Regression: MC syncs --gg-slider-pct on Quick Bar and programmatic slider updates', () => {
  const appSrc = fs.readFileSync(path.join(ROOT, 'js', 'app.js'), 'utf8');
  assert.match(appSrc, /import\s*\{[^}]*syncRangeSliderFills[^}]*\}\s*from\s*'(?:\.\.\/\.\.\/\.\.\/|\.\.\/)share\/aurora-sidebar\.js\?v=13'/);
  assert.ok(appSrc.includes('syncRangeSliderFills(quickBar)'));
  assert.ok(appSrc.includes('syncRangeSliderFills(document)'));
});
