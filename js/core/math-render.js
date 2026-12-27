/**
 * 100% Offline-First Textbook Math Engine & Canvas Math Typography Adapter
 * for Momentum & Collisions 3D Lab.
 * ZERO external CDNs (no jsdelivr/KaTeX CDN). Re-exports shared core from
 * ../../share/math-core.js?v=10 and converts LaTeX subsets directly
 * into crisp textbook HTML (<var>, <sub>, <sup>, stacked fractions, vectors, roots).
 */

import {
  escapeHtml,
  parseMathSegments,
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

function readBraced(str, startIdx) {
  if (str[startIdx] !== '{') return null;
  let depth = 0;
  for (let i = startIdx; i < str.length; i += 1) {
    if (str[i] === '{') depth += 1;
    else if (str[i] === '}') {
      depth -= 1;
      if (depth === 0) {
        return { content: str.slice(startIdx + 1, i), end: i + 1 };
      }
    }
  }
  return null;
}

const GREEK_AND_SYM = {
  Delta: 'Δ',
  Sigma: 'Σ',
  Omega: 'Ω',
  mu: 'μ',
  pi: 'π',
  theta: 'θ',
  alpha: 'α',
  beta: 'β',
  gamma: 'γ',
  lambda: 'λ',
  sigma: 'σ',
  eta: 'η',
  circ: '°',
  cdot: '·',
  times: '×',
  pm: '±',
  ge: '≥',
  le: '≤',
  approx: '≈',
  implies: '⇒',
  to: '→',
  sum: '∑',
  int: '∫',
  max: 'max',
  min: 'min',
  quad: ' ',
  qquad: '  '
};

/**
 * Recursively parses a LaTeX subset into crisp offline textbook HTML.
 */
function parseTexNodes(src) {
  let out = '';
  let i = 0;
  const s = String(src == null ? '' : src);

  while (i < s.length) {
    const ch = s[i];

    // Skip sizing macros
    if (s.startsWith('\\left', i)) { i += 5; continue; }
    if (s.startsWith('\\right', i)) { i += 6; continue; }

    // Integrals with optional limits _a^b
    if (s.startsWith('\\int', i)) {
      i += 4;
      let lower = '';
      let upper = '';
      while (i < s.length && (s[i] === '_' || s[i] === '^')) {
        const isSub = s[i] === '_';
        i += 1;
        let val = '';
        if (s[i] === '{') {
          const b = readBraced(s, i);
          if (b) { val = parseTexNodes(b.content); i = b.end; }
        } else if (i < s.length) {
          val = escapeHtml(s[i]);
          i += 1;
        }
        if (isSub) lower = val; else upper = val;
      }
      if (lower || upper) {
        out += `<span class="mc-int"><span class="mc-int-sym">∫</span><span class="mc-limits"><span class="mc-lim-hi">${upper}</span><span class="mc-lim-lo">${lower}</span></span></span>`;
      } else {
        out += '<span class="mc-int-sym">∫</span>';
      }
      continue;
    }

    // \frac{a}{b}
    if (s.startsWith('\\frac', i)) {
      i += 5;
      while (s[i] === ' ') i += 1;
      const num = readBraced(s, i);
      if (num) {
        i = num.end;
        while (s[i] === ' ') i += 1;
        const den = readBraced(s, i);
        if (den) {
          i = den.end;
          out += `<span class="mc-frac"><span class="mc-num">${parseTexNodes(num.content)}</span><span class="mc-den">${parseTexNodes(den.content)}</span></span>`;
          continue;
        }
      }
    }

    // \sqrt{a}
    if (s.startsWith('\\sqrt', i)) {
      i += 5;
      while (s[i] === ' ') i += 1;
      const rad = readBraced(s, i);
      if (rad) {
        i = rad.end;
        out += `<span class="mc-sqrt"><span class="mc-rad">√</span><span class="mc-radicand">${parseTexNodes(rad.content)}</span></span>`;
        continue;
      }
    }

    // \vec{a}
    if (s.startsWith('\\vec', i)) {
      i += 4;
      while (s[i] === ' ') i += 1;
      const v = readBraced(s, i);
      if (v) {
        i = v.end;
        out += `<span class="mc-vec">${parseTexNodes(v.content)}</span>`;
        continue;
      }
    }

    // \text{...} / \mathrm{...} / \mathbf{...}
    const textCmd = s.slice(i).match(/^\\(text|mathrm|mathbf)\{/);
    if (textCmd) {
      const b = readBraced(s, i + textCmd[0].length - 1);
      if (b) {
        i = b.end;
        out += `<span class="mc-rm">${escapeHtml(b.content)}</span>`;
        continue;
      }
    }

    // Spacing macros \, \; \! \: \
    if (ch === '\\' && i + 1 < s.length && ',;:! '.includes(s[i + 1])) {
      out += s[i + 1] === '!' ? '' : ' ';
      i += 2;
      continue;
    }

    // Other \command
    if (ch === '\\') {
      const m = s.slice(i + 1).match(/^[A-Za-z]+/);
      if (m) {
        const cmd = m[0];
        i += 1 + cmd.length;
        if (Object.prototype.hasOwnProperty.call(GREEK_AND_SYM, cmd)) {
          const glyph = GREEK_AND_SYM[cmd];
          out += /^[a-z]+$/.test(cmd) && glyph.length > 1 ? `<span class="mc-rm">${glyph}</span>` : glyph;
        } else {
          out += `<span class="mc-rm">${escapeHtml(cmd)}</span>`;
        }
        continue;
      }
      if (i + 1 < s.length) {
        out += escapeHtml(s[i + 1]);
        i += 2;
        continue;
      }
    }

    // Subscript / Superscript
    if (ch === '_' || ch === '^') {
      const tag = ch === '_' ? 'sub' : 'sup';
      i += 1;
      let inner = '';
      if (s[i] === '{') {
        const b = readBraced(s, i);
        if (b) { inner = parseTexNodes(b.content); i = b.end; }
      } else if (s[i] === '\\') {
        const m = s.slice(i + 1).match(/^[A-Za-z]+/);
        if (m) {
          const cmd = m[0];
          i += 1 + cmd.length;
          if (cmd === 'circ' && tag === 'sup') {
            out += '°';
            continue;
          }
          inner = Object.prototype.hasOwnProperty.call(GREEK_AND_SYM, cmd)
            ? GREEK_AND_SYM[cmd]
            : escapeHtml(cmd);
        } else {
          i += 1;
        }
      } else if (i < s.length) {
        inner = parseTexNodes(s[i]);
        i += 1;
      }
      out += `<${tag}>${inner}</${tag}>`;
      continue;
    }

    // Minus sign aesthetic
    if (ch === '-') {
      out += '−';
      i += 1;
      continue;
    }

    // Italic Latin physics variables
    if (/[A-Za-z]/.test(ch)) {
      out += `<var>${ch}</var>`;
      i += 1;
      continue;
    }

    out += escapeHtml(ch);
    i += 1;
  }

  return out;
}

export function renderOfflineTexToHtml(tex, displayMode = false) {
  const inner = parseTexNodes(String(tex == null ? '' : tex));
  return displayMode
    ? `<span class="mc-math mc-math-display">${inner}</span>`
    : `<span class="mc-math">${inner}</span>`;
}

export function renderOfflineMixedHtml(text) {
  const segments = parseMathSegments(text);
  return segments
    .map((seg) => (seg.type === 'math' ? renderOfflineTexToHtml(seg.value, false) : escapeHtml(seg.value)))
    .join('');
}

export function renderOfflineStaticMath(root = (typeof document !== 'undefined' ? document : null)) {
  if (!root || typeof root.querySelectorAll !== 'function') return 0;
  let count = 0;
  root.querySelectorAll('[data-latex]').forEach((el) => {
    const tex = el.getAttribute('data-latex') || '';
    if (!tex) return;
    const displayMode = el.getAttribute('data-latex-display') === 'true';
    el.innerHTML = renderOfflineTexToHtml(tex, displayMode);
    el.classList.add('has-offline-math');
    count += 1;
  });
  return count;
}

// =========================================================================
// CANVAS MATH TYPOGRAPHY (ITALIC SERIF + LOWERED SUBSCRIPTS)
// =========================================================================
const CANVAS_MATH_RE = /\b(F_max|Fmax|F_avg|Favg|h_max|hmax|v_out|E_loss|E_k|E_p|Ek|Ep|F12|F21|N1|N2|m1g|m2g|v_1|v_2|u_1|u_2|p_1|p_2|m_1|m_2|v1|v2|u1|u2|p1|p2|m1|m2|dt)\b|(?<![A-Za-z·/])([mMVLRbeuvphQtFNTg])(?=\s*[=·(+\-−×]|$|\s)(?!\s*\/s)/g;

const SUB_MAP = {
  F_max: ['F', 'max'],
  Fmax: ['F', 'max'],
  F_avg: ['F', 'avg'],
  Favg: ['F', 'avg'],
  h_max: ['h', 'max'],
  hmax: ['h', 'max'],
  v_out: ['v', 'out'],
  E_loss: ['E', 'loss'],
  E_k: ['E', 'k'],
  E_p: ['E', 'p'],
  Ek: ['E', 'k'],
  Ep: ['E', 'p'],
  F12: ['F', '12'],
  F21: ['F', '21'],
  N1: ['N', '1'],
  N2: ['N', '2'],
  v_1: ['v', '1'],
  v_2: ['v', '2'],
  u_1: ['u', '1'],
  u_2: ['u', '2'],
  p_1: ['p', '1'],
  p_2: ['p', '2'],
  m_1: ['m', '1'],
  m_2: ['m', '2'],
  v1: ['v', '1'],
  v2: ['v', '2'],
  u1: ['u', '1'],
  u2: ['u', '2'],
  p1: ['p', '1'],
  p2: ['p', '2'],
  m1: ['m', '1'],
  m2: ['m', '2']
};

export function tokenizeCanvasMath(input) {
  const src = String(input == null ? '' : input);
  const tokens = [];
  let lastIdx = 0;

  for (const m of src.matchAll(CANVAS_MATH_RE)) {
    const idx = m.index ?? 0;
    if (idx > lastIdx) {
      tokens.push({ kind: 'text', value: src.slice(lastIdx, idx) });
    }
    const sym = m[1] || m[2];
    if (sym === 'm1g' || sym === 'm2g') {
      tokens.push(
        { kind: 'var', value: 'm' },
        { kind: 'sub', value: sym[1] },
        { kind: 'var', value: 'g' }
      );
    } else if (Object.prototype.hasOwnProperty.call(SUB_MAP, sym)) {
      const [base, sub] = SUB_MAP[sym];
      tokens.push({ kind: 'var', value: base }, { kind: 'sub', value: sub });
    } else if (sym === 'dt') {
      tokens.push({ kind: 'text', value: 'd' }, { kind: 'var', value: 't' });
    } else {
      tokens.push({ kind: 'var', value: sym });
    }
    lastIdx = idx + sym.length;
  }

  if (lastIdx < src.length) {
    tokens.push({ kind: 'text', value: src.slice(lastIdx) });
  }
  return tokens;
}

export function makeCanvasMathOpts(extra = {}) {
  return {
    ...extra,
    measureTextWidth(ctx, text, fontSize, weight, family) {
      const tokens = tokenizeCanvasMath(text);
      return measureMathTokens(ctx, tokens, fontSize, weight, family);
    },
    drawText(ctx, text, cx, cy, { fillColor, haloColor, haloWidth, fontSize, weight, family, align }) {
      const tokens = tokenizeCanvasMath(text);
      drawMathTokens(
        ctx,
        tokens,
        cx,
        cy,
        fillColor,
        fontSize,
        weight,
        family,
        align,
        haloColor ? { color: haloColor, width: haloWidth } : null
      );
    }
  };
}
