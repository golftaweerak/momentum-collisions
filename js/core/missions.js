/**
 * Pure Auto-Graded Missions for Momentum & Collisions Lab (8 Missions)
 * Zero DOM / Canvas dependencies. Zero Emoji. Zero Raw LaTeX/Markdown.
 */

import { computeImpulseSummary } from './physics-impulse.js';
import { solveCollision1D, solveExplosion1D } from './physics-collision1d.js';
import { solveCollision2D, solveNewtonsCradle } from './physics-collision2d.js';
import { solveBallisticPendulum } from './physics-ballistic.js';

export const LAB_MISSIONS = [
  {
    id: 'm1-crumple-safe',
    titleTh: '1. ออกแบบโซนยุบตัวให้ปลอดภัย',
    goalTh: 'ยืดเวลาการชน Δt จนยอดแรงดล Fmax ลดต่ำกว่า 200 kN โดยใช้มวล 1,000 kg และความเร็ว 15 m/s',
    hintTh: 'สลับเป็นกันชนยุบตัวหรือปรับ Δt ให้มากกว่า 0.18 s',
    solvePatch: { activeMode: 'mode1', mode1SubView: '1B', wallType: 'crumple', deltaTSec: 0.28, massKg: 1000, uMs: 15, restitution: 0.15 },
    evaluate(s) {
      const sum = computeImpulseSummary({ massKg: s.massKg, uMs: s.uMs, restitution: s.restitution, deltaTSec: s.deltaTSec, g: s.g });
      const checks = [
        { label: 'เวลาปะทะ Δt ≥ 0.18 s', pass: sum.deltaTSec >= 0.18 },
        { label: 'ยอดแรง Fmax < 200 kN', pass: sum.fMaxMag < 200000 }
      ];
      return { checks, completed: checks.every((c) => c.pass) };
    }
  },
  {
    id: 'm2-equal-stop',
    titleTh: '2. ถ่ายโอนโมเมนตัม 100%',
    goalTh: 'ตั้งค่ารถร่อน 1D ให้คันแรกหยุดนิ่งสนิทหลังชน (v1 ≈ 0) และคันที่สองพุ่งไปแทน',
    hintTh: 'ใช้มวลเท่ากัน m1 = m2, u2 = 0 และสัมประสิทธิ์การคืนตัว e = 1.0',
    solvePatch: { activeMode: 'mode2', mode2SubView: '2A', m1: 2, m2: 2, u1: 4, u2: 0, restitution1d: 1.0 },
    evaluate(s) {
      const sol = solveCollision1D({ m1: s.m1, m2: s.m2, u1: s.u1, u2: s.u2, e: s.restitution1d });
      const checks = [
        { label: 'm1 เท่ากับ m2', pass: Math.abs(sol.m1 - sol.m2) < 0.05 },
        { label: 'หลังชน |v1| < 0.05 m/s และ e = 1', pass: sol.willCollide && Math.abs(sol.v1) < 0.05 && sol.e >= 0.99 }
      ];
      return { checks, completed: checks.every((c) => c.pass) };
    }
  },
  {
    id: 'm3-heavy-light',
    titleTh: '3. กฎลูกใหญ่ชนลูกเบา (~2u1)',
    goalTh: 'ปรับมวลให้ลูกเบากระเด็นเร็วมากกว่า 1.8 เท่าของความเร็วเริ่มต้นลูกใหญ่',
    hintTh: 'เพิ่ม m1 ให้มากกว่า m2 ราว 10 เท่าขึ้นไป พร้อมตั้ง e = 1.0',
    solvePatch: { activeMode: 'mode2', mode2SubView: '2A', m1: 8, m2: 0.5, u1: 3, u2: 0, restitution1d: 1.0 },
    evaluate(s) {
      const sol = solveCollision1D({ m1: s.m1, m2: s.m2, u1: s.u1, u2: s.u2, e: s.restitution1d });
      const ratio = sol.u1 > 0.2 ? sol.v2 / sol.u1 : 0;
      const checks = [
        { label: 'ชนยืดหยุ่น (e ≥ 0.98)', pass: sol.e >= 0.98 },
        { label: 'อัตราส่วน v2 / u1 ≥ 1.8', pass: sol.willCollide && ratio >= 1.8 }
      ];
      return { checks, completed: checks.every((c) => c.pass) };
    }
  },
  {
    id: 'm4-sticky-loss',
    titleTh: '4. การชนไม่ยืดหยุ่นสมบูรณ์ (ติดกันไป)',
    goalTh: 'ปรับสัมประสิทธิ์การคืนตัว e = 0 จนรถสองคันวิ่งติดกันไปและสูญเสีย Ek อย่างน้อย 35%',
    hintTh: 'กดเลือกพรีเซ็ต ชนติดกันไป หรือเลื่อน e ลงเป็น 0.00',
    solvePatch: { activeMode: 'mode2', mode2SubView: '2A', m1: 3, m2: 2, u1: 5, u2: 0, restitution1d: 0.0 },
    evaluate(s) {
      const sol = solveCollision1D({ m1: s.m1, m2: s.m2, u1: s.u1, u2: s.u2, e: s.restitution1d });
      const lossPct = sol.ekBefore > 1e-6 ? (sol.ekLoss / sol.ekBefore) * 100 : 0;
      const checks = [
        { label: 'e = 0 (ชนติดกัน)', pass: sol.e <= 0.01 },
        { label: 'สูญเสียพลังงานจลน์ ≥ 35%', pass: sol.willCollide && lossPct >= 35 }
      ];
      return { checks, completed: checks.every((c) => c.pass) };
    }
  },
  {
    id: 'm5-explosion-recoil',
    titleTh: '5. ดีดตัวแยกส่วน: มวลเบาเร็วกว่า 3 เท่า',
    goalTh: 'ปรับมวลทั้งสองก้อนในโหมดดีดตัวให้ |v1| เร็วกว่า |v2| อย่างน้อย 3 เท่าโดยที่ Σp = 0',
    hintTh: 'ตั้ง m2 ≥ 3 × m1 เช่น m1 = 1.5 kg และ m2 = 6.0 kg',
    solvePatch: { activeMode: 'mode2', mode2SubView: '2B', expM1: 1.5, expM2: 6.0, springEnergyJ: 24 },
    evaluate(s) {
      const sol = solveExplosion1D({ m1: s.expM1, m2: s.expM2, springEnergyJ: s.springEnergyJ });
      const checks = [
        { label: 'อยู่ในโหมดดีดตัวแยกส่วน (2B)', pass: s.activeMode === 'mode2' && s.mode2SubView === '2B' },
        { label: 'อัตราส่วนความเร็ว |v1/v2| ≥ 3', pass: sol.speedRatio >= 3.0 }
      ];
      return { checks, completed: checks.every((c) => c.pass) };
    }
  },
  {
    id: 'm6-2d-90deg',
    titleTh: '6. พิสูจน์มุมฉาก 90.0° บนโต๊ะ 2 มิติ',
    goalTh: 'ทำให้ลูกบิลเลียดแยกตัวทำมุมฉาก 90.0° หลังการชนแฉลบ',
    hintTh: 'ตั้ง m1 = m2, e = 1.0 และปรับระยะเยื้องศูนย์ b ให้ไม่เป็นศูนย์',
    solvePatch: { activeMode: 'mode3', mode3SubView: '3A', m1_2d: 1, m2_2d: 1, u1_2d: 4.5, bRatio: 0.55, restitution2d: 1.0 },
    evaluate(s) {
      const sol = solveCollision2D({ m1: s.m1_2d, m2: s.m2_2d, u1: s.u1_2d, bRatio: s.bRatio, e: s.restitution2d });
      const checks = [
        { label: 'ระยะเยื้องศูนย์ |b| > 0', pass: Math.abs(sol.bRatio) > 0.05 },
        { label: 'มุมแยกตัวเท่ากับ 90.0°', pass: sol.isRightAngle }
      ];
      return { checks, completed: checks.every((c) => c.pass) };
    }
  },
  {
    id: 'm7-cradle-paradox',
    titleTh: '7. จับผิดสมมติฐานเปลลูกตุ้มนิวตัน',
    goalTh: 'เปิดโหมดสมมติฐานผิดและง้าง 2 ลูกขึ้นไป เพื่อสังเกตว่า Ek พุ่งเกิน 100%',
    hintTh: 'สลับไปโหมด 3B ตั้งง้าง 2 ลูก แล้วเลือกสมมติฐานผิด',
    solvePatch: { activeMode: 'mode3', mode3SubView: '3B', cradleLift: 2, cradleMode: 'hypothetical-wrong' },
    evaluate(s) {
      const sol = solveNewtonsCradle({ liftCount: s.cradleLift, mode: s.cradleMode, g: s.g });
      const checks = [
        { label: 'ง้างอย่างน้อย 2 ลูก', pass: sol.liftCount >= 2 },
        { label: 'พบว่า Ek พุ่ง ≥ 200%', pass: sol.violatesEnergy && sol.ekRatioPct >= 199 }
      ];
      return { checks, completed: checks.every((c) => c.pass) };
    }
  },
  {
    id: 'm8-ballistic-height',
    titleTh: '8. วัดความสูงลูกตุ้มขีปนศาสตร์ ≥ 35 cm',
    goalTh: 'ปรับความเร็วกระสุนหรือมวลแท่งไม้ให้ลูกตุ้มแกว่งสูงขึ้นอย่างน้อย 0.35 m (35 cm)',
    hintTh: 'เพิ่มความเร็วกระสุน u หรือเพิ่มมวลกระสุน m ในโหมด 4A/4B',
    solvePatch: { activeMode: 'mode4', mode4SubView: '4B', bulletMassG: 20, blockMassKg: 1.98, bulletSpeedMs: 360, pendulumLenM: 1.5 },
    evaluate(s) {
      const sol = solveBallisticPendulum({
        bulletMassKg: (s.bulletMassG ?? 20) / 1000,
        blockMassKg: s.blockMassKg ?? 1.98,
        bulletSpeedMs: s.bulletSpeedMs ?? 300,
        ropeLengthM: s.pendulumLenM ?? 1.5,
        g: s.g
      });
      const checks = [
        { label: 'อยู่ในโหมดลูกตุ้มขีปนศาสตร์', pass: s.activeMode === 'mode4' },
        { label: 'ความสูงสูงสุด h ≥ 0.35 m', pass: sol.maxHeightM >= 0.35 }
      ];
      return { checks, completed: checks.every((c) => c.pass) };
    }
  }
];

export function evaluateMission(id, state) {
  const m = LAB_MISSIONS.find((x) => x.id === id);
  if (!m) return null;
  return { id: m.id, ...m.evaluate(state || {}) };
}
