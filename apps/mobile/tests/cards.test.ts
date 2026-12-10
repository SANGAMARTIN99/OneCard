/** Artisan card SVG generator tests (52 faces × 2 color modes, badges, 3 card backs). */

import {
  ARTISAN_BACK_DESIGNS,
  buildBackSvg,
  buildFaceSvg,
  artisanPowerHintFor,
  RANKS,
  SUITS,
} from '../src/ui/cards/index.js';

describe('Artisan card art', () => {
  it('renders all 52 faces cleanly in classic and fourColor modes without <text> elements', () => {
    for (const mode of ['classic', 'fourColor'] as const) {
      for (const suit of SUITS) {
        for (const rank of RANKS) {
          const hint = artisanPowerHintFor(rank);
          const svg = buildFaceSvg(rank, suit, {
            suitMode: mode,
            powerHint: hint,
            idPrefix: `${rank}${suit}${mode[0]}`,
          });
          expect(svg.startsWith('<svg ')).toBe(true);
          expect(svg.endsWith('</svg>')).toBe(true);
          // Vector glyph outlines only — never <text> elements.
          expect(svg.includes('<text')).toBe(false);
          expect(svg.includes('<path')).toBe(true);
        }
      }
    }
  });

  it('produces unique gradient/clip IDs per prefix', () => {
    const a = buildFaceSvg('Q', 'H', { idPrefix: 'qh' });
    const b = buildFaceSvg('Q', 'H', { idPrefix: 'qh2' });
    expect(a).toContain('id="qhp"');
    expect(b).toContain('id="qh2p"');
    expect(a).not.toEqual(b);
  });

  it('renders all three Artisan card backs (kente, lattice, ruby)', () => {
    expect(ARTISAN_BACK_DESIGNS.map((b) => b.id)).toEqual(['kente', 'lattice', 'ruby']);
    for (const back of ARTISAN_BACK_DESIGNS) {
      const svg = buildBackSvg(back.id);
      expect(svg.startsWith('<svg ')).toBe(true);
      expect(svg.endsWith('</svg>')).toBe(true);
      expect(svg.includes('<text')).toBe(false);
    }
  });
});
