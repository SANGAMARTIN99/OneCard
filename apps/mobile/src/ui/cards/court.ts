import { CARD_PALETTE as P } from './palette';
import { along, round2 as f, suitMarkup } from './geometry';
import type { Rank, Suit } from './palette';

/**
 * Original court-card emblems (not copied from any existing deck).
 * Each emblem is drawn in a 120 x 110 box, centred on x=60, in gold line-art with suit-coloured jewels.
 *   King  : crown with three orbs, laurel wreath
 *   Queen : lotus tiara with pearl drops and curls
 *   Jack  : heater shield with chevron and a two-feather plume
 */
const st = (w = 2.2): string =>
  `stroke="${P.goldDeep}" stroke-width="${w}" stroke-linejoin="round" stroke-linecap="round"`;

const gem = (x: number, y: number, r: number, color: string): string =>
  `<circle cx="${x}" cy="${y}" r="${r}" fill="${color}" stroke="${P.goldDeep}" stroke-width="1.4"/><circle cx="${f(x - r * 0.3)}" cy="${f(y - r * 0.3)}" r="${f(r * 0.28)}" fill="#fff" opacity=".8"/>`;

const leaf = (x: number, y: number, ang: number, len: number, id: string): string => {
  const w = len * 0.36;
  return `<path transform="translate(${f(x)} ${f(y)}) rotate(${f(ang)})" d="M0 0 C${f(len * 0.3)} ${f(-w)} ${f(len * 0.8)} ${f(-w)} ${len} 0 C${f(len * 0.8)} ${f(w)} ${f(len * 0.3)} ${f(w)} 0 0 Z" fill="url(#${id}g)" ${st(1.1)}/>`;
};

function laurel(side: 1 | -1, id: string): string {
  const p0: [number, number] = [60 + side * 4, 106];
  const p1: [number, number] = [60 + side * 54, 108];
  const p2: [number, number] = [60 + side * 57, 58];
  const pts = along(p0, p1, p2, 6);
  const leaves = pts
    .map(({ x, y, a }, i) => {
      const len = 13 - i * 0.7;
      return leaf(x, y, a - 38, len, id) + leaf(x, y, a + 38, len, id);
    })
    .join('');
  return `<path d="M${p0[0]} ${p0[1]} Q${p1[0]} ${p1[1]} ${p2[0]} ${p2[1]}" fill="none" ${st(1.6)}/>${leaves}`;
}

const pearl = (x: number, y: number, r = 2): string =>
  `<circle cx="${f(x)}" cy="${f(y)}" r="${r}" fill="#fff" stroke="${P.goldDeep}" stroke-width=".9"/>`;

function king(sc: string, id: string): string {
  const orbs = [
    [16, 27, 5],
    [60, 11, 6.5],
    [104, 27, 5],
  ]
    .map(([x, y, r]) => `<circle cx="${x}" cy="${y}" r="${r}" fill="url(#${id}g)" ${st()}/>`)
    .join('');
  const pearls = Array.from({ length: 7 }, (_, i) => pearl(30 + i * 10, 78, 1.9)).join('');
  return `
  <g>${laurel(1, id)}${laurel(-1, id)}</g>
  <path d="M22 70 L15 30 L38 49 L60 20 L82 49 L105 30 L98 70 Z" fill="url(#${id}g)" ${st()}/>
  <path d="M60 22 L60 66 M38 50 L44 68 M82 50 L76 68" stroke="${P.goldDeep}" stroke-width="1.2" opacity=".55" fill="none"/>
  <path d="M20 70 L100 70 L100 86 Q60 94 20 86 Z" fill="url(#${id}g)" ${st()}/>
  ${orbs}${pearls}
  ${gem(60, 52, 7, sc)}${gem(36, 60, 4, sc)}${gem(84, 60, 4, sc)}
  <path d="M60 3 L60 -4 M56.5 -0.5 L63.5 -0.5" stroke="${P.goldDeep}" stroke-width="2.2" stroke-linecap="round"/>`;
}

function queen(sc: string, id: string): string {
  const spire = (x: number, base: number, h: number, w: number): string =>
    `<path d="M${x - w} ${base} C${x - w} ${f(base - h * 0.45)} ${f(x - w * 0.3)} ${f(base - h * 0.78)} ${x} ${base - h} C${f(x + w * 0.3)} ${f(base - h * 0.78)} ${x + w} ${f(base - h * 0.45)} ${x + w} ${base} Z" fill="url(#${id}g)" ${st(1.8)}/>${pearl(x, base - h - 3.6, 3.6)}`;
  const spires = [
    spire(20, 78, 24, 6),
    spire(100, 78, 24, 6),
    spire(39, 76, 38, 7),
    spire(81, 76, 38, 7),
    spire(60, 74, 54, 9),
  ].join('');
  const drops = [
    [28, 100],
    [92, 100],
  ]
    .map(([x, y]) => `<path d="M${x} 88 L${x} ${y! - 4}" stroke="${P.goldDeep}" stroke-width="1.4"/>${pearl(x!, y!, 4.4)}`)
    .join('');
  const band = Array.from({ length: 7 }, (_, i) => pearl(30 + i * 10, 79.5, 1.9)).join('');
  return `
  ${spires}
  <path d="M16 78 Q60 62 104 78 L101 91 Q60 80 19 91 Z" fill="url(#${id}g)" ${st()}/>
  <path d="M20 84 Q60 72 100 84" fill="none" stroke="${P.goldDeep}" stroke-width="1" opacity=".5"/>
  ${band}${drops}
  ${gem(60, 56, 6.4, sc)}${gem(39, 62, 3.6, sc)}${gem(81, 62, 3.6, sc)}`;
}

function jack(sc: string, suit: Suit, id: string): string {
  const plume = (side: 1 | -1, fill: string): string => {
    const x = (v: number): number => f(60 + side * (v - 60));
    return `<path d="M${x(60)} 58 C${x(36)} 54 ${x(24)} 30 ${x(34)} 6 C${x(42)} 22 ${x(56)} 30 ${x(60)} 58 Z" fill="${fill}" ${st(1.8)}/>
    <path d="M${x(59)} 54 C${x(48)} 40 ${x(40)} 26 ${x(35)} 12" fill="none" stroke="${P.goldDeep}" stroke-width="1.2" opacity=".75"/>
    <path d="M${x(54)} 44 L${x(44)} 44 M${x(50)} 34 L${x(41)} 31 M${x(46)} 24 L${x(39)} 19" stroke="${P.goldDeep}" stroke-width="1" opacity=".5" stroke-linecap="round"/>`;
  };
  return `
  ${plume(-1, sc)}${plume(1, `url(#${id}g)`)}
  <rect x="49" y="52" width="22" height="10" rx="3.5" fill="url(#${id}g)" ${st(1.6)}/>
  <path d="M26 62 L94 62 L94 84 Q94 105 60 113 Q26 105 26 84 Z" fill="${P.paperLight}" ${st(2.8)}/>
  <path d="M33 69 L87 69 L87 84 Q87 99 60 107 Q33 99 33 84 Z" fill="none" stroke="${P.gold}" stroke-width="1.2"/>
  <path d="M33 69 L87 69 L87 77 L33 77 Z" fill="url(#${id}g)" stroke="${P.goldDeep}" stroke-width="1"/>
  ${[44, 60, 76].map((x) => `<circle cx="${x}" cy="73" r="1.7" fill="${sc}"/>`).join('')}
  ${suitMarkup(suit, 60, 92, 24, sc)}
  `;
}

export function courtEmblem(rank: Rank, suit: Suit, suitFill: string, id: string): string {
  return rank === 'K' ? king(suitFill, id) : rank === 'Q' ? queen(suitFill, id) : jack(suitFill, suit, id);
}
