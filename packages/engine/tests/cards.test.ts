import { describe, expect, it } from 'vitest';
import { buildDeck, cardPoints, createRng, parseCardId, shuffle } from '../src/cards.js';
import { assertCardConservation, findDuplicateCardId } from '../src/invariant.js';

describe('cards', () => {
  it('builds a unique 52-card deck per deck index', () => {
    const d0 = buildDeck(1);
    expect(d0).toHaveLength(52);
    const ids = new Set(d0.map((c) => c.id));
    expect(ids.size).toBe(52);
    const d2 = buildDeck(2);
    expect(d2).toHaveLength(104);
    const ids2 = new Set(d2.map((c) => c.id));
    expect(ids2.size).toBe(104);
    // 4 suits x 13 ranks per deck
    for (const deck of [d0, d2.slice(0, 52), d2.slice(52)]) {
      const suits = new Set(deck.map((c) => c.suit));
      const ranks = new Set(deck.map((c) => c.rank));
      expect(suits.size).toBe(4);
      expect(ranks.size).toBe(13);
    }
  });

  it('uses the spec id format d{deck}-{suit}-{rank}', () => {
    const d = buildDeck(1);
    expect(d.find((c) => c.suit === 'H' && c.rank === '7')!.id).toBe('d0-H-7');
    expect(d.find((c) => c.suit === 'S' && c.rank === 'Q')!.id).toBe('d0-S-Q');
    const d2 = buildDeck(2);
    expect(d2.find((c) => c.id === 'd1-H-7')).toEqual({ id: 'd1-H-7', suit: 'H', rank: '7' });
  });

  it('shuffles without mutating the input and deterministically per seed', () => {
    const deck = buildDeck(1);
    const copy = [...deck];
    const shuffled = shuffle(deck, createRng('s1'));
    expect(deck).toEqual(copy); // input untouched
    expect(shuffled).not.toEqual(deck); // (practically always) reordered
    expect(shuffled.slice().sort((a, b) => a.id.localeCompare(b.id))).toEqual(
      deck.slice().sort((a, b) => a.id.localeCompare(b.id)),
    );
    // same seed, same order; different seed, (practically) different order
    expect(shuffle(deck, createRng('s1'))).toEqual(shuffled);
    expect(shuffle(deck, createRng('s2'))).not.toEqual(shuffled);
  });

  it('createRng is deterministic and in [0, 1)', () => {
    const a = createRng('seed');
    const b = createRng('seed');
    const seqA = Array.from({ length: 100 }, () => a());
    const seqB = Array.from({ length: 100 }, () => b());
    expect(seqA).toEqual(seqB);
    for (const v of seqA) {
      expect(v).toBeGreaterThanOrEqual(0);
      expect(v).toBeLessThan(1);
    }
    expect(new Set(seqA).size).toBeGreaterThan(90); // well distributed
  });

  it('scores points per Crazy Eights values', () => {
    expect(cardPoints({ id: 'd0-H-8', suit: 'H', rank: '8' })).toBe(50);
    expect(cardPoints({ id: 'd0-S-K', suit: 'S', rank: 'K' })).toBe(10);
    expect(cardPoints({ id: 'd0-S-A', suit: 'S', rank: 'A' })).toBe(1);
    expect(cardPoints({ id: 'd0-C-5', suit: 'C', rank: '5' })).toBe(5);
  });

  it('parses card ids', () => {
    expect(parseCardId('d0-H-7')).toEqual({ suit: 'H', rank: '7' });
    expect(parseCardId('d1-S-Q')).toEqual({ suit: 'S', rank: 'Q' });
    expect(parseCardId('bad')).toBeUndefined();
    expect(parseCardId('d0-X-7')).toBeUndefined();
    expect(parseCardId('d0-H-77')).toBeUndefined();
  });

  it('conservation helper catches violations', () => {
    // Duplicate id: the 7 of hearts appears twice.
    expect(
      findDuplicateCardId({
        rules: { decks: 1 },
        drawPile: [],
        discardPile: [],
        players: [{ id: 'a', hand: [{ id: 'd0-H-7', suit: 'H', rank: '7' }, { id: 'd0-H-7', suit: 'H', rank: '7' }], calledLast: false }],
        variant: 'switch',
      } as unknown as Parameters<typeof findDuplicateCardId>[0]),
    ).toBe('d0-H-7');
    // Wrong total count.
    expect(() =>
      assertCardConservation({
        rules: { decks: 1 },
        drawPile: buildDeck(1).slice(0, 50),
        discardPile: [],
        players: [{ id: 'a', hand: [], calledLast: false }],
      } as unknown as Parameters<typeof assertCardConservation>[0]),
    ).toThrow(/conservation/);
    // Foreign card id.
    expect(() =>
      assertCardConservation({
        rules: { decks: 1 },
        drawPile: buildDeck(1).slice(1),
        discardPile: [],
        players: [{ id: 'a', hand: [{ id: 'fake', suit: 'H', rank: '7' }], calledLast: false }],
      } as unknown as Parameters<typeof assertCardConservation>[0]),
    ).toThrow(/foreign/);
  });
});
