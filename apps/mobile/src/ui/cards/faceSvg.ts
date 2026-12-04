import { CARD_PALETTE as P, RANK_NAMES, SUIT_NAMES, suitColor } from './palette';
import type { Rank, Suit, SuitMode } from './palette';
import { FIELD, PIP_LAYOUTS, glyphRun, round2 as f, suitMarkup } from './geometry';
import { courtEmblem } from './court';

export type ArtisanPowerHint = 'draw2' | 'draw3' | 'skip' | 'reverse' | 'wild' | 'question';

export interface FaceOptions {
  suitMode?: SuitMode;
  /** Small gold badge under the corner index that teaches Switch power cards. */
  powerHint?: ArtisanPowerHint | null;
  /** Needed only when several cards share one SVG document (e.g. a contact sheet). */
  idPrefix?: string;
}

export const CARD_W = 250;
export const CARD_H = 350;

function hintBadge(hint: ArtisanPowerHint, cx: number, cy: number): string {
  const g = P.goldSoft;
  let icon = '';
  switch (hint) {
    case 'draw2':
      icon = glyphRun('+2', cx, cy + 5.6, 11, g, -10);
      break;
    case 'draw3':
      icon = glyphRun('+3', cx, cy + 5.6, 11, g, -10);
      break;
    case 'question':
      icon = glyphRun('?', cx, cy + 6, 13, g);
      break;
    case 'skip':
      icon = `<path d="M${cx - 6} ${cy - 6} L${cx + 2} ${cy} L${cx - 6} ${cy + 6} Z M${cx + 1} ${cy - 6} L${cx + 9} ${cy} L${cx + 1} ${cy + 6} Z" fill="${g}"/>`;
      break;
    case 'reverse':
      icon = `<g fill="none" stroke="${g}" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d="M${cx - 7} ${cy - 3} H${cx + 6} M${cx + 2} ${cy - 7} L${cx + 7} ${cy - 3} L${cx + 2} ${cy + 1}"/><path d="M${cx + 7} ${cy + 4} H${cx - 6} M${cx - 2} ${cy + 0.5} L${cx - 7} ${cy + 4} L${cx - 2} ${cy + 8}"/></g>`;
      break;
    case 'wild':
      icon = `<path d="M${cx} ${cy - 9} C${cx + 1.5} ${cy - 3} ${cx + 3} ${cy - 1.5} ${cx + 9} ${cy} C${cx + 3} ${cy + 1.5} ${cx + 1.5} ${cy + 3} ${cx} ${cy + 9} C${cx - 1.5} ${cy + 3} ${cx - 3} ${cy + 1.5} ${cx - 9} ${cy} C${cx - 3} ${cy - 1.5} ${cx - 1.5} ${cy - 3} ${cx} ${cy - 9} Z" fill="${g}"/>`;
      break;
  }
  return `<circle cx="${cx}" cy="${cy}" r="13.5" fill="${P.navy2}" stroke="${P.gold}" stroke-width="1.6"/>${icon}`;
}

function pips(rank: Rank, suit: Suit, color: string): string {
  const layout = PIP_LAYOUTS[rank] ?? [];
  const size = rank === '2' || rank === '3' ? 46 : 41;
  return layout
    .map(([col, t]) => {
      const x = FIELD[col];
      const y = FIELD.top + t * (FIELD.bottom - FIELD.top);
      return suitMarkup(suit, x, y, size, color, t > 0.501);
    })
    .join('');
}

function ace(suit: Suit, color: string, id: string): string {
  const cx = 125;
  const cy = 175;
  const rays = Array.from({ length: 24 }, (_, i) => {
    const a = (i * 15 * Math.PI) / 180;
    const r1 = 66;
    const r2 = i % 2 ? 74 : 80;
    return `<line x1="${f(cx + Math.cos(a) * r1)}" y1="${f(cy + Math.sin(a) * r1)}" x2="${f(cx + Math.cos(a) * r2)}" y2="${f(cy + Math.sin(a) * r2)}"/>`;
  }).join('');
  return `
  <circle cx="${cx}" cy="${cy}" r="60" fill="url(#${id}t)"/>
  <circle cx="${cx}" cy="${cy}" r="62" fill="none" stroke="${P.goldDeep}" stroke-width="1.4" opacity=".75"/>
  <circle cx="${cx}" cy="${cy}" r="57" fill="none" stroke="${P.gold}" stroke-width=".8" opacity=".7"/>
  <g stroke="${P.gold}" stroke-width="1.6" stroke-linecap="round" opacity=".8">${rays}</g>
  ${suitMarkup(suit, cx, cy + 2, 88, color)}`;
}

function court(rank: Rank, suit: Suit, color: string, id: string): string {
  const emblem = courtEmblem(rank, suit, color, id);
  const s = 0.94;
  const half = `<g transform="translate(${f(125 - 60 * s)} 56) scale(${s})">${emblem}</g>`;
  const halo = [30, 44, 58]
    .map(
      (r, i) =>
        `<circle cx="125" cy="108" r="${r}" fill="none" stroke="${P.gold}" stroke-width="${i === 1 ? 1.4 : 0.8}" opacity="${i === 1 ? 0.5 : 0.35}"/>`,
    )
    .join('');
  const corners = [
    [60, 52],
    [190, 52],
    [60, 298],
    [190, 298],
  ]
    .map(([x, y]) => `<path d="M${x} ${y! - 4} L${x! + 4} ${y} L${x} ${y! + 4} L${x! - 4} ${y} Z" fill="${P.gold}"/>`)
    .join('');
  return `
  <clipPath id="${id}c"><rect x="52" y="44" width="146" height="262" rx="10"/></clipPath>
  <rect x="52" y="44" width="146" height="262" rx="10" fill="url(#${id}t)" stroke="${P.goldDeep}" stroke-width="1.6"/>
  <rect x="57" y="49" width="136" height="252" rx="7" fill="none" stroke="${P.gold}" stroke-width=".8" opacity=".8"/>
  <g clip-path="url(#${id}c)">${halo}<g transform="rotate(180 125 175)">${halo}</g></g>
  ${half}<g transform="rotate(180 125 175)">${half}</g>
  ${corners}
  <path d="M60 175 H190" stroke="${P.goldDeep}" stroke-width="1.4"/>
  <circle cx="125" cy="175" r="19" fill="${P.paperLight}" stroke="${P.goldDeep}" stroke-width="1.8"/>
  <circle cx="125" cy="175" r="15.5" fill="none" stroke="${P.gold}" stroke-width=".8"/>
  ${suitMarkup(suit, 125, 175.5, 22, color)}`;
}

export function buildFaceSvg(rank: Rank, suit: Suit, opts: FaceOptions = {}): string {
  const mode = opts.suitMode ?? 'classic';
  const id = opts.idPrefix ?? `c${rank}${suit}`;
  const color = suitColor(suit, mode);
  const corner = `
    ${glyphRun(rank, 30, 58, rank === '10' ? 25 : 35, color, rank === '10' ? -70 : -20)}
    ${suitMarkup(suit, 30, 83, 23, color)}
    ${opts.powerHint ? hintBadge(opts.powerHint, 30, 117) : ''}`;
  const body =
    rank === 'A'
      ? ace(suit, color, id)
      : rank === 'J' || rank === 'Q' || rank === 'K'
        ? court(rank, suit, color, id)
        : pips(rank, suit, color);

  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${CARD_W} ${CARD_H}" width="${CARD_W}" height="${CARD_H}" role="img" aria-label="${RANK_NAMES[rank]} of ${SUIT_NAMES[suit]}">
<defs>
  <linearGradient id="${id}p" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="${P.paperLight}"/><stop offset="1" stop-color="${P.paperShade}"/></linearGradient>
  <linearGradient id="${id}s" x1="0" y1="0" x2="0.9" y2="0.9"><stop offset="0" stop-color="#fff" stop-opacity=".55"/><stop offset=".45" stop-color="#fff" stop-opacity="0"/></linearGradient>
  <linearGradient id="${id}g" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${P.goldSoft}"/><stop offset=".55" stop-color="${P.gold}"/><stop offset="1" stop-color="${P.goldDeep}"/></linearGradient>
  <linearGradient id="${id}t" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${color}" stop-opacity=".07"/><stop offset="1" stop-color="${color}" stop-opacity=".02"/></linearGradient>
</defs>
<rect x=".75" y=".75" width="248.5" height="348.5" rx="18" fill="url(#${id}p)" stroke="${P.edge}" stroke-width="1.5"/>
<rect x="9" y="9" width="232" height="332" rx="11" fill="none" stroke="${P.goldDeep}" stroke-width="1" opacity=".55"/>
<rect x=".75" y=".75" width="248.5" height="348.5" rx="18" fill="url(#${id}s)"/>
${body}
<g>${corner}</g>
<g transform="rotate(180 125 175)">${corner}</g>
</svg>`;
}

/** Default Switch (classic preset) mapping from rank to the teaching badge. */
export function artisanPowerHintFor(rank: Rank): ArtisanPowerHint | null {
  switch (rank) {
    case '2':
      return 'draw2';
    case '3':
      return 'draw3';
    case 'A':
      return 'wild';
    case 'J':
      return 'skip';
    case 'K':
      return 'reverse';
    case 'Q':
    case '8':
      return 'question';
    default:
      return null;
  }
}
