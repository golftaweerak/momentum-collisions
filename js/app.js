/**
 * Momentum & Collisions 3D Lab — Main App Controller
 * Zero-Idle-GPU on-demand rAF, single shared WebGL2 context with studio PMREM,
 * Natural 1:1 Turntable Drag, Slow-Mo 0.1×–2×, Mode 1B F-t Scrubber Drag,
 * Mode 3A aim-line drag, 8 Missions, 10 Scenarios, Split 50:50 & Offline PWA.
 */

import { WALL_PRESETS, computeImpulseSummary, evaluateImpulseTimeline } from './core/physics-impulse.js?v=43';
import { PRESETS_1D, solveCollision1D, evaluateAirTrackAt, solveExplosion1D } from './core/physics-collision1d.js?v=43';
import { solveCollision2D, evaluateCollision2DAt, solveNewtonsCradle } from './core/physics-collision2d.js?v=43';
import { solveBallisticPendulum, evaluateBallisticAt } from './core/physics-ballistic.js?v=43';
import { QUICK_SCENARIOS, getActiveParamSubview, computeDynamicMechanismSummary, MC_BRIDGE_SCHEMA } from './core/scenarios.js?v=43';
import { LAB_MISSIONS, GLOSSARY_TERMS, canUnlockMissionSolve, evaluateMission } from './core/missions.js?v=43';
import { renderOfflineStaticMath, renderOfflineMixedHtml, renderOfflineTexToHtml } from './core/math-render.js?v=43';
import { drawStaticBackdrop, getDefaultPhysicsLayers } from '../share/realworld/physics-lab-core.js?v=13';
import { G_DEFAULT } from '../share/realworld/physics-solvers.js?v=13';
import { parseSimBridgeParams } from '../share/sim-bridge.js?v=13';
import { attachSharedLabControls, initPhysicsGoldenUx, syncCameraHintTip } from '../share/physics-lab-shell.js?v=13';
import { applyExternalThemeSync, syncRangeSliderFills } from '../share/aurora-sidebar.js?v=13';
import {
  registerLabMissions,
  recordMissionComplete,
  markMissionAssisted,
  clearMissionAssisted,
  isMissionAssisted,
  recordSimInteract,
  bindSimInteractListeners
} from '../share/sim-gamification.js?v=13';
import { renderMode1Impulse, getLastImpulseScrubberRect, drawImpulseForceGraph } from './render/mode1-impulse.js?v=43';
import { renderMode2Collision1D } from './render/mode2-collision1d.js?v=43';
import { renderMode3Collision2D, getLastBilliardAimHandle } from './render/mode3-collision2d.js?v=43';
import { renderMode4Ballistic, drawBallisticDiagnosticPanel } from './render/mode4-ballistic.js?v=43';
import { renderModeDiagram2D, getLastDiagramAimHandle } from './render/diagram-2d.js?v=43';
import { renderLiveCharts } from './render/charts.js?v=43';
import { renderMiniChart } from './render/mini-chart.js?v=43';
import { disposeMomentumLab3D } from './render/pbr-lab-engine.js?v=43';
import { resetCanvasOverlayRects, drawCleanLabel, getCleanLabelColors } from '../share/canvas-labels.js?v=13';

const TIP_KEY = 'mc_tip_dismissed_v1';
const MISSIONS_DONE_KEY = 'mc_missions_done_v1';
const LAB_KEY = 'momentum-collisions';
const SPEEDS = [0.1, 0.25, 1, 2];

const SUB_VIEWS = {
  mode1: [
    { key: '1A', label: 'ทดสอบการชน' },
    { key: '1B', label: 'กราฟ F-t ซิงก์เวลาจริง' }
  ],
  mode2: [
    { key: '2A', label: 'รางลมแอร์แทร็ก' },
    { key: '2B', label: 'ดีดตัวแยกส่วน 1D' }
  ],
  mode3: [
    { key: '3A', label: 'โต๊ะบิลเลียด 2 มิติ' },
    { key: '3B', label: 'เปลลูกตุ้มนิวตัน' }
  ],
  mode4: [
    { key: '4A', label: 'ยิงฝังแท่งไม้' },
    { key: '4B', label: 'วิเคราะห์อนุรักษ์ 2 ช่วง' }
  ]
};

const DEFAULT_STATE = {
  activeMode: 'mode1',
  mode1SubView: '1A',
  mode2SubView: '2A',
  mode3SubView: '3A',
  mode4SubView: '4A',
  wallType: 'concrete',
  massKg: 1000,
  uMs: 15,
  restitution: 0.15,
  deltaTSec: 0.04,
  impulseProgress: 0,
  m1: 2.0,
  m2: 2.0,
  u1: 4.0,
  u2: 0.0,
  restitution1d: 1.0,
  simTime2: 0,
  expM1: 2.0,
  expM2: 6.0,
  springEnergyJ: 24,
  m1_2d: 1.0,
  m2_2d: 1.0,
  u1_2d: 4.5,
  bRatio: 0.55,
  restitution2d: 1.0,
  simTime3A: 0,
  cradleLift: 2,
  cradleMode: 'real',
  simTime3B: 0,
  bulletMassG: 20,
  blockMassKg: 1.98,
  bulletSpeedMs: 300,
  pendulumLenM: 1.5,
  simTime4: 0,
  g: G_DEFAULT,
  playing: false,
  speedIdx: 2,
  splitActive: false,
  viewMode: '3d', // '3d' | 'diagram' | 'compare'
  showFBD: false,
  layers: {
    showVelocityVec: true,
    showMomentumVec: true,
    showForceVec: true,
    showSecondaryLabels: true,
    showMechBar: true
  }
};

function defaultCams() {
  return {
    mode1: { yawDeg: -16, pitchDeg: 18, zoom: 1.0 },
    mode2: { yawDeg: -10, pitchDeg: 16, zoom: 1.0 },
    mode3A: { yawDeg: -4, pitchDeg: 54, zoom: 1.0 },
    mode3B: { yawDeg: -18, pitchDeg: 14, zoom: 1.0 },
    mode4: { yawDeg: -12, pitchDeg: 14, zoom: 1.0 }
  };
}

function isDarkMode() {
  const root = document.documentElement;
  return root.classList.contains('dark') || root.getAttribute('data-color-mode') === 'dark';
}

function syncThemeMeta() {
  const meta = document.querySelector('meta[name="theme-color"]');
  if (meta) meta.setAttribute('content', isDarkMode() ? '#060b19' : '#eef2f9');
}

export function initMomentumCollisionsApp({ initAuroraSidebar, toggleColorMode }) {
  if (document.documentElement.getAttribute('data-theme') === 'night-vision') {
    document.documentElement.removeAttribute('data-theme');
  }

  const state = structuredClone(DEFAULT_STATE);
  Object.assign(state.layers, getDefaultPhysicsLayers(window.innerWidth, window.innerHeight, { showMomentumVec: true }));
  const parsedBridge = parseSimBridgeParams(window.location.search, { ...MC_BRIDGE_SCHEMA, speeds: SPEEDS });
  const isEmbed = parsedBridge.isEmbed;
  if (parsedBridge.meta.preset) {
    const sc = QUICK_SCENARIOS.find((x) => x.id === parsedBridge.meta.preset);
    if (sc?.patch) Object.assign(state, sc.patch);
  }
  Object.assign(state, parsedBridge.patch);
  if (parsedBridge.meta.mechOverride !== null) state.layers.showMechBar = parsedBridge.meta.mechOverride;
  else if (state.viewMode === 'compare') state.layers.showMechBar = false;
  const cams = defaultCams();
  let sharedControls = null;
  let dragMode = null; // 'orbit' | 'scrub' | 'aim'

  let activeMissionId = null;
  let missionAttempts = 0;
  let missionHintViewed = false;
  let missionSolvedExplain = '';
  let completedMissions = new Set();
  try {
    const saved = JSON.parse(localStorage.getItem(MISSIONS_DONE_KEY) || '[]');
    if (Array.isArray(saved)) completedMissions = new Set(saved);
  } catch { /* ignore */ }
  const saveMissions = () => {
    try { localStorage.setItem(MISSIONS_DONE_KEY, JSON.stringify([...completedMissions])); } catch { /* ignore */ }
  };

  initAuroraSidebar?.({
    sidebarId: 'controlSidebar',
    toggleBtnId: 'ggSidebarToggleBtn',
    closeBtnId: 'ggSidebarCloseBtn',
    defaultOpenDesktop: !isEmbed,
    currentLab: 'momentum-collisions'
  });

  registerLabMissions(LAB_KEY, LAB_MISSIONS.length);
  bindSimInteractListeners(LAB_KEY);

  const goldenUx = initPhysicsGoldenUx({
    storageKey: 'mc_show_all_params_v1',
    glossaryTerms: GLOSSARY_TERMS,
    sidebarId: 'controlSidebar',
    popoverId: 'mcTermPopover',
    showAllId: 'chkShowAllParams',
    chartsSheetBtnId: 'mcChartsSheetBtn',
    onBeforeOpenSheet: () => {
      if (quickBarOpen) {
        quickBarOpen = false;
        renderQuickControls();
      }
    }
  });

  // Render glossary formulaLatex in capture phase BEFORE initPhysicsGoldenUx positions popover
  const mcTermFormulaEl = document.querySelector('#mcTermPopover .pl-term-popover-formula');
  const syncMcTermFormula = (e) => {
    if (!mcTermFormulaEl) return;
    if ((e.type === 'pointerover' || e.type === 'focusin') && document.querySelector('[data-term].is-pinned')) return;
    const trig = e.target?.closest?.('[data-term]');
    if (!trig) return;
    const entry = GLOSSARY_TERMS[trig.getAttribute('data-term')];
    if (entry?.formulaLatex) {
      mcTermFormulaEl.innerHTML = renderOfflineTexToHtml(entry.formulaLatex, false);
      mcTermFormulaEl.hidden = false;
    } else {
      mcTermFormulaEl.textContent = '';
      mcTermFormulaEl.hidden = true;
    }
  };
  document.addEventListener('pointerover', syncMcTermFormula, true);
  document.addEventListener('focusin', syncMcTermFormula, true);
  document.addEventListener('click', syncMcTermFormula, true);

  const syncAdvancedBadgesFromState = () => {
    goldenUx.syncAdvancedBadges({
      '1': Math.abs(state.restitution - DEFAULT_STATE.restitution) > 1e-4 ? 1 : 0,
      '2A': (Math.abs(state.u2 - DEFAULT_STATE.u2) > 1e-4 ? 1 : 0)
        + (Math.abs(state.restitution1d - DEFAULT_STATE.restitution1d) > 1e-4 ? 1 : 0),
      '2B': Math.abs(state.springEnergyJ - DEFAULT_STATE.springEnergyJ) > 1e-4 ? 1 : 0,
      '3A': (Math.abs(state.m1_2d - DEFAULT_STATE.m1_2d) > 1e-4 ? 1 : 0)
        + (Math.abs(state.m2_2d - DEFAULT_STATE.m2_2d) > 1e-4 ? 1 : 0)
        + (Math.abs(state.restitution2d - DEFAULT_STATE.restitution2d) > 1e-4 ? 1 : 0),
      '4': Math.abs(state.pendulumLenM - DEFAULT_STATE.pendulumLenM) > 1e-4 ? 1 : 0
    });
  };

  const expandTouchedAdvanced = (patch = {}) => {
    const diff = (k) => k in patch && Math.abs(Number(patch[k]) - Number(DEFAULT_STATE[k])) > 1e-4;
    if (diff('restitution')) goldenUx.expandAdvancedFor('1');
    if (diff('u2') || diff('restitution1d')) goldenUx.expandAdvancedFor('2A');
    if (diff('springEnergyJ')) goldenUx.expandAdvancedFor('2B');
    if (diff('m1_2d') || diff('m2_2d') || diff('restitution2d')) goldenUx.expandAdvancedFor('3A');
    if (diff('pendulumLenM')) goldenUx.expandAdvancedFor('4');
  };

  const recordMissionAttempt = () => {
    if (!activeMissionId) return;
    missionAttempts += 1;
    const solveBtn = document.getElementById('mcMissionSolveBtn');
    if (solveBtn) solveBtn.disabled = !canUnlockMissionSolve({ attempts: missionAttempts, hintViewed: missionHintViewed });
  };
  if (parsedBridge.meta.theme || parsedBridge.meta.shop) {
    applyExternalThemeSync({ colorMode: parsedBridge.meta.theme, shopTheme: parsedBridge.meta.shop });
  }
  syncThemeMeta();
  if (parsedBridge.meta.lock) {
    const svb = document.getElementById('mcSubViewBar');
    if (svb) svb.hidden = true;
  }

  const canvas = document.getElementById('mcCanvas');
  const ctx = canvas?.getContext('2d');
  const panelStage = document.getElementById('panelStage');
  const panelCharts = document.getElementById('panelCharts');
  const mechBar = document.getElementById('mcMechanismBar');
  const mechToggleBtn = document.getElementById('mcMechToggleBtn');
  const missionHud = document.getElementById('mcMissionHud');
  const tipEl = document.getElementById('mcFirstTimeTip');
  const displayPop = document.getElementById('mcDisplayPopover');
  const displayBtn = document.getElementById('mcDisplayBtn');
  const splitBtn = document.getElementById('mcSplitBtn');
  const playBtn = document.getElementById('mcPlayBtn');
  const speedBtn = document.getElementById('mcSpeedBtn');
  const dockStatus = document.getElementById('mcDockStatus');
  const quickWrap = document.getElementById('mcQuickWrap');
  const quickBar = document.getElementById('mcQuickBar');
  const quickToggleBtn = document.getElementById('mcQuickToggleBtn');
  const miniCard = document.getElementById('mcMiniChartCard');
  const miniCanvas = document.getElementById('mcMiniChartCanvas');
  const miniCollapseBtn = document.getElementById('mcMiniCollapseBtn');
  const fbdBtn = document.getElementById('mcFbdBtn');
  const chartsParamSwitch = document.getElementById('mcChartsParamSwitch');
  const chartsParamWrap = document.getElementById('mcChartsParamWrap');

  const syncGravityUi = () => {
    const gVal = Number(state.g);
    document.querySelectorAll('[data-gravity-opt]').forEach((b) => {
      const active = Math.abs(gVal - Number(b.getAttribute('data-gravity-opt'))) < 0.02;
      b.classList.toggle('is-active', active);
      b.setAttribute('aria-pressed', String(active));
    });
  };
  const syncTouchPolicy = () => {
    sharedControls?.applyTouchPolicyToCanvas(canvas, dragMode);
  };

  let quickBarOpen = false;
  let miniView = 'bars';
  let miniCollapsed = window.innerWidth < 1100 || state.viewMode === 'compare';
  let chartsParamGroup = '1';
  let diagramScrubberRect = null;
  let last3dPaneRect = null;
  let fellBackToDiagram = false;
  let lastFormulaTex = null;
  let lastBodyKey = null;
  let lastHudSyncTs = 0;
  let metrics = { width: 0, height: 0, dpr: 1, topSafe: 54, bottomSafe: 64 };
  const invalidateMetrics = () => { metrics.width = 0; };

  function syncViewModeUi() {
    document.querySelectorAll('[data-view-mode]').forEach((b) => {
      const act = !b.disabled && b.getAttribute('data-view-mode') === state.viewMode;
      b.classList.toggle('is-active', act);
      b.setAttribute('aria-pressed', String(act));
    });
    if (fbdBtn) {
      fbdBtn.classList.toggle('is-active', Boolean(state.showFBD));
      fbdBtn.setAttribute('aria-pressed', String(Boolean(state.showFBD)));
    }
    const cFbd = document.getElementById('chkShowFbd');
    const pFbd = document.getElementById('popShowFbd');
    if (cFbd) cFbd.checked = Boolean(state.showFBD);
    if (pFbd) pFbd.checked = Boolean(state.showFBD);
    const exportPngBtn = document.getElementById('btnExportDiagramPng');
    if (exportPngBtn) exportPngBtn.hidden = state.viewMode === '3d';
    syncTouchPolicy();
    syncCameraHintTip({ state, fellBack: fellBackToDiagram });
    renderSubViewBar();
  }

  function syncMiniChartUi() {
    if (!miniCard) return;
    const sv = getActiveParamSubview(state);
    const hasDedicatedBottomChart = sv === '1B' || sv === '4B';
    const hideCard = state.activeMode === 'charts';
    miniCard.hidden = hideCard;
    const effCollapsed = miniCollapsed || hasDedicatedBottomChart || state.splitActive;
    miniCard.classList.toggle('is-collapsed', effCollapsed);
    if (splitBtn) {
      splitBtn.textContent = state.splitActive ? 'ย่อ' : 'ขยาย';
      splitBtn.setAttribute('aria-pressed', String(state.splitActive));
    }
    if (miniCollapseBtn) {
      miniCollapseBtn.textContent = effCollapsed ? 'กราฟ' : 'พับ';
      miniCollapseBtn.setAttribute('aria-expanded', String(!effCollapsed));
    }
    document.querySelectorAll('.pl-mini-tab').forEach((tab) => {
      const act = tab.getAttribute('data-mini-view') === miniView;
      tab.classList.toggle('is-active', act);
      tab.setAttribute('aria-selected', String(act));
    });
  }

  function currentCam() {
    if (state.activeMode === 'mode1') return cams.mode1;
    if (state.activeMode === 'mode2') return cams.mode2;
    if (state.activeMode === 'mode3') return state.mode3SubView === '3B' ? cams.mode3B : cams.mode3A;
    return cams.mode4;
  }

  function syncMechToggleBtn() {
    if (!mechToggleBtn) return;
    const isVisible = Boolean(
      mechBar &&
      !mechBar.hidden &&
      state.activeMode !== 'charts' &&
      (window.innerWidth >= 1100 || mechBar.classList.contains('is-user-shown'))
    );
    mechToggleBtn.classList.toggle('is-active', isVisible);
    mechToggleBtn.setAttribute('aria-pressed', String(isVisible));
  }

  function setMechBarVisible(show) {
    state.layers.showMechBar = show;
    if (mechBar) {
      mechBar.hidden = !show;
      if (window.innerWidth < 1100) mechBar.classList.toggle('is-user-shown', show);
      else mechBar.classList.remove('is-user-shown');
    }
    const chk = document.getElementById('chkShowMechBar');
    const pop = document.getElementById('popShowMechBar');
    if (chk) chk.checked = show;
    if (pop) pop.checked = show;
    syncMechToggleBtn();
    invalidateMetrics();
  }

  function ensureMetrics() {
    if (!canvas) return metrics;
    if (metrics.width > 0 && metrics.height > 0) return metrics;
    const r = canvas.getBoundingClientRect();
    const dpr = Math.min(window.devicePixelRatio || 1, isEmbed ? 1.5 : 2);
    const w = Math.max(1, Math.round(r.width));
    const h = Math.max(1, Math.round(r.height));
    metrics.width = w;
    metrics.height = h;
    metrics.dpr = dpr;
    canvas.width = Math.round(w * dpr);
    canvas.height = Math.round(h * dpr);
    const topEl = document.querySelector('.pl-stage-top');
    let topH = topEl ? Math.round(topEl.getBoundingClientRect().height + 14) : 54;
    const fbNotice = document.getElementById('plWebglFallbackNotice');
    if (fbNotice && !fbNotice.hidden) {
      const fbBot = fbNotice.getBoundingClientRect().bottom - (panelStage ? panelStage.getBoundingClientRect().top : 0);
      topH = Math.max(topH, Math.ceil(fbBot) + 8);
    }
    metrics.topSafe = Math.max(48, topH);
    if (window.innerWidth <= 1099 && window.innerHeight >= 541 && document.body.classList.contains('gg-sidebar-open')) {
      metrics.bottomSafe = 8;
    } else {
      const dockEl = document.getElementById('mcControlDock');
      const dockTop = dockEl ? dockEl.getBoundingClientRect().top : window.innerHeight - 58;
      const stageBot = panelStage ? panelStage.getBoundingClientRect().bottom : window.innerHeight;
      let bottomSafe = Math.max(58, Math.round(stageBot - dockTop) + 8);
      if (missionHud && !missionHud.hidden) {
        const mRect = missionHud.getBoundingClientRect();
        if (mRect.height > 0) {
          bottomSafe = Math.max(bottomSafe, Math.min(Math.round(h * 0.42), Math.ceil(stageBot - mRect.top) + 12));
        }
      }
      metrics.bottomSafe = bottomSafe;
    }
    return metrics;
  }

  function drawCurrent() {
    resetCanvasOverlayRects();
    if (!ctx || state.activeMode === 'charts') {
      if (state.activeMode === 'charts') renderLiveCharts({ ...state, chartsParamGroup }, isDarkMode());
      return;
    }
    const m = ensureMetrics();
    ctx.setTransform(m.dpr, 0, 0, m.dpr, 0, 0);
    const isDark = isDarkMode();
    const pal = getCleanLabelColors(isDark);
    drawStaticBackdrop(ctx, m.width, m.height, isDark);

    const rect = {
      x: 0,
      y: m.topSafe,
      w: m.width,
      h: Math.max(120, m.height - m.topSafe - m.bottomSafe)
    };

    const render3DInto = (targetRect, opts = {}) => {
      const cam = currentCam();
      ctx.save();
      ctx.beginPath();
      ctx.rect(targetRect.x, targetRect.y, targetRect.w, targetRect.h);
      ctx.clip();
      let res = null;
      if (state.activeMode === 'mode1') res = renderMode1Impulse(ctx, targetRect, state, cam, { isDark, ...opts });
      else if (state.activeMode === 'mode2') res = renderMode2Collision1D(ctx, targetRect, state, cam, { isDark, ...opts });
      else if (state.activeMode === 'mode3') res = renderMode3Collision2D(ctx, targetRect, state, cam, { isDark, ...opts });
      else if (state.activeMode === 'mode4') res = renderMode4Ballistic(ctx, targetRect, state, cam, { isDark, ...opts });
      if (res && res.fellBack) {
        fellBackToDiagram = true;
        sharedControls?.handleWebGLFallback?.(true);
        renderModeDiagram2D(ctx, targetRect, state, {
          isDark,
          compact: targetRect.w < 540,
          setScrubber: (sr) => { diagramScrubberRect = sr; },
          ...opts
        });
      }
      ctx.restore();
    };

    diagramScrubberRect = null;
    last3dPaneRect = null;
    fellBackToDiagram = false;

    if (state.viewMode === 'diagram') {
      renderModeDiagram2D(ctx, rect, state, {
        isDark,
        compact: rect.w < 540,
        setScrubber: (sr) => { diagramScrubberRect = sr; }
      });
    } else if (state.viewMode === 'compare') {
      const sv = getActiveParamSubview(state);
      const isShared1B = sv === '1B';
      const isShared4B = sv === '4B';
      const bottomPanelH = isShared1B
        ? Math.min(148, Math.max(96, Math.round(rect.h * 0.28)))
        : (isShared4B ? 82 : 0);
      const panesRect = bottomPanelH > 0
        ? { x: rect.x, y: rect.y, w: rect.w, h: Math.max(120, rect.h - bottomPanelH - 8) }
        : rect;
      const sideBySide = panesRect.w >= 768;
      const r3d = sideBySide
        ? { x: panesRect.x, y: panesRect.y, w: Math.floor(panesRect.w * 0.5), h: panesRect.h }
        : { x: panesRect.x, y: panesRect.y, w: panesRect.w, h: Math.floor(panesRect.h * 0.5) };
      const rDiag = sideBySide
        ? { x: panesRect.x + Math.floor(panesRect.w * 0.5), y: panesRect.y, w: Math.ceil(panesRect.w * 0.5), h: panesRect.h }
        : { x: panesRect.x, y: panesRect.y + Math.floor(panesRect.h * 0.5), w: panesRect.w, h: Math.ceil(panesRect.h * 0.5) };
      last3dPaneRect = r3d;

      render3DInto(r3d, { hideBottomPanel: isShared1B || isShared4B, compact: true });
      renderModeDiagram2D(ctx, rDiag, state, {
        isDark,
        compact: true,
        hideBottomPanel: isShared1B || isShared4B,
        hideHeader: true
      });

      ctx.save();
      ctx.strokeStyle = isDark ? 'rgba(148, 163, 184, 0.36)' : 'rgba(15, 23, 42, 0.24)';
      ctx.lineWidth = 1.25;
      ctx.beginPath();
      if (sideBySide) {
        ctx.moveTo(rDiag.x, panesRect.y); ctx.lineTo(rDiag.x, panesRect.y + panesRect.h);
      } else {
        ctx.moveTo(panesRect.x, rDiag.y); ctx.lineTo(panesRect.x + panesRect.w, rDiag.y);
      }
      ctx.stroke();
      ctx.restore();

      // Bottom-right corner badges with >= 14px breathing room from divider/edges
      drawCleanLabel(ctx, 'จำลอง', r3d.x + r3d.w - 14, r3d.y + r3d.h - 14, r3d, {
        isDark, align: 'right', tier: 'secondary', fontSize: 10.5, weight: '700', palette: pal
      });
      drawCleanLabel(ctx, 'Diagram', rDiag.x + rDiag.w - 14, rDiag.y + rDiag.h - 14, rDiag, {
        isDark, align: 'right', tier: 'secondary', fontSize: 10.5, weight: '700', palette: pal
      });

      // Shared full-width bottom strip for 1B F-t scrubber or 4B conservation bars
      if (isShared1B) {
        const preset = WALL_PRESETS[state.wallType === 'crumple' ? 'crumple' : 'concrete'];
        const params = {
          wallType: preset.id,
          massKg: state.massKg ?? 1000,
          uMs: state.uMs ?? 15,
          restitution: state.restitution ?? preset.restitution,
          deltaTSec: state.deltaTSec ?? preset.deltaTSec,
          maxDeformM: preset.maxDeformM,
          dangerThresholdN: preset.dangerThresholdN
        };
        const simData = evaluateImpulseTimeline(state.impulseProgress ?? 0, { ...params, g: state.g });
        diagramScrubberRect = drawImpulseForceGraph(
          ctx,
          { x: rect.x + 56, y: panesRect.y + panesRect.h + 12, w: Math.max(140, rect.w - 84), h: Math.max(60, bottomPanelH - 36) },
          params,
          simData,
          { isDark, pal, compact: rect.w < 540 }
        );
      } else if (isShared4B) {
        const sim4 = evaluateBallisticAt(state.simTime4 ?? 0, {
          bulletMassKg: (state.bulletMassG ?? 20) / 1000,
          blockMassKg: state.blockMassKg ?? 1.98,
          bulletSpeedMs: state.bulletSpeedMs ?? 300,
          ropeLengthM: state.pendulumLenM ?? 1.5,
          g: state.g
        });
        drawBallisticDiagnosticPanel(
          ctx,
          { x: rect.x + 20, y: panesRect.y + panesRect.h + 6, w: Math.max(180, rect.w - 40), h: bottomPanelH - 8 },
          sim4,
          { isDark, pal, compact: rect.w < 540 }
        );
      }
    } else {
      last3dPaneRect = rect;
      render3DInto(rect);
    }

    if (state.splitActive && panelCharts && !panelCharts.hidden) {
      renderLiveCharts(state, isDark);
    }
    if (miniCard && !miniCard.hidden && !miniCard.classList.contains('is-collapsed') && miniCanvas) {
      renderMiniChart(miniCanvas, state, { view: miniView, isDark });
    }
  }

  function renderSubViewBar() {
    const bar = document.getElementById('mcSubViewBar');
    if (!bar) return;
    const list = SUB_VIEWS[state.activeMode] || [];
    bar.hidden = list.length === 0;
    const activeKey = getActiveParamSubview(state);
    bar.innerHTML = '';
    list.forEach((item) => {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = `pl-chip-btn${activeKey === item.key ? ' is-active' : ''}`;
      btn.setAttribute('data-subview', item.key);
      btn.setAttribute('aria-pressed', String(activeKey === item.key));
      btn.textContent = (state.viewMode === 'diagram' || fellBackToDiagram)
        ? item.label.replace(/\s*3D$/i, '')
        : item.label;
      btn.addEventListener('click', () => {
        if (state.activeMode === 'mode1') state.mode1SubView = item.key;
        else if (state.activeMode === 'mode2') {
          state.mode2SubView = item.key;
          if (!state.playing) state.simTime2 = 0;
        }
        else if (state.activeMode === 'mode3') state.mode3SubView = item.key;
        else if (state.activeMode === 'mode4') state.mode4SubView = item.key;
        syncSidebarParamGroups();
        renderSubViewBar();
        renderQuickControls();
        syncMiniChartUi();
        invalidateMetrics();
        updateHudAndReadouts();
        drawCurrent();
      });
      bar.appendChild(btn);
    });
    invalidateMetrics();
  }

  function syncSidebarParamGroups() {
    const isCharts = state.activeMode === 'charts';
    document.body.classList.toggle('is-charts-mode', isCharts);
    if (chartsParamSwitch) chartsParamSwitch.hidden = !isCharts;
    if (chartsParamWrap) chartsParamWrap.hidden = !isCharts;
    const sv = isCharts ? chartsParamGroup : getActiveParamSubview(state);
    document.querySelectorAll('[data-chart-param]').forEach((b) => {
      const act = b.getAttribute('data-chart-param') === chartsParamGroup;
      b.classList.toggle('is-active', act);
      b.setAttribute('aria-pressed', String(act));
    });
    const isChartsMode2 = chartsParamGroup === '2A' || chartsParamGroup === '2B' || chartsParamGroup === '2';
    const focusId = isChartsMode2 ? 'mcChartRestitution'
      : (chartsParamGroup === '3A' || chartsParamGroup === '3B') ? 'mcChartAngle2D'
        : chartsParamGroup === '4' ? 'mcChartBallistic' : 'mcChartImpulse';
    document.querySelectorAll('#panelCharts .pl-chart-card').forEach((card) => {
      card.classList.toggle('is-chart-focus', Boolean(card.querySelector(`#${focusId}`)));
    });
    document.querySelectorAll('.pl-subview-group').forEach((grp) => {
      const tag = grp.getAttribute('data-param-subview');
      let show = false;
      if (tag === '1' && (sv === '1' || sv === '1A' || sv === '1B')) show = true;
      else if (tag === '2A' && sv === '2A') show = true;
      else if (tag === '2B' && sv === '2B') show = true;
      else if (tag === '3A' && sv === '3A') show = true;
      else if (tag === '3B' && sv === '3B') show = true;
      else if (tag === '4' && (sv === '4' || sv === '4A' || sv === '4B')) show = true;
      grp.hidden = !show;
    });
  }

  function syncControlsFromState() {
    const setRange = (id, val, text) => {
      const el = document.getElementById(id);
      if (el) el.value = String(val);
      const valEl = document.getElementById(`${id}Val`);
      if (valEl) valEl.textContent = text;
    };
    const eTag = (v) => {
      const n = Number(v);
      if (n >= 0.99) return `${n.toFixed(2)} (ยืดหยุ่นสมบูรณ์)`;
      if (n <= 0.01) return `${n.toFixed(2)} (ชนติดกัน)`;
      return `${n.toFixed(2)} (บางส่วน)`;
    };
    setRange('slMassKg', state.massKg, `${Number(state.massKg).toLocaleString()} kg`);
    setRange('slUMs', state.uMs, `${state.uMs} m/s`);
    setRange('slDeltaT', state.deltaTSec, `${Number(state.deltaTSec).toFixed(2)} s`);
    setRange('slRestitution', state.restitution, eTag(state.restitution));
    document.querySelectorAll('[data-wall-type]').forEach((b) => {
      const act = b.getAttribute('data-wall-type') === state.wallType;
      b.classList.toggle('is-active', act);
      b.setAttribute('aria-pressed', String(act));
    });

    setRange('slM1', state.m1, `${Number(state.m1).toFixed(1)} kg`);
    setRange('slM2', state.m2, `${Number(state.m2).toFixed(1)} kg`);
    setRange('slU1', state.u1, `${Number(state.u1).toFixed(1)} m/s`);
    setRange('slU2', state.u2, `${Number(state.u2).toFixed(1)} m/s`);
    setRange('slRestitution1d', state.restitution1d, eTag(state.restitution1d));
    document.querySelectorAll('[data-preset1d]').forEach((b) => {
      const p = PRESETS_1D[b.getAttribute('data-preset1d')];
      const act = Boolean(p && Math.abs(state.m1 - p.m1) < 1e-4 && Math.abs(state.m2 - p.m2) < 1e-4 && Math.abs(state.u1 - p.u1) < 1e-4 && Math.abs(state.u2 - p.u2) < 1e-4 && Math.abs(state.restitution1d - p.e) < 1e-4);
      b.classList.toggle('is-active', act);
      b.setAttribute('aria-pressed', String(act));
    });

    setRange('slExpM1', state.expM1, `${Number(state.expM1).toFixed(1)} kg`);
    setRange('slExpM2', state.expM2, `${Number(state.expM2).toFixed(1)} kg`);
    setRange('slSpringE', state.springEnergyJ, `${state.springEnergyJ} J`);

    setRange('slBRatio', state.bRatio, Number(state.bRatio).toFixed(2));
    setRange('slU1_2d', state.u1_2d, `${Number(state.u1_2d).toFixed(1)} m/s`);
    setRange('slM1_2d', state.m1_2d, `${Number(state.m1_2d).toFixed(1)} kg`);
    setRange('slM2_2d', state.m2_2d, `${Number(state.m2_2d).toFixed(1)} kg`);
    setRange('slRestitution2d', state.restitution2d, eTag(state.restitution2d));

    setRange('slCradleLift', state.cradleLift, `${state.cradleLift} ลูก`);
    document.querySelectorAll('[data-cradle-mode]').forEach((b) => {
      const act = b.getAttribute('data-cradle-mode') === state.cradleMode;
      b.classList.toggle('is-active', act);
      b.setAttribute('aria-pressed', String(act));
    });

    setRange('slBulletMass', state.bulletMassG, `${state.bulletMassG} g`);
    setRange('slBlockMass', state.blockMassKg, `${Number(state.blockMassKg).toFixed(2)} kg`);
    setRange('slBulletSpeed', state.bulletSpeedMs, `${state.bulletSpeedMs} m/s`);
    setRange('slPendulumLen', state.pendulumLenM, `${Number(state.pendulumLenM).toFixed(2)} m`);

    syncAdvancedBadgesFromState();

    const syncChk = (idA, idB, val) => {
      const a = document.getElementById(idA);
      const b = document.getElementById(idB);
      if (a) a.checked = val;
      if (b) b.checked = val;
    };
    syncChk('chkShowVel', 'popShowVel', state.layers.showVelocityVec);
    syncChk('chkShowMom', 'popShowMom', state.layers.showMomentumVec);
    syncChk('chkShowForce', 'popShowForce', state.layers.showForceVec);
    syncChk('chkShowSecondary', 'popShowSecondary', state.layers.showSecondaryLabels);
    syncChk('chkShowMechBar', 'popShowMechBar', state.layers.showMechBar);

    if (speedBtn) speedBtn.textContent = `${SPEEDS[state.speedIdx]}×`;
    playBtn?.classList.toggle('is-playing', state.playing);
    playBtn?.setAttribute('aria-pressed', String(state.playing));
    playBtn?.setAttribute('aria-label', state.playing ? 'หยุดชั่วคราว' : 'เล่นการจำลอง');
    syncRangeSliderFills(document);
  }

  function renderQuickControls() {
    if (!quickWrap || !quickBar) return;
    const isNarrow = window.innerWidth < 1100;
    const show = isNarrow && quickBarOpen && state.activeMode !== 'charts';
    const wasOpen = Boolean(panelStage?.classList.contains('pl-quick-open'));
    quickWrap.hidden = !show;
    panelStage?.classList.toggle('pl-quick-open', show);
    if (wasOpen !== show) invalidateMetrics();
    quickToggleBtn?.setAttribute('aria-expanded', String(show));
    if (!show) return;

    const sv = getActiveParamSubview(state);
    const slider = (key, label, min, max, step, val, fmt) => (
      `<div class="pl-quick-slider"><label for="qq_${key}">${label}</label>` +
      `<input id="qq_${key}" type="range" data-qq-key="${key}" min="${min}" max="${max}" step="${step}" value="${val}">` +
      `<span class="pl-quick-val" id="qqv_${key}">${fmt(val)}</span></div>`
    );

    let html = '';
    if (sv === '1A' || sv === '1B') {
      html = `<div class="pl-quick-row">` +
        `<button type="button" class="pl-quick-btn${state.wallType === 'concrete' ? ' is-active' : ''}" data-qq-wall="concrete">กำแพงแข็ง</button>` +
        `<button type="button" class="pl-quick-btn${state.wallType === 'crumple' ? ' is-active' : ''}" data-qq-wall="crumple">โซนยุบตัว</button>` +
        `</div>` +
        slider('deltaTSec', 'เวลา Δt', 0.02, 0.45, 0.01, state.deltaTSec, (v) => `${Number(v).toFixed(2)} s`) +
        slider('restitution', 'คืนตัว e', 0, 1, 0.05, state.restitution, (v) => Number(v).toFixed(2)) +
        `<p class="pl-quick-hint">e = |v|/|u| : 0 ติดกำแพง, 1 เด้งเร็วเท่าเดิม</p>` +
        slider('uMs', 'ความเร็ว u', 4, 30, 1, state.uMs, (v) => `${v} m/s`);
    } else if (sv === '2A') {
      html = `<div class="pl-quick-row">` +
        `<button type="button" class="pl-quick-btn" data-qq-preset1d="equal-elastic">มวลเท่ากัน</button>` +
        `<button type="button" class="pl-quick-btn" data-qq-preset1d="heavy-hits-light">ใหญ่ชนเบา</button>` +
        `<button type="button" class="pl-quick-btn" data-qq-preset1d="sticky-inelastic">ติดกัน e=0</button>` +
        `</div>` +
        slider('restitution1d', 'คืนตัว e', 0, 1, 0.05, state.restitution1d, (v) => Number(v).toFixed(2)) +
        `<p class="pl-quick-hint">e = (v₂−v₁)/(u₁−u₂) : 0 ติดกัน, 1 ยืดหยุ่นสมบูรณ์</p>` +
        slider('m1', 'มวล m₁', 0.5, 10, 0.5, state.m1, (v) => `${Number(v).toFixed(1)} kg`);
    } else if (sv === '2B') {
      html = slider('expM1', 'มวล m₁', 0.5, 10, 0.5, state.expM1, (v) => `${Number(v).toFixed(1)} kg`) +
        slider('expM2', 'มวล m₂', 0.5, 10, 0.5, state.expM2, (v) => `${Number(v).toFixed(1)} kg`) +
        slider('springEnergyJ', 'สปริง E', 4, 80, 2, state.springEnergyJ, (v) => `${v} J`);
    } else if (sv === '3A') {
      html = `<div class="pl-quick-row">` +
        `<button type="button" class="pl-quick-btn" data-qq-rightangle="1">ตั้งค่ามุมฉาก 90°</button>` +
        `</div>` +
        slider('bRatio', 'เยื้องศูนย์ b', -0.92, 0.92, 0.02, state.bRatio, (v) => Number(v).toFixed(2)) +
        slider('restitution2d', 'คืนตัว e', 0, 1, 0.05, state.restitution2d, (v) => Number(v).toFixed(2)) +
        `<p class="pl-quick-hint">e = (v₂ₙ−v₁ₙ)/(u₁ₙ−u₂ₙ) เฉพาะแนว n̂ • เมื่อ e=0, b&gt;0 ลูกแยกเฉียงไม่ติดกัน</p>` +
        slider('u1_2d', 'ความเร็ว u₁', 1.5, 8.0, 0.5, state.u1_2d, (v) => `${Number(v).toFixed(1)} m/s`);
    } else if (sv === '3B') {
      html = `<div class="pl-quick-row">` +
        `<button type="button" class="pl-quick-btn${state.cradleMode === 'real' ? ' is-active' : ''}" data-qq-cradle="real">ของจริง</button>` +
        `<button type="button" class="pl-quick-btn${state.cradleMode === 'hypothetical-wrong' ? ' is-active' : ''}" data-qq-cradle="hypothetical-wrong">สมมติฐานผิด</button>` +
        `</div>` +
        slider('cradleLift', 'ง้างกี่ลูก', 1, 4, 1, state.cradleLift, (v) => `${v} ลูก`);
    } else {
      html = slider('bulletSpeedMs', 'ความเร็ว u', 100, 550, 10, state.bulletSpeedMs, (v) => `${v} m/s`) +
        slider('bulletMassG', 'มวลกระสุน m', 5, 80, 5, state.bulletMassG, (v) => `${v} g`) +
        slider('blockMassKg', 'มวลไม้ M', 0.5, 5, 0.02, state.blockMassKg, (v) => `${Number(v).toFixed(2)} kg`);
    }
    quickBar.innerHTML = html + `<div class="pl-quick-row"><button type="button" class="pl-quick-sheet-btn" data-qq-open-sheet="1">ปรับค่าทั้งหมด</button></div>`;

    quickBar.querySelector('[data-qq-open-sheet]')?.addEventListener('click', () => goldenUx.openBottomSheet());

    quickBar.querySelectorAll('input[data-qq-key]').forEach((inp) => {
      const k = inp.getAttribute('data-qq-key');
      inp.addEventListener('input', () => {
        state[k] = Number(inp.value);
        recordMissionAttempt();
        syncControlsFromState();
        const ve = document.getElementById(`qqv_${k}`);
        if (ve) {
          if (k === 'deltaTSec') ve.textContent = `${Number(state[k]).toFixed(2)} s`;
          else if (k === 'restitution' || k === 'restitution1d' || k === 'restitution2d' || k === 'bRatio') ve.textContent = Number(state[k]).toFixed(2);
          else if (k === 'uMs' || k === 'bulletSpeedMs') ve.textContent = `${state[k]} m/s`;
          else if (k === 'u1_2d') ve.textContent = `${Number(state[k]).toFixed(1)} m/s`;
          else if (k === 'springEnergyJ') ve.textContent = `${state[k]} J`;
          else if (k === 'bulletMassG') ve.textContent = `${state[k]} g`;
          else if (k === 'blockMassKg') ve.textContent = `${Number(state[k]).toFixed(2)} kg`;
          else if (k === 'cradleLift') ve.textContent = `${state[k]} ลูก`;
          else ve.textContent = `${Number(state[k]).toFixed(1)} kg`;
        }
        updateHudAndReadouts();
        drawCurrent();
      });
    });
    quickBar.querySelectorAll('[data-qq-wall]').forEach((b) => b.addEventListener('click', () => {
      const wt = b.getAttribute('data-qq-wall');
      state.wallType = wt;
      state.deltaTSec = WALL_PRESETS[wt].deltaTSec;
      state.restitution = WALL_PRESETS[wt].restitution;
      state.impulseProgress = 0;
      recordMissionAttempt();
      syncControlsFromState(); renderQuickControls(); updateHudAndReadouts(); drawCurrent();
    }));
    quickBar.querySelectorAll('[data-qq-preset1d]').forEach((b) => b.addEventListener('click', () => {
      const p = PRESETS_1D[b.getAttribute('data-qq-preset1d')];
      if (!p) return;
      Object.assign(state, { m1: p.m1, m2: p.m2, u1: p.u1, u2: p.u2, restitution1d: p.e, simTime2: 0 });
      recordMissionAttempt();
      syncControlsFromState(); renderQuickControls(); updateHudAndReadouts(); drawCurrent();
    }));
    quickBar.querySelectorAll('[data-qq-rightangle]').forEach((b) => b.addEventListener('click', () => {
      Object.assign(state, { m1_2d: 1.0, m2_2d: 1.0, restitution2d: 1.0, bRatio: 0.55, simTime3A: 0 });
      recordMissionAttempt();
      syncControlsFromState(); renderQuickControls(); updateHudAndReadouts(); drawCurrent();
    }));
    quickBar.querySelectorAll('[data-qq-cradle]').forEach((b) => b.addEventListener('click', () => {
      state.cradleMode = b.getAttribute('data-qq-cradle');
      state.simTime3B = 0;
      recordMissionAttempt();
      syncControlsFromState(); renderQuickControls(); updateHudAndReadouts(); drawCurrent();
    }));
    syncRangeSliderFills(quickBar);
  }

  function updateHudAndReadouts() {
    const sum = computeDynamicMechanismSummary(state);
    const titleEl = document.getElementById('mcMechTitle');
    const formulaEl = document.getElementById('mcMechFormula');
    const bodyEl = document.getElementById('mcMechBody');
    if (titleEl) titleEl.textContent = sum.titleTh;
    if (formulaEl) {
      const fTex = sum.formulaTex || '';
      if (fTex !== lastFormulaTex) {
        lastFormulaTex = fTex;
        if (fTex) {
          formulaEl.innerHTML = renderOfflineTexToHtml(fTex, false);
          formulaEl.hidden = false;
        } else {
          formulaEl.textContent = '';
          formulaEl.hidden = true;
        }
      }
    }
    if (bodyEl) {
      const bKey = sum.bodyTex || sum.bodyTh || '';
      if (bKey !== lastBodyKey) {
        lastBodyKey = bKey;
        if (sum.bodyTex) bodyEl.innerHTML = renderOfflineMixedHtml(sum.bodyTex);
        else bodyEl.textContent = sum.bodyTh || '';
      }
    }
    syncMechToggleBtn();

    if (dockStatus) {
      const sv = getActiveParamSubview(state);
      if (sv === '1A' || sv === '1B') {
        const tl = evaluateImpulseTimeline(state.impulseProgress ?? 0, { wallType: state.wallType, massKg: state.massKg, uMs: state.uMs, restitution: state.restitution, deltaTSec: state.deltaTSec, g: state.g });
        const fShow = tl.phase === 'impact' ? `F(t) ${(tl.forceMag / 1000).toFixed(1)}` : `F<sub>max</sub> ${(tl.summary.fMaxMag / 1000).toFixed(1)}`;
        dockStatus.innerHTML = `Δt ${tl.summary.deltaTSec.toFixed(2)} s • ${fShow} kN`;
      } else if (sv === '2A') {
        const s = solveCollision1D({ m1: state.m1, m2: state.m2, u1: state.u1, u2: state.u2, e: state.restitution1d });
        dockStatus.innerHTML = `e ${s.e.toFixed(2)} • E<sub>k</sub> ${s.ekRetainedPct.toFixed(0)}%`;
      } else if (sv === '2B') {
        const s = solveExplosion1D({ m1: state.expM1, m2: state.expM2, springEnergyJ: state.springEnergyJ });
        dockStatus.innerHTML = `Σp 0.00 • |v<sub>1</sub>/v<sub>2</sub>| ${s.speedRatio.toFixed(1)}×`;
      } else if (sv === '3A') {
        const s = solveCollision2D({ m1: state.m1_2d, m2: state.m2_2d, u1: state.u1_2d, bRatio: state.bRatio, e: state.restitution2d });
        const isHeadOnStop = Math.abs(s.bRatio) <= 0.03 && s.speed1 <= 1e-4;
        dockStatus.textContent = isHeadOnStop
          ? `ชนตรง (v₁=0) • b ${s.bRatio.toFixed(2)}`
          : `มุม ${s.sepAngleDeg.toFixed(1)}° • b ${s.bRatio.toFixed(2)}`;
      } else if (sv === '3B') {
        const s = solveNewtonsCradle({ liftCount: state.cradleLift, mode: state.cradleMode, g: state.g });
        dockStatus.innerHTML = `ออก ${s.outCount} ลูก • E<sub>k</sub> ${s.ekRatioPct.toFixed(0)}%`;
      } else {
        const s = solveBallisticPendulum({ bulletMassKg: state.bulletMassG / 1000, blockMassKg: state.blockMassKg, bulletSpeedMs: state.bulletSpeedMs, ropeLengthM: state.pendulumLenM, g: state.g });
        dockStatus.textContent = s.exceedsHorizontal
          ? `เชือกเริ่มหย่อน (h > L) • V ${s.vAfterEmbed.toFixed(2)} m/s`
          : `h ${(s.maxHeightM * 100).toFixed(1)} cm • V ${s.vAfterEmbed.toFixed(2)} m/s`;
      }
    }

    const progressEl = document.getElementById('mcMissionProgress');
    if (progressEl) progressEl.textContent = `ภารกิจสำเร็จ ${completedMissions.size}/${LAB_MISSIONS.length}`;

    if (activeMissionId) {
      const svNow = getActiveParamSubview(state);
      missionHud?.classList.toggle('pl-hud-top-left', svNow === '1B' || svNow === '4B');
      const m = LAB_MISSIONS.find((x) => x.id === activeMissionId);
      const ev = evaluateMission(activeMissionId, state);
      if (m && ev) {
        if (ev.completed) {
          const assisted = isMissionAssisted(LAB_KEY, m.id);
          if (!assisted) {
            completedMissions.add(m.id);
            saveMissions();
          }
          recordMissionComplete(LAB_KEY, m.id, { solvedBySelf: !assisted });
          if (!missionSolvedExplain && m.solveExplanationTh) missionSolvedExplain = m.solveExplanationTh;
        }
        if (progressEl) progressEl.textContent = `ภารกิจสำเร็จ ${completedMissions.size}/${LAB_MISSIONS.length}`;
        document.getElementById('mcMissionHudTitle').textContent = m.titleTh;
        document.getElementById('mcMissionHudGoal').textContent = m.goalTh;
        document.getElementById('mcMissionHudHint').textContent = m.hintTh;
        const passCount = ev.checks.filter((c) => c.pass).length;
        document.getElementById('mcMissionHudBadge').textContent = `ขั้นตอนย่อย ${passCount}/${ev.checks.length}`;
        const solveBtn = document.getElementById('mcMissionSolveBtn');
        if (solveBtn) solveBtn.disabled = !(ev.completed || canUnlockMissionSolve({ attempts: missionAttempts, hintViewed: missionHintViewed }));
        const expEl = document.getElementById('mcMissionHudExplain');
        if (expEl) {
          expEl.textContent = missionSolvedExplain;
          expEl.hidden = !missionSolvedExplain;
        }
        const ul = document.getElementById('mcMissionHudChecks');
        ul.innerHTML = '';
        ev.checks.forEach((c) => {
          const li = document.createElement('li');
          li.className = c.pass ? 'is-pass' : '';
          li.textContent = `${c.pass ? '[ผ่าน] ' : ''}${c.label}`;
          ul.appendChild(li);
        });
        renderMissionsList();
      }
    }
  }

  function renderMissionsList() {
    const host = document.getElementById('mcMissionList');
    if (!host) return;
    host.innerHTML = '';
    LAB_MISSIONS.forEach((m) => {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = `pl-mission-btn${completedMissions.has(m.id) ? ' is-done' : ''}`;
      const strong = document.createElement('strong');
      strong.textContent = m.titleTh;
      const small = document.createElement('small');
      small.textContent = completedMissions.has(m.id) ? 'สำเร็จแล้ว • แตะเพื่อทบทวน' : m.goalTh;
      btn.append(strong, small);
      btn.addEventListener('click', () => {
        activeMissionId = m.id;
        missionAttempts = 0;
        missionHintViewed = false;
        missionSolvedExplain = '';
        if (missionHud) missionHud.hidden = false;
        setMechBarVisible(false);
        document.getElementById('mcMissionHudHint').hidden = true;
        const expEl = document.getElementById('mcMissionHudExplain');
        if (expEl) { expEl.textContent = ''; expEl.hidden = true; }
        if (m.startPatch && !completedMissions.has(m.id)) {
          clearMissionAssisted(LAB_KEY, m.id);
          Object.assign(state, m.startPatch);
          syncControlsFromState();
        }
        expandTouchedAdvanced(m.startPatch || {});
        if (m.solvePatch.activeMode) switchMode(m.solvePatch.activeMode, true);
        if (window.innerWidth < 1100) document.getElementById('ggSidebarCloseBtn')?.click();
        updateHudAndReadouts();
      });
      host.appendChild(btn);
    });
  }

  function renderScenariosList() {
    const host = document.getElementById('mcScenarioList');
    if (!host) return;
    host.innerHTML = '';
    QUICK_SCENARIOS.forEach((sc) => {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'pl-preset-btn';
      const strong = document.createElement('strong');
      strong.textContent = sc.titleTh;
      const small = document.createElement('small');
      small.textContent = sc.descTh;
      btn.append(strong, small);
      btn.addEventListener('click', () => {
        Object.assign(state, sc.patch);
        expandTouchedAdvanced(sc.patch);
        if (sc.patch.activeMode) switchMode(sc.patch.activeMode, false);
        syncControlsFromState();
        syncSidebarParamGroups();
        renderSubViewBar();
        renderQuickControls();
        updateHudAndReadouts();
        drawCurrent();
        if (window.innerWidth < 1100) document.getElementById('ggSidebarCloseBtn')?.click();
      });
      host.appendChild(btn);
    });
  }

  function switchMode(mode, keepMission = false) {
    goldenUx.closePopover();
    state.activeMode = mode;
    if (!keepMission && mode === 'charts' && state.splitActive) setSplitMode(false);

    document.querySelectorAll('[role="tab"][data-mode]').forEach((tab) => {
      const active = tab.getAttribute('data-mode') === mode;
      tab.setAttribute('aria-selected', String(active));
    });

    if (panelStage) panelStage.hidden = mode === 'charts';
    if (panelCharts) panelCharts.hidden = mode !== 'charts' && !state.splitActive;

    syncSidebarParamGroups();
    renderSubViewBar();
    renderQuickControls();
    syncMiniChartUi();
    updateHudAndReadouts();
    invalidateMetrics();
    drawCurrent();
  }

  function setSplitMode(active) {
    if (active && window.innerWidth < 1100) {
      switchMode('charts');
      return;
    }
    const next = Boolean(active) && window.innerWidth >= 1100;
    state.splitActive = next;
    document.body.classList.toggle('pl-split-active', next);
    splitBtn?.setAttribute('aria-pressed', String(next));
    splitBtn?.classList.toggle('is-active', next);
    if (next) {
      if (state.activeMode === 'charts') state.activeMode = 'mode1';
      if (panelStage) panelStage.hidden = false;
      if (panelCharts) panelCharts.hidden = false;
      setMechBarVisible(false);
      document.getElementById('ggSidebarCloseBtn')?.click();
    } else if (panelCharts && state.activeMode !== 'charts') {
      panelCharts.hidden = true;
    }
    syncMiniChartUi();
    invalidateMetrics();
    drawCurrent();
  }

  // Auto-exit Split 50:50 on narrow viewports (< 1100px)
  const splitMq = window.matchMedia('(max-width: 1099px)');
  splitMq.addEventListener?.('change', (e) => {
    if (e.matches && state.splitActive) setSplitMode(false);
  });

  // Strict On-Demand rAF Loop (Zero-Idle-GPU)
  let rafId = 0;
  let lastTs = 0;

  function stepAnimation(ts) {
    if (!state.playing) {
      rafId = 0;
      lastTs = 0;
      return;
    }
    if (!lastTs) lastTs = ts;
    const rawDt = Math.min(0.05, Math.max(0.001, (ts - lastTs) / 1000));
    lastTs = ts;
    const dt = rawDt * SPEEDS[state.speedIdx];

    const stepMode = state.activeMode === 'charts'
      ? ((chartsParamGroup === '2A' || chartsParamGroup === '2B' || chartsParamGroup === '2') ? 'mode2' : (chartsParamGroup === '3A' || chartsParamGroup === '3B') ? 'mode3' : chartsParamGroup === '4' ? 'mode4' : 'mode1')
      : state.activeMode;

    if (stepMode === 'mode1') {
      state.impulseProgress += dt * 0.24;
      if (state.impulseProgress > 1.0) state.impulseProgress = 0.0;
    } else if (stepMode === 'mode2') {
      if (state.mode2SubView === '2B') {
        state.simTime2 = (state.simTime2 + dt * 0.9) % 2.8;
      } else {
        const ev = evaluateAirTrackAt(0, { m1: state.m1, m2: state.m2, u1: state.u1, u2: state.u2, e: state.restitution1d });
        state.simTime2 = (state.simTime2 + dt * 0.95) % (ev.loopPeriodSec || 3.0);
      }
    } else if (stepMode === 'mode3') {
      if (state.mode3SubView === '3B' || chartsParamGroup === '3B') {
        state.simTime3B += dt;
      } else {
        const ev = evaluateCollision2DAt(0, { m1: state.m1_2d, m2: state.m2_2d, u1: state.u1_2d, bRatio: state.bRatio, e: state.restitution2d });
        state.simTime3A = (state.simTime3A + dt * 0.95) % (ev.loopPeriodSec || 2.8);
      }
    } else if (stepMode === 'mode4') {
      const ev = evaluateBallisticAt(0, {
        bulletMassKg: state.bulletMassG / 1000,
        blockMassKg: state.blockMassKg,
        bulletSpeedMs: state.bulletSpeedMs,
        ropeLengthM: state.pendulumLenM,
        g: state.g
      });
      state.simTime4 = (state.simTime4 + dt * 0.85) % (ev.cyclePeriodSec || 3.2);
    }

    drawCurrent();
    if (!lastHudSyncTs || ts - lastHudSyncTs >= 80) {
      lastHudSyncTs = ts;
      updateHudAndReadouts();
    }
    rafId = requestAnimationFrame(stepAnimation);
  }

  function setPlaying(play) {
    state.playing = Boolean(play);
    playBtn?.classList.toggle('is-playing', state.playing);
    playBtn?.setAttribute('aria-pressed', String(state.playing));
    playBtn?.setAttribute('aria-label', state.playing ? 'หยุดชั่วคราว' : 'เล่นการจำลอง');
    if (state.playing && !rafId) {
      lastTs = 0;
      rafId = requestAnimationFrame(stepAnimation);
    } else if (!state.playing && rafId) {
      cancelAnimationFrame(rafId);
      rafId = 0;
      lastTs = 0;
    }
  }

  // Bind Top Tabs
  document.querySelectorAll('[role="tab"][data-mode]').forEach((tab) => {
    tab.addEventListener('click', () => {
      switchMode(tab.getAttribute('data-mode'));
    });
  });

  // Bind Sidebar Sub-tabs
  document.querySelectorAll('.pl-sb-tab').forEach((btn) => {
    btn.addEventListener('click', () => {
      goldenUx.closePopover();
      const target = btn.getAttribute('data-sb-tab');
      document.querySelectorAll('.pl-sb-tab').forEach((b) => {
        const active = b === btn;
        b.classList.toggle('is-active', active);
        b.setAttribute('aria-selected', String(active));
      });
      document.querySelectorAll('.pl-sb-pane').forEach((p) => {
        p.hidden = p.getAttribute('data-sb-pane') !== target;
      });
    });
  });

  // Bind Parameter Sliders
  const bindRange = (id, key, onAfter) => {
    const el = document.getElementById(id);
    el?.addEventListener('input', () => {
      state[key] = Number(el.value);
      recordMissionAttempt();
      onAfter?.();
      syncControlsFromState();
      updateHudAndReadouts();
      drawCurrent();
    });
  };
  bindRange('slMassKg', 'massKg');
  bindRange('slUMs', 'uMs');
  bindRange('slDeltaT', 'deltaTSec');
  bindRange('slRestitution', 'restitution');
  bindRange('slM1', 'm1');
  bindRange('slM2', 'm2');
  bindRange('slU1', 'u1');
  bindRange('slU2', 'u2');
  bindRange('slRestitution1d', 'restitution1d');
  bindRange('slExpM1', 'expM1');
  bindRange('slExpM2', 'expM2');
  bindRange('slSpringE', 'springEnergyJ');
  bindRange('slBRatio', 'bRatio');
  bindRange('slU1_2d', 'u1_2d');
  bindRange('slM1_2d', 'm1_2d');
  bindRange('slM2_2d', 'm2_2d');
  bindRange('slRestitution2d', 'restitution2d');
  bindRange('slCradleLift', 'cradleLift');
  bindRange('slBulletMass', 'bulletMassG');
  bindRange('slBlockMass', 'blockMassKg');
  bindRange('slBulletSpeed', 'bulletSpeedMs');
  bindRange('slPendulumLen', 'pendulumLenM');

  document.querySelectorAll('[data-wall-type]').forEach((b) => b.addEventListener('click', () => {
    const wt = b.getAttribute('data-wall-type');
    state.wallType = wt;
    state.deltaTSec = WALL_PRESETS[wt].deltaTSec;
    state.restitution = WALL_PRESETS[wt].restitution;
    state.impulseProgress = 0;
    recordMissionAttempt();
    syncControlsFromState();
    updateHudAndReadouts();
    drawCurrent();
  }));

  document.querySelectorAll('[data-preset1d]').forEach((b) => b.addEventListener('click', () => {
    const p = PRESETS_1D[b.getAttribute('data-preset1d')];
    if (!p) return;
    Object.assign(state, { m1: p.m1, m2: p.m2, u1: p.u1, u2: p.u2, restitution1d: p.e, simTime2: 0 });
    expandTouchedAdvanced({ u2: p.u2, restitution1d: p.e });
    recordMissionAttempt();
    syncControlsFromState();
    updateHudAndReadouts();
    drawCurrent();
  }));

  document.querySelectorAll('[data-cradle-mode]').forEach((b) => b.addEventListener('click', () => {
    state.cradleMode = b.getAttribute('data-cradle-mode');
    state.simTime3B = 0;
    recordMissionAttempt();
    syncControlsFromState();
    updateHudAndReadouts();
    drawCurrent();
  }));

  // Camera reset buttons
  document.getElementById('btnResetCam')?.addEventListener('click', () => { const d = defaultCams(); if (d[state.activeMode]) cams[state.activeMode] = d[state.activeMode]; drawCurrent(); });
  document.getElementById('btnResetCam1')?.addEventListener('click', () => { cams.mode1 = defaultCams().mode1; drawCurrent(); });
  document.getElementById('btnResetCam2')?.addEventListener('click', () => { cams.mode2 = defaultCams().mode2; drawCurrent(); });
  document.getElementById('btnResetCam3A')?.addEventListener('click', () => { cams.mode3A = defaultCams().mode3A; drawCurrent(); });
  document.getElementById('btnResetCam3B')?.addEventListener('click', () => { cams.mode3B = defaultCams().mode3B; drawCurrent(); });
  document.getElementById('btnResetCam4')?.addEventListener('click', () => { cams.mode4 = defaultCams().mode4; drawCurrent(); });

  // Layer toggles (bidirectional sync between sidebar and popover)
  const bindLayer = (idA, idB, key) => {
    const handler = (checked) => {
      state.layers[key] = checked;
      if (key === 'showMechBar') setMechBarVisible(checked);
      else syncControlsFromState();
      drawCurrent();
    };
    document.getElementById(idA)?.addEventListener('change', (e) => handler(e.target.checked));
    document.getElementById(idB)?.addEventListener('change', (e) => handler(e.target.checked));
  };
  bindLayer('chkShowVel', 'popShowVel', 'showVelocityVec');
  bindLayer('chkShowMom', 'popShowMom', 'showMomentumVec');
  bindLayer('chkShowForce', 'popShowForce', 'showForceVec');
  bindLayer('chkShowSecondary', 'popShowSecondary', 'showSecondaryLabels');
  bindLayer('chkShowMechBar', 'popShowMechBar', 'showMechBar');

  // Dock & Top Controls
  playBtn?.addEventListener('click', () => {
    if (!state.playing) recordSimInteract(LAB_KEY, 'run');
    setPlaying(!state.playing);
  });
  speedBtn?.addEventListener('click', () => {
    state.speedIdx = (state.speedIdx + 1) % SPEEDS.length;
    speedBtn.textContent = `${SPEEDS[state.speedIdx]}×`;
  });
  document.getElementById('mcResetBtn')?.addEventListener('click', () => {
    setPlaying(false);
    state.impulseProgress = 0;
    state.simTime2 = 0;
    state.simTime3A = 0;
    state.simTime3B = 0;
    state.simTime4 = 0;
    drawCurrent();
    updateHudAndReadouts();
  });
  quickToggleBtn?.addEventListener('click', () => {
    quickBarOpen = !quickBarOpen;
    if (quickBarOpen && window.innerWidth < 1100) {
      if (state.layers.showMechBar) setMechBarVisible(false);
      if (!miniCollapsed) { miniCollapsed = true; syncMiniChartUi(); }
    }
    renderQuickControls();
    invalidateMetrics();
    drawCurrent();
  });

  // Live Expandable Mini-Chart controls
  document.querySelectorAll('.pl-mini-tab').forEach((tab) => {
    tab.addEventListener('click', () => {
      miniView = tab.getAttribute('data-mini-view') || 'bars';
      syncMiniChartUi();
      drawCurrent();
    });
  });
  // View Mode Switcher (3D | Diagram | Compare), FBD Toggle & Print-Ready 2x Transparent Diagram PNG Export
  document.querySelectorAll('[data-view-mode]').forEach((btn) => {
    btn.addEventListener('click', () => {
      if (btn.disabled || btn.getAttribute('aria-disabled') === 'true') return;
      const next = btn.getAttribute('data-view-mode') || '3d';
      state.viewMode = next;
      if (next === 'compare') {
        miniCollapsed = true;
        if (tipEl) tipEl.hidden = true;
        if (state.layers.showMechBar) setMechBarVisible(false);
      }
      syncViewModeUi();
      syncMiniChartUi();
      invalidateMetrics();
      drawCurrent();
    });
  });
  const setFbd = (val) => {
    state.showFBD = Boolean(val);
    syncViewModeUi();
    drawCurrent();
  };
  fbdBtn?.addEventListener('click', () => setFbd(!state.showFBD));
  document.getElementById('chkShowFbd')?.addEventListener('change', (e) => setFbd(e.target.checked));
  document.getElementById('popShowFbd')?.addEventListener('change', (e) => setFbd(e.target.checked));

  miniCollapseBtn?.addEventListener('click', () => {
    const sv = getActiveParamSubview(state);
    if (sv === '1B' || sv === '4B') {
      if (state.activeMode === 'mode1') state.mode1SubView = '1A';
      else if (state.activeMode === 'mode4') state.mode4SubView = '4A';
      miniCollapsed = false;
      renderSubViewBar();
    } else {
      miniCollapsed = !miniCollapsed;
    }
    if (!miniCollapsed && window.innerWidth < 1100 && quickBarOpen) {
      quickBarOpen = false;
      renderQuickControls();
    }
    syncMiniChartUi();
    drawCurrent();
  });
  document.querySelectorAll('[data-chart-param]').forEach((btn) => {
    btn.addEventListener('click', () => {
      chartsParamGroup = btn.getAttribute('data-chart-param') || '1';
      syncSidebarParamGroups();
      if (state.activeMode === 'charts') renderLiveCharts({ ...state, chartsParamGroup }, isDarkMode());
    });
  });
  mechToggleBtn?.addEventListener('click', () => {
    const currentlyShown = Boolean(mechBar && !mechBar.hidden && (window.innerWidth >= 1100 || mechBar.classList.contains('is-user-shown')));
    setMechBarVisible(!currentlyShown);
    drawCurrent();
  });
  document.getElementById('mcMechCloseBtn')?.addEventListener('click', () => setMechBarVisible(false));
  splitBtn?.addEventListener('click', () => setSplitMode(!state.splitActive));

  // Display popover
  const setPopOpen = (open) => {
    if (!displayPop) return;
    displayPop.hidden = !open;
    displayBtn?.setAttribute('aria-expanded', String(open));
  };
  displayBtn?.addEventListener('click', () => setPopOpen(Boolean(displayPop?.hidden)));
  document.getElementById('mcDisplayCloseBtn')?.addEventListener('click', () => setPopOpen(false));
  document.addEventListener('pointerdown', (e) => {
    if (displayPop && !displayPop.hidden && !displayPop.contains(e.target) && !displayBtn?.contains(e.target)) {
      setPopOpen(false);
    }
  });
  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') {
      if (displayPop && !displayPop.hidden) setPopOpen(false);
      else if (state.splitActive) setSplitMode(false);
    }
  });

  // Theme & Guide
  document.getElementById('ggColorModeBtn')?.addEventListener('click', () => {
    toggleColorMode?.();
    syncThemeMeta();
    drawCurrent();
  });
  const guideDialog = document.getElementById('guideDialog');
  document.getElementById('openGuideBtn')?.addEventListener('click', () => guideDialog?.showModal?.());
  document.getElementById('closeGuideBtn')?.addEventListener('click', () => guideDialog?.close?.());

  // Mission HUD buttons
  document.getElementById('mcMissionHudCloseBtn')?.addEventListener('click', () => {
    activeMissionId = null;
    if (missionHud) missionHud.hidden = true;
  });
  document.getElementById('mcMissionHintBtn')?.addEventListener('click', () => {
    const h = document.getElementById('mcMissionHudHint');
    if (h) h.hidden = !h.hidden;
    missionHintViewed = true;
    const solveBtn = document.getElementById('mcMissionSolveBtn');
    if (solveBtn) solveBtn.disabled = !canUnlockMissionSolve({ attempts: missionAttempts, hintViewed: missionHintViewed });
  });
  document.getElementById('mcMissionSolveBtn')?.addEventListener('click', () => {
    const m = LAB_MISSIONS.find((x) => x.id === activeMissionId);
    if (!m || !canUnlockMissionSolve({ attempts: missionAttempts, hintViewed: missionHintViewed })) return;
    markMissionAssisted(LAB_KEY, m.id);
    Object.assign(state, m.solvePatch);
    expandTouchedAdvanced(m.solvePatch);
    missionSolvedExplain = m.solveExplanationTh || '';
    if (m.solvePatch.activeMode) switchMode(m.solvePatch.activeMode, true);
    syncControlsFromState();
    updateHudAndReadouts();
    drawCurrent();
  });

  // Onboarding tip
  try {
    if (tipEl && !isEmbed && state.viewMode !== 'compare' && localStorage.getItem(TIP_KEY) !== '1' && window.innerWidth >= 1100) {
      tipEl.hidden = false;
    }
  } catch { /* ignore */ }
  document.getElementById('mcTipCloseBtn')?.addEventListener('click', () => {
    if (tipEl) tipEl.hidden = true;
    try { localStorage.setItem(TIP_KEY, '1'); } catch { /* ignore */ }
  });

  const inRect = (ptX, ptY, r) => Boolean(r && ptX >= r.x && ptX <= r.x + r.w && ptY >= r.y && ptY <= r.y + r.h);

  // Natural 1:1 Turntable Drag + Mode 1B F-t Scrubber + Mode 3A Aim Handle (3D/Diagram pane-scoped!)
  let lastX = 0;
  let lastY = 0;
  canvas?.addEventListener('pointerdown', (e) => {
    if (!canvas) return;
    const r = canvas.getBoundingClientRect();
    const px = e.clientX - r.left;
    const py = e.clientY - r.top;
    const useDiagramScrub = state.viewMode !== '3d' || fellBackToDiagram;

    const scrubRect = state.activeMode === 'mode1' && state.mode1SubView === '1B'
      ? (useDiagramScrub ? diagramScrubberRect : getLastImpulseScrubberRect())
      : null;
    if (inRect(px, py, scrubRect)) {
      dragMode = 'scrub';
      setPlaying(false);
      syncTouchPolicy();
      applyScrubAt(px, scrubRect);
    } else if (state.activeMode === 'mode3' && state.mode3SubView === '3A') {
      const aim3d = state.viewMode !== 'diagram' && !fellBackToDiagram ? getLastBilliardAimHandle() : null;
      const aim2d = state.viewMode !== '3d' || fellBackToDiagram ? getLastDiagramAimHandle() : null;
      if ((aim3d && Math.hypot(px - aim3d.sx, py - aim3d.sy) < 28) || (aim2d && Math.hypot(px - aim2d.sx, py - aim2d.sy) < 28)) {
        dragMode = 'aim';
        syncTouchPolicy();
      } else if (inRect(px, py, last3dPaneRect) && sharedControls?.isTouchOrbitAllowed?.()) {
        dragMode = 'orbit';
      } else {
        dragMode = null;
      }
    } else if (inRect(px, py, last3dPaneRect) && sharedControls?.isTouchOrbitAllowed?.()) {
      dragMode = 'orbit';
    } else {
      dragMode = null;
    }
    lastX = e.clientX;
    lastY = e.clientY;
    if (dragMode) canvas.setPointerCapture?.(e.pointerId);
  });

  const applyScrubAt = (px, scrubRect) => {
    const frac = Math.max(0, Math.min(1, (px - scrubRect.x) / Math.max(1, scrubRect.w)));
    const targetTau = frac * (scrubRect.tAxisMax || 0.46);
    const tl = evaluateImpulseTimeline(0.35, {
      wallType: state.wallType,
      massKg: state.massKg,
      uMs: state.uMs,
      restitution: state.restitution,
      deltaTSec: state.deltaTSec,
      g: state.g
    });
    const localFrac = Math.max(0, Math.min(1, targetTau / Math.max(0.01, state.deltaTSec)));
    state.impulseProgress = tl.tStartImpact + localFrac * tl.impactSpan;
    drawCurrent();
    updateHudAndReadouts();
  };

  canvas?.addEventListener('pointermove', (e) => {
    if (!dragMode) return;
    const dx = e.clientX - lastX;
    const dy = e.clientY - lastY;
    lastX = e.clientX;
    lastY = e.clientY;
    if (tipEl && !tipEl.hidden && Math.hypot(dx, dy) > 2) {
      tipEl.hidden = true;
      try { localStorage.setItem(TIP_KEY, '1'); } catch { /* ignore */ }
    }
    if (dragMode === 'scrub') {
      const r = canvas.getBoundingClientRect();
      const scrubRect = (state.viewMode !== '3d' || fellBackToDiagram) ? diagramScrubberRect : getLastImpulseScrubberRect();
      if (scrubRect) applyScrubAt(e.clientX - r.left, scrubRect);
    } else if (dragMode === 'aim') {
      state.bRatio = Math.max(-0.92, Math.min(0.92, state.bRatio + dy * 0.008));
      syncControlsFromState();
      updateHudAndReadouts();
      drawCurrent();
    } else {
      const cam = currentCam();
      cam.yawDeg = ((cam.yawDeg - dx * 0.42 + 180) % 360) - 180;
      cam.pitchDeg = Math.max(6, Math.min(78, cam.pitchDeg + dy * 0.34));
      drawCurrent();
    }
  });
  const endDrag = () => {
    if (!dragMode) return;
    dragMode = null;
    syncTouchPolicy();
    syncCameraHintTip({ state, fellBack: fellBackToDiagram });
    renderSubViewBar();
  };
  canvas?.addEventListener('pointerup', endDrag);
  canvas?.addEventListener('pointercancel', endDrag);
  canvas?.addEventListener('wheel', (e) => {
    if (!canvas || !last3dPaneRect || !sharedControls?.isTouchOrbitAllowed?.()) return;
    const r = canvas.getBoundingClientRect();
    if (!inRect(e.clientX - r.left, e.clientY - r.top, last3dPaneRect)) return;
    e.preventDefault();
    const cam = currentCam();
    cam.zoom = Math.max(0.6, Math.min(2.0, cam.zoom * (e.deltaY > 0 ? 0.92 : 1.08)));
    drawCurrent();
  }, { passive: false });

  sharedControls = attachSharedLabControls({
    labSlug: 'momentum-collisions',
    standaloneUrl: 'https://golftaweerak.github.io/momentum-collisions/',
    state,
    bridgeSchema: MC_BRIDGE_SCHEMA,
    isEmbed,
    ids: {
      exportPngBtn: 'btnExportDiagramPng',
      copyQuizBtn: 'btnCopyQuizLink',
      embedOpenBtn: 'mcEmbedOpenBtn',
      touchOrbitBtn: 'mcTouchOrbitBtn'
    },
    getActiveSubView: getActiveParamSubview,
    renderDiagram2D: renderModeDiagram2D,
    setPlaying,
    syncViewModeUi,
    syncGravityUi,
    syncTouchPolicy,
    updateHud: updateHudAndReadouts,
    drawCurrent,
    invalidateMetrics,
    onResize: () => {
      renderQuickControls();
      syncMechToggleBtn();
    },
    syncThemeMetaFn: syncThemeMeta,
    dispose3D: disposeMomentumLab3D
  });

  // 100% Offline-First Textbook Math Hydration (zero CDN, synchronous)
  renderOfflineStaticMath(document);

  // Initial render
  setMechBarVisible(state.layers.showMechBar);
  renderMissionsList();
  renderScenariosList();
  syncControlsFromState();
  syncSidebarParamGroups();
  renderSubViewBar();
  renderQuickControls();
  syncGravityUi();
  syncViewModeUi();
  syncMiniChartUi();
  updateHudAndReadouts();
  drawCurrent();
  sharedControls.notifyReady(getActiveParamSubview(state));
  document.fonts?.ready?.then(() => drawCurrent()).catch(() => {});
  window.addEventListener('gg-fonts-ready', () => drawCurrent(), { once: true });
}
