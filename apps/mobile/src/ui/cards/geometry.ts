import { CAP_HEIGHT, GLYPHS } from './glyphs';
import type { Suit } from './palette';

const f = (n: number): number => Number(n.toFixed(2));

/** Custom suit shapes, each drawn in a 100x100 box, centred on (50,50). Hand-tuned for optical balance. */
const SUIT_SHAPES: Record<Suit, string> = {
  H: `<path d="M50 90 C22 69 5 52 5 31 C5 16 16 7 29 7 C39 7 46 13 50 22 C54 13 61 7 71 7 C84 7 95 16 95 31 C95 52 78 69 50 90 Z"/>`,
  D: `<path d="M50 3 C56 21 74 38 94 50 C74 62 56 79 50 97 C44 79 26 62 6 50 C26 38 44 21 50 3 Z"/>`,
  S: `<path d="M50 4 C50 4 7 38 7 62 C7 76 18 85 31 85 C39 85 45 81 48.5 75 C48 85 44 92 35 96 L65 96 C56 92 52 85 51.5 75 C55 81 61 85 69 85 C82 85 93 76 93 62 C93 38 50 4 50 4 Z"/>`,
  C: `<circle cx="50" cy="29" r="23"/><circle cx="27" cy="62" r="23"/><circle cx="73" cy="62" r="23"/><polygon points="50,30 27,62 73,62"/><path d="M50 52 C50 76 44 89 34 96 L66 96 C56 89 50 76 50 52 Z"/>`,
};

/** A suit symbol centred at (cx,cy) with the given pixel size, optionally flipped upside down. */
export function suitMarkup(suit: Suit, cx: number, cy: number, size: number, fill: string, flip = false): string {
  const s = size / 100;
  const rot = flip ? ` rotate(180 50 50)` : '';
  return `<g transform="translate(${f(cx - 50 * s)} ${f(cy - 50 * s)}) scale(${f(s)})${rot}" fill="${fill}">${SUIT_SHAPES[suit]}</g>`;
}

/** Text drawn from glyph outlines: centred horizontally on cx, sitting on `baseline`, cap height = capPx. */
export function glyphRun(text: string, cx: number, baseline: number, capPx: number, fill: string, tracking = -30): string {
  const s = capPx / CAP_HEIGHT;
  const chars = text.split('');
  const widths = chars.map((c) => GLYPHS[c]?.w ?? 600);
  const total = widths.reduce((a, b) => a + b, 0) + tracking * (chars.length - 1);
  let x = -total / 2;
  const parts: string[] = [];
  chars.forEach((c, i) => {
    const g = GLYPHS[c];
    if (g) parts.push(`<path transform="translate(${f(x)} 0)" d="${g.d}"/>`);
    x += (widths[i] ?? 600) + tracking;
  });
  return `<g transform="translate(${f(cx)} ${f(baseline)}) scale(${f(s)})" fill="${fill}">${parts.join('')}</g>`;
}

/** Pip grid for number cards. Columns: L, C, R. Rows are 0..1 down the playing field. */
type Col = 'L' | 'C' | 'R';
export const PIP_LAYOUTS: Record<string, Array<[Col, number]>> = {
  '2': [['C', 0], ['C', 1]],
  '3': [['C', 0], ['C', 0.5], ['C', 1]],
  '4': [['L', 0], ['R', 0], ['L', 1], ['R', 1]],
  '5': [['L', 0], ['R', 0], ['C', 0.5], ['L', 1], ['R', 1]],
  '6': [['L', 0], ['R', 0], ['L', 0.5], ['R', 0.5], ['L', 1], ['R', 1]],
  '7': [['L', 0], ['R', 0], ['C', 0.25], ['L', 0.5], ['R', 0.5], ['L', 1], ['R', 1]],
  '8': [['L', 0], ['R', 0], ['C', 0.25], ['L', 0.5], ['R', 0.5], ['C', 0.75], ['L', 1], ['R', 1]],
  '9': [['L', 0], ['R', 0], ['L', 1 / 3], ['R', 1 / 3], ['C', 0.5], ['L', 2 / 3], ['R', 2 / 3], ['L', 1], ['R', 1]],
  '10': [['L', 0], ['R', 0], ['C', 1 / 6], ['L', 1 / 3], ['R', 1 / 3], ['L', 2 / 3], ['R', 2 / 3], ['C', 5 / 6], ['L', 1], ['R', 1]],
};

export const FIELD = { L: 86, C: 125, R: 164, top: 74, bottom: 276 } as const;

/** Evenly spaced points along a quadratic bezier, with tangent angle, used for laurel leaves. */
export function along(
  p0: [number, number],
  p1: [number, number],
  p2: [number, number],
  n: number,
): Array<{ x: number; y: number; a: number }> {
  const out: Array<{ x: number; y: number; a: number }> = [];
  for (let i = 1; i <= n; i++) {
    const t = i / (n + 0.6);
    const x = (1 - t) ** 2 * p0[0] + 2 * (1 - t) * t * p1[0] + t * t * p2[0];
    const y = (1 - t) ** 2 * p0[1] + 2 * (1 - t) * t * p1[1] + t * t * p2[1];
    const dx = 2 * (1 - t) * (p1[0] - p0[0]) + 2 * t * (p2[0] - p1[0]);
    const dy = 2 * (1 - t) * (p1[1] - p0[1]) + 2 * t * (p2[1] - p1[1]);
    out.push({ x, y, a: (Math.atan2(dy, dx) * 180) / Math.PI });
  }
  return out;
}
export { f as round2 };
