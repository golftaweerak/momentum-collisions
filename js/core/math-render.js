/**
 * Thin Momentum & Collisions adapter over shared GGieSimulations/share/math-core.js
 * Upgraded to lining numerals ("Times New Roman", "Cambria Math"), SI Unit Guard & noHalo support.
 */

import {
  renderOfflineTexToHtml as sharedTexToHtml,
  renderOfflineMixedHtml as sharedMixedHtml,
  renderOfflineStaticMath as sharedStaticMath,
  createCanvasMathTokenizer,
  makeCanvasMathOpts as sharedMakeCanvasMathOpts,
  getMathTokenFont,
  measureMathTokens,
  drawMathTokens
} from '../../share/math-core.js?v=10';

export {
  escapeHtml,
  parseMathSegments,
  isKaTeXReady,
  plainFallbackFromTex,
  texToHtml,
  renderMixedHtml,
  renderStaticMath,
  getMathTokenFont,
  measureMathTokens,
  drawMathTokens
} from '../../share/math-core.js?v=10';

export const getMcMathFont = getMathTokenFont;
export const measureMcMathTokens = measureMathTokens;
export const drawMcMathTokens = drawMathTokens;

const SUB_MAP = {
  m_1: ['m', '1'], m1: ['m', '1'], m_2: ['m', '2'], m2: ['m', '2'],
  u_1: ['u', '1'], u1: ['u', '1'], u_2: ['u', '2'], u2: ['u', '2'],
  v_1: ['v', '1'], v1: ['v', '1'], v_2: ['v', '2'], v2: ['v', '2'],
  p_1: ['p', '1'], p1: ['p', '1'], p_2: ['p', '2'], p2: ['p', '2'],
  p_x: ['p', 'x'], px: ['p', 'x'], p_y: ['p', 'y'], py: ['p', 'y'],
  p_in: ['p', 'in'], p_out: ['p', 'out'],
  F_max: ['F', 'max'], Fmax: ['F', 'max'], F_avg: ['F', 'avg'], Favg: ['F', 'avg'],
  F_12: ['F', '12'], F12: ['F', '12'], F_21: ['F', '21'], F21: ['F', '21'],
  N_1: ['N', '1'], N1: ['N', '1'], N_2: ['N', '2'], N2: ['N', '2'],
  E_k: ['E', 'k'], Ek: ['E', 'k'], E_p: ['E', 'p'], Ep: ['E', 'p'],
  E_sp: ['E', 'sp'], Esp: ['E', 'sp'],
  E_loss: ['E', 'loss'], Eloss: ['E', 'loss'],
  'ΔE_loss': ['ΔE', 'loss'], 'ΔEloss': ['ΔE', 'loss'],
  t_0: ['t', '0'], h_max: ['h', 'max'], hmax: ['h', 'max']
};

export const tokenizeCanvasMath = createCanvasMathTokenizer({ subMap: SUB_MAP });

export function renderOfflineTexToHtml(tex, displayMode = false) {
  return sharedTexToHtml(tex, displayMode, { classPrefix: 'gg' });
}

export function renderOfflineMixedHtml(text) {
  return sharedMixedHtml(text, { classPrefix: 'gg' });
}

export function renderOfflineStaticMath(root) {
  return sharedStaticMath(root, { classPrefix: 'gg' });
}

export function makeCanvasMathOpts(extra = {}) {
  return sharedMakeCanvasMathOpts(tokenizeCanvasMath, extra);
}
