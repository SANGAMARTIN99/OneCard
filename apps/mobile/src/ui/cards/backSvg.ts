import { CARD_PALETTE as P } from './palette';
import { glyphRun, round2 as f, suitMarkup } from './geometry';
import { CARD_H, CARD_W } from './faceSvg';

export type ArtisanBackDesign = 'kente' | 'lattice' | 'ruby';

export const ARTISAN_BACK_DESIGNS: Array<{ id: ArtisanBackDesign; name: string; unlockLevel: number; rarity: 'common' | 'rare' | 'epic' }> = [
  { id: 'kente', name: 'Kente Gold', unlockLevel: 1, rarity: 'common' },
  { id: 'lattice', name: 'Midnight Rosette', unlockLevel: 5, rarity: 'rare' },
  { id: 'ruby', name: 'Ruby Velvet', unlockLevel: 12, rarity: 'epic' },
];

const frame = (id: string, inner = 'none'): string => `
<rect x=".75" y=".75" width="248.5" height="348.5" rx="18" fill="url(#${id}b)" stroke="${P.goldDeep}" stroke-width="1.5"/>
<rect x="7" y="7" width="236" height="336" rx="12.5" fill="${inner}" stroke="url(#${id}g)" stroke-width="2"/>
<rect x="12" y="12" width="226" height="326" rx="9" fill="none" stroke="${P.gold}" stroke-width=".7" opacity=".6"/>`;

const gradients = (id: string, base0: string, base1: string): string => `
  <linearGradient id="${id}b" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="${base0}"/><stop offset="1" stop-color="${base1}"/></linearGradient>
  <linearGradient id="${id}g" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${P.goldSoft}"/><stop offset=".55" stop-color="${P.gold}"/><stop offset="1" stop-color="${P.goldDeep}"/></linearGradient>
  <linearGradient id="${id}s" x1="0" y1="0" x2="0.9" y2="0.9"><stop offset="0" stop-color="#fff" stop-opacity=".16"/><stop offset=".5" stop-color="#fff" stop-opacity="0"/></linearGradient>`;

const gloss = (id: string): string => `<rect x=".75" y=".75" width="248.5" height="348.5" rx="18" fill="url(#${id}s)"/>`;

const diamond = (cx: number, cy: number, w: number, h: number, fill: string): string =>
  `<path d="M${f(cx)} ${f(cy - h / 2)} L${f(cx + w / 2)} ${f(cy)} L${f(cx)} ${f(cy + h / 2)} L${f(cx - w / 2)} ${f(cy)} Z" fill="${fill}"/>`;

/* ---------- 1. Kente Gold: woven bands inspired by West African kente cloth ---------- */
function kente(id: string): string {
  const x0 = 22;
  const x1 = 228;
  const y0 = 22;
  const y1 = 328;
  const bandH = 13.9;
  const rows = Math.floor((y1 - y0) / bandH);
  const seq: Array<[string, string, string]> = [
    ['stripe', P.gold, P.gold],
    ['diamond', P.ember, P.navy3],
    ['check', P.emerald, P.navy],
    ['diamond', P.gold, P.navy3],
    ['stripe', P.ember, P.ember],
    ['check', P.paperShade, P.navy3],
    ['diamond', P.emerald, P.navy3],
    ['stripe', P.gold, P.goldDeep],
  ];
  let out = '';
  for (let r = 0; r < rows; r++) {
    const [kind, c1, c2] = seq[r % seq.length]!;
    const y = y0 + r * bandH;
    if (kind === 'stripe') {
      out += `<rect x="${x0}" y="${f(y + 3)}" width="${x1 - x0}" height="${f(bandH - 6)}" fill="${c1}" opacity=".95"/>`;
    } else if (kind === 'diamond') {
      out += `<rect x="${x0}" y="${f(y)}" width="${x1 - x0}" height="${f(bandH)}" fill="${P.navy}"/>`;
      for (let i = 0; i < 15; i++) out += diamond(x0 + 7 + i * 13.7, y + bandH / 2, 12.2, bandH - 1, i % 2 ? c2 : c1);
    } else {
      for (let i = 0; i < 29; i++) {
        out += `<rect x="${f(x0 + i * 7.1)}" y="${f(y + 1)}" width="7.1" height="${f(bandH - 2)}" fill="${(i + r) % 2 ? c2 : c1}"/>`;
      }
    }
  }
  const cx = 125;
  const cy = 175;
  const star = `<path d="M${cx} ${cy - 40} L${cx + 9} ${cy - 9} L${cx + 40} ${cy} L${cx + 9} ${cy + 9} L${cx} ${cy + 40} L${cx - 9} ${cy + 9} L${cx - 40} ${cy} L${cx - 9} ${cy - 9} Z" fill="url(#${id}g)" opacity=".95"/>`;
  const dots = Array.from({ length: 24 }, (_, i) => {
    const a = (i * 15 * Math.PI) / 180;
    return `<circle cx="${f(cx + Math.cos(a) * 62)}" cy="${f(cy + Math.sin(a) * 62)}" r="1.9" fill="${P.goldSoft}"/>`;
  }).join('');
  const suits = (['S', 'H', 'C', 'D'] as const)
    .map((s, i) => {
      const a = (-45 + i * 90) * (Math.PI / 180);
      return suitMarkup(s, cx + Math.cos(a) * 40, cy + Math.sin(a) * 40, 15, P.goldSoft);
    })
    .join('');
  return `
${frame(id)}
<clipPath id="${id}c"><rect x="${x0}" y="${y0}" width="${x1 - x0}" height="${y1 - y0}" rx="5"/></clipPath>
<g clip-path="url(#${id}c)">${out}</g>
<rect x="${x0}" y="${y0}" width="${x1 - x0}" height="${y1 - y0}" rx="5" fill="none" stroke="${P.navy}" stroke-width="3"/>
<circle cx="${cx}" cy="${cy}" r="72" fill="${P.navy}" stroke="url(#${id}g)" stroke-width="3"/>
<circle cx="${cx}" cy="${cy}" r="67" fill="none" stroke="${P.gold}" stroke-width=".8" opacity=".8"/>
${dots}
<circle cx="${cx}" cy="${cy}" r="55" fill="${P.navy2}" stroke="${P.gold}" stroke-width="1" opacity=".95"/>
${star}
<circle cx="${cx}" cy="${cy}" r="21" fill="${P.navy}" stroke="url(#${id}g)" stroke-width="2.4"/>
${glyphRun('1', cx, cy + 14.5, 29, P.goldSoft)}
${suits}`;
}

/* ---------- 2. Midnight Rosette: fine gold lattice with a twelve-petal rosette ---------- */
function lattice(id: string): string {
  const x0 = 20;
  const x1 = 230;
  const y0 = 20;
  const y1 = 330;
  let lines = '';
  let nodes = '';
  const step = 26;
  for (let k = -14; k <= 20; k++) {
    lines += `<path d="M${x0} ${y0 + k * step} L${x1} ${y0 + k * step + (x1 - x0)}"/><path d="M${x0} ${y0 + k * step + (x1 - x0)} L${x1} ${y0 + k * step}"/>`;
  }
  for (let i = 0; i <= 8; i++) {
    for (let j = 0; j <= 12; j++) {
      const x = x0 + 13 + i * 26;
      const y = y0 + 13 + j * 26;
      if (x < x1 && y < y1) nodes += diamond(x, y, 6, 6, P.goldSoft);
    }
  }
  const cx = 125;
  const cy = 175;
  const petals = Array.from(
    { length: 12 },
    (_, i) =>
      `<ellipse cx="${cx}" cy="${cy - 40}" rx="9" ry="22" transform="rotate(${i * 30} ${cx} ${cy})" fill="${i % 2 ? P.navy3 : `url(#${id}g)`}" stroke="${P.goldDeep}" stroke-width="1.4"/>`,
  ).join('');
  return `
${frame(id)}
<clipPath id="${id}c"><rect x="${x0}" y="${y0}" width="${x1 - x0}" height="${y1 - y0}" rx="6"/></clipPath>
<rect x="${x0}" y="${y0}" width="${x1 - x0}" height="${y1 - y0}" rx="6" fill="${P.navy2}"/>
<g clip-path="url(#${id}c)"><g stroke="${P.gold}" stroke-width="1" opacity=".38" fill="none">${lines}</g><g opacity=".75">${nodes}</g></g>
<rect x="${x0}" y="${y0}" width="${x1 - x0}" height="${y1 - y0}" rx="6" fill="none" stroke="url(#${id}g)" stroke-width="1.6"/>
<circle cx="${cx}" cy="${cy}" r="78" fill="${P.navy}" stroke="url(#${id}g)" stroke-width="2.4"/>
<circle cx="${cx}" cy="${cy}" r="72" fill="none" stroke="${P.gold}" stroke-width=".8" opacity=".7"/>
${petals}
<circle cx="${cx}" cy="${cy}" r="25" fill="${P.navy}" stroke="url(#${id}g)" stroke-width="2.6"/>
${glyphRun('1', cx, cy + 16, 33, P.goldSoft)}`;
}

/* ---------- 3. Ruby Velvet: scalloped scales, gold crest ---------- */
function ruby(id: string): string {
  const x0 = 20;
  const x1 = 230;
  const y0 = 20;
  const y1 = 330;
  let scales = '';
  const r = 15;
  for (let row = 0; row < 38; row++) {
    for (let col = -1; col < 9; col++) {
      const cx = x0 + col * r * 2 + (row % 2 ? r : 0);
      const cy = y0 + row * (r * 0.62);
      scales += `<circle cx="${f(cx)}" cy="${f(cy)}" r="${r}" fill="${row % 2 ? '#8A1A2E' : '#74142A'}" stroke="${P.gold}" stroke-width=".8" stroke-opacity=".42"/>`;
    }
  }
  const cx = 125;
  const cy = 175;
  const oct = Array.from({ length: 8 }, (_, i) => {
    const a = ((i * 45 - 22.5) * Math.PI) / 180;
    return `${f(cx + Math.cos(a) * 66)},${f(cy + Math.sin(a) * 66)}`;
  }).join(' ');
  const oct2 = Array.from({ length: 8 }, (_, i) => {
    const a = ((i * 45 - 22.5) * Math.PI) / 180;
    return `${f(cx + Math.cos(a) * 58)},${f(cy + Math.sin(a) * 58)}`;
  }).join(' ');
  const corner = (x: number, y: number, rot: number): string =>
    `<g transform="translate(${x} ${y}) rotate(${rot})"><path d="M0 0 H30 M0 0 V30 M6 6 H22 M6 6 V22" stroke="${P.goldSoft}" stroke-width="1.6" fill="none" stroke-linecap="round"/><circle cx="12" cy="12" r="2.6" fill="${P.goldSoft}"/></g>`;
  return `
${frame(id)}
<clipPath id="${id}c"><rect x="${x0}" y="${y0}" width="${x1 - x0}" height="${y1 - y0}" rx="6"/></clipPath>
<rect x="${x0}" y="${y0}" width="${x1 - x0}" height="${y1 - y0}" rx="6" fill="${P.crimsonDeep}"/>
<g clip-path="url(#${id}c)">${scales}</g>
<rect x="${x0}" y="${y0}" width="${x1 - x0}" height="${y1 - y0}" rx="6" fill="none" stroke="url(#${id}g)" stroke-width="1.8"/>
${corner(28, 28, 0)}${corner(222, 28, 90)}${corner(222, 322, 180)}${corner(28, 322, 270)}
<polygon points="${oct}" fill="${P.crimsonDeep}" stroke="url(#${id}g)" stroke-width="3"/>
<polygon points="${oct2}" fill="${P.crimson}" stroke="${P.gold}" stroke-width="1"/>
${suitMarkup('D', cx, cy - 2, 62, `url(#${id}g)`)}
${glyphRun('1', cx, cy + 11, 27, P.crimsonDeep)}`;
}

export function buildBackSvg(design: ArtisanBackDesign = 'kente', idPrefix?: string): string {
  const id = idPrefix ?? `b${design}`;
  const [b0, b1] = design === 'ruby' ? [P.crimson, P.crimsonDeep] : [P.navy3, P.navy];
  const body = design === 'kente' ? kente(id) : design === 'lattice' ? lattice(id) : ruby(id);
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${CARD_W} ${CARD_H}" width="${CARD_W}" height="${CARD_H}" role="img" aria-label="card back">
<defs>${gradients(id, b0, b1)}</defs>
${body}
${gloss(id)}
</svg>`;
}
