/**
 * Pure Scenarios & Dynamic Mechanism Summary for Momentum & Collisions Lab
 * Zero DOM / Canvas dependencies. Zero Emoji. Zero Raw LaTeX/Markdown.
 */

import { WALL_PRESETS, computeImpulseSummary } from './physics-impulse.js';
import { solveCollision1D, solveExplosion1D } from './physics-collision1d.js';
import { solveCollision2D, solveNewtonsCradle } from './physics-collision2d.js';
import { solveBallisticPendulum } from './physics-ballistic.js';

export const QUICK_SCENARIOS = [
  {
    id: 'sc-concrete-danger',
    titleTh: 'กำแพงคอนกรีตแข็ง (แรงดลพุ่งสูง)',
    descTh: 'ชนสั้น Δt = 0.04 s ยอดแรงเกินขีดอันตราย 200 kN',
    patch: { activeMode: 'mode1', mode1SubView: '1A', wallType: 'concrete', deltaTSec: 0.04, massKg: 1000, uMs: 15, restitution: 0.15 }
  },
  {
    id: 'sc-crumple-safe',
    titleTh: 'กันชนยุบตัว Crumple Zone (ปลอดภัย)',
    descTh: 'ยืดเวลา Δt = 0.28 s พื้นที่ Δp เท่าเดิมแต่ยอดแรงลดลง 7 เท่า',
    patch: { activeMode: 'mode1', mode1SubView: '1B', wallType: 'crumple', deltaTSec: 0.28, massKg: 1000, uMs: 15, restitution: 0.15 }
  },
  {
    id: 'sc-1d-equal',
    titleTh: '1D มวลเท่ากัน หยุดนิ่งคาที่',
    descTh: 'ถ่ายโอนโมเมนตัมและพลังงานจลน์ 100% เมื่อ e = 1',
    patch: { activeMode: 'mode2', mode2SubView: '2A', m1: 2, m2: 2, u1: 4, u2: 0, restitution1d: 1.0 }
  },
  {
    id: 'sc-1d-heavy-light',
    titleTh: '1D รถใหญ่ชนลูกเบา (~2u1)',
    descTh: 'ลูกเบากระเด็นเร็วเกือบสองเท่าของความเร็วรถใหญ่',
    patch: { activeMode: 'mode2', mode2SubView: '2A', m1: 8, m2: 0.5, u1: 3, u2: 0, restitution1d: 1.0 }
  },
  {
    id: 'sc-1d-sticky',
    titleTh: '1D ชนติดกันไป (e = 0)',
    descTh: 'โมเมนตัมคงที่ แต่สูญเสียพลังงานจลน์สูงสุด',
    patch: { activeMode: 'mode2', mode2SubView: '2A', m1: 3, m2: 2, u1: 5, u2: 0, restitution1d: 0.0 }
  },
  {
    id: 'sc-1d-explosion',
    titleTh: 'ดีดตัวแยกส่วนจากอยู่นิ่ง',
    descTh: 'มวลเบาไปเร็ว มวลหนักถอยช้า แต่ผลรวม p = 0 เสมอ',
    patch: { activeMode: 'mode2', mode2SubView: '2B', expM1: 1.5, expM2: 6.0, springEnergyJ: 24 }
  },
  {
    id: 'sc-2d-right-angle',
    titleTh: 'ชน 2 มิติ มุมฉาก 90.0°',
    descTh: 'มวลเท่ากัน ชนยืดหยุ่นแบบเยื้องศูนย์ แยกตัวตั้งฉากกันเสมอ',
    patch: { activeMode: 'mode3', mode3SubView: '3A', m1_2d: 1.0, m2_2d: 1.0, u1_2d: 4.5, bRatio: 0.55, restitution2d: 1.0 }
  },
  {
    id: 'sc-cradle-real',
    titleTh: 'เปลนิวตันของจริง (ง้าง 2 ออก 2)',
    descTh: 'อนุรักษ์ทั้งโมเมนตัมและพลังงานจลน์ (Ek = 100%)',
    patch: { activeMode: 'mode3', mode3SubView: '3B', cradleLift: 2, cradleMode: 'real' }
  },
  {
    id: 'sc-cradle-wrong',
    titleTh: 'สมมติฐานผิด (ง้าง 2 ออก 1 ที่ 2v)',
    descTh: 'โมเมนตัมคงที่ แต่ Ek พุ่งเป็น 200% ผิดกฎอนุรักษ์พลังงาน',
    patch: { activeMode: 'mode3', mode3SubView: '3B', cradleLift: 2, cradleMode: 'hypothetical-wrong' }
  },
  {
    id: 'sc-ballistic-high',
    titleTh: 'ลูกตุ้มขีปนศาสตร์ (ยิงเร็ว 360 m/s)',
    descTh: 'แยกชัด 2 ช่วง: ฝังตัวเสีย Ek 99% แล้วแกว่งสูง h วัดย้อนความเร็ว',
    patch: { activeMode: 'mode4', mode4SubView: '4B', bulletMassG: 20, blockMassKg: 1.98, bulletSpeedMs: 360, pendulumLenM: 1.5 }
  }
];

export function getActiveParamSubview(state) {
  if (!state) return '1A';
  if (state.activeMode === 'mode1') return state.mode1SubView || '1A';
  if (state.activeMode === 'mode2') return state.mode2SubView || '2A';
  if (state.activeMode === 'mode3') return state.mode3SubView || '3A';
  if (state.activeMode === 'mode4') return state.mode4SubView || '4A';
  return state.mode1SubView || '1A';
}

export function computeDynamicMechanismSummary(state) {
  const sv = getActiveParamSubview(state);

  if (sv === '1A' || sv === '1B') {
    const preset = WALL_PRESETS[state.wallType === 'crumple' ? 'crumple' : 'concrete'];
    const sum = computeImpulseSummary({
      massKg: state.massKg ?? 1000,
      uMs: state.uMs ?? 15,
      restitution: state.restitution ?? preset.restitution,
      deltaTSec: state.deltaTSec ?? preset.deltaTSec
    });
    const fMaxKn = (sum.fMaxMag / 1000).toFixed(1);
    const fAvgKn = (sum.fAvgMag / 1000).toFixed(1);
    const jKnS = (sum.impulseMag / 1000).toFixed(2);
    const safety = sum.isDangerous ? 'เกินขีดอันตราย 200 kN' : 'ปลอดภัยต่ำกว่า 200 kN';
    return {
      titleTh: sv === '1A' ? `แรงดล: ${preset.shortTh}` : 'กราฟ F–t และพื้นที่ใต้กราฟ',
      formulaTex: '\\Delta p = \\int_0^{\\Delta t} F(t)\\,dt = F_{\\mathrm{avg}}\\,\\Delta t,\\quad F_{\\max} = 2F_{\\mathrm{avg}}',
      bodyTex: `การดล $\\Delta p = ${jKnS}$ kN·s • $F_{\\mathrm{avg}} = ${fAvgKn}$ kN • ยอด $F_{\\max} = ${fMaxKn}$ kN (${safety})`,
      bodyTh: `การดล Δp = ${jKnS} kN·s • F_avg = ${fAvgKn} kN • ยอด F_max = ${fMaxKn} kN (${safety})`
    };
  }

  if (sv === '2A') {
    const sol = solveCollision1D({
      m1: state.m1 ?? 2,
      m2: state.m2 ?? 2,
      u1: state.u1 ?? 4,
      u2: state.u2 ?? 0,
      e: state.restitution1d ?? 1
    });
    return {
      titleTh: 'การชน 1 มิติ (รางลม)',
      formulaTex: 'm_1 u_1 + m_2 u_2 = m_1 v_1 + m_2 v_2,\\quad e = \\frac{v_2 - v_1}{u_1 - u_2}',
      bodyTex: `$v_1 = ${sol.v1.toFixed(2)}$ m/s, $v_2 = ${sol.v2.toFixed(2)}$ m/s • $\\sum p = ${sol.pAfter.toFixed(2)}$ kg·m/s • $E_k$ เหลือ ${sol.ekRetainedPct.toFixed(1)}%`,
      bodyTh: `v1 = ${sol.v1.toFixed(2)} m/s, v2 = ${sol.v2.toFixed(2)} m/s • Σp = ${sol.pAfter.toFixed(2)} kg·m/s คงที่ • Ek คงเหลือ ${sol.ekRetainedPct.toFixed(1)}%`
    };
  }

  if (sv === '2B') {
    const sol = solveExplosion1D({
      m1: state.expM1 ?? 2,
      m2: state.expM2 ?? 6,
      springEnergyJ: state.springEnergyJ ?? 24
    });
    return {
      titleTh: 'การดีดตัวแยกส่วน (1D)',
      formulaTex: 'm_1 v_1 + m_2 v_2 = 0 \\implies \\frac{|v_1|}{|v_2|} = \\frac{m_2}{m_1}',
      bodyTex: `$v_1 = ${sol.v1.toFixed(2)}$ m/s, $v_2 = +${sol.v2.toFixed(2)}$ m/s • $p_1 + p_2 = ${sol.pTotal.toFixed(2)}$ kg·m/s`,
      bodyTh: `v1 = ${sol.v1.toFixed(2)} m/s, v2 = +${sol.v2.toFixed(2)} m/s • p1 + p2 = ${sol.pTotal.toFixed(2)} kg·m/s (สมดุลเป็นศูนย์)`
    };
  }

  if (sv === '3A') {
    const sol = solveCollision2D({
      m1: state.m1_2d ?? 1,
      m2: state.m2_2d ?? 1,
      u1: state.u1_2d ?? 4.5,
      bRatio: state.bRatio ?? 0.55,
      e: state.restitution2d ?? 1
    });
    const tag = sol.isRightAngle ? 'มุมฉาก 90.0° พอดี!' : `มุมแยกตัว ${sol.sepAngleDeg.toFixed(1)}°`;
    return {
      titleTh: 'การชนแฉลบ 2 มิติ',
      formulaTex: 'm_1=m_2,\\, e=1,\\, \\vec{u}_2=0 \\implies \\vec{v}_1 \\cdot \\vec{v}_2 = 0\\ (90^\\circ)',
      bodyTex: `${tag} • $|v_1| = ${sol.speed1.toFixed(2)}$ m/s, $|v_2| = ${sol.speed2.toFixed(2)}$ m/s • $\\sum \\vec{p}$ คงที่`,
      bodyTh: `${tag} • |v1| = ${sol.speed1.toFixed(2)} m/s, |v2| = ${sol.speed2.toFixed(2)} m/s • Σp คงที่ทั้งแกน x และ z`
    };
  }

  if (sv === '3B') {
    const sol = solveNewtonsCradle({
      liftCount: state.cradleLift ?? 2,
      mode: state.cradleMode ?? 'real'
    });
    const note = sol.violatesEnergy
      ? (sol.ekRatioPct > 100
        ? `ผิดกฎพลังงาน! $E_k$ พุ่งเป็น ${sol.ekRatioPct.toFixed(0)}%`
        : `ผิดกฎพลังงาน! $E_k$ หายไปเหลือ ${sol.ekRatioPct.toFixed(0)}%`)
      : 'อนุรักษ์ทั้ง $\\sum p$ และ $E_k$ (100%)';
    const notePlain = sol.violatesEnergy
      ? (sol.ekRatioPct > 100
        ? `ผิดกฎพลังงาน! Ek พุ่งเป็น ${sol.ekRatioPct.toFixed(0)}%`
        : `ผิดกฎพลังงาน! Ek หายไปเหลือ ${sol.ekRatioPct.toFixed(0)}%`)
      : 'อนุรักษ์ทั้ง Σp และ Ek (100%)';
    return {
      titleTh: 'เปลลูกตุ้มนิวตัน',
      formulaTex: '\\sum p_i = \\sum p_f \\quad \\text{และ} \\quad \\sum E_{k,i} = \\sum E_{k,f}',
      bodyTex: `ง้าง ${sol.liftCount} ลูก ออก ${sol.outCount} ลูก ($v = ${(sol.vOut / sol.vImpact).toFixed(2)}u$) • ${note}`,
      bodyTh: `ง้าง ${sol.liftCount} ลูก ออก ${sol.outCount} ลูก (v = ${(sol.vOut / sol.vImpact).toFixed(2)}u) • ${notePlain}`
    };
  }

  const sol = solveBallisticPendulum({
    bulletMassKg: (state.bulletMassG ?? 20) / 1000,
    blockMassKg: state.blockMassKg ?? 1.98,
    bulletSpeedMs: state.bulletSpeedMs ?? 300,
    ropeLengthM: state.pendulumLenM ?? 1.5
  });
  const warn = sol.exceedsHorizontal ? ' (เกิน 90° เชือกหย่อน)' : '';
  return {
    titleTh: 'ลูกตุ้มขีปนศาสตร์ (2 ช่วง)',
    formulaTex: 'V = \\frac{m}{m+M}u,\\quad h = \\frac{V^2}{2g},\\quad u = \\frac{m+M}{m}\\sqrt{2gh}',
    bodyTex: `$V = ${sol.vAfterEmbed.toFixed(2)}$ m/s (เสีย $E_k$ ${sol.ekLossPct.toFixed(1)}%) • $h = ${(sol.maxHeightM * 100).toFixed(1)}$ cm${warn}`,
    bodyTh: `V หลังฝัง = ${sol.vAfterEmbed.toFixed(2)} m/s (เสีย Ek ${sol.ekLossPct.toFixed(1)}%) • ยกสูง h = ${(sol.maxHeightM * 100).toFixed(1)} cm${warn}`
  };
}
