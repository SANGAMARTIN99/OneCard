import type { Card, Rank, Rng, Suit } from './types';
import { RANKS, SUITS } from './types';

/** Builds one or two standard 52-card decks. Ids: "d{deck}-{suit}-{rank}". */
export function buildDeck(decks: 1 | 2): Card[] {
  const cards: Card[] = [];
  for (let d = 0; d < decks; d++) {
    for (const suit of SUITS) {
      for (const rank of RANKS) {
        cards.push({ id: `d${d}-${suit}-${rank}`, suit, rank });
      }
    }
  }
  return cards;
}

/** Fisher–Yates shuffle. Never mutates the input; returns a new array. */
export function shuffle<T>(items: readonly T[], rng: Rng): T[] {
  const out = [...items];
  for (let i = out.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    const a = out[i]!;
    const b = out[j]!;
    out[i] = b;
    out[j] = a;
  }
  return out;
}

/** FNV-1a 32-bit string hash. */
function hashSeed(seed: string): number {
  let h = 0x811c9dc5;
  for (let i = 0; i < seed.length; i++) {
    h ^= seed.charCodeAt(i);
    h = Math.imul(h, 0x01000193);
  }
  return h >>> 0;
}

/**
 * Deterministic RNG (mulberry32). Used for tests, golden games, and any
 * consumer that needs reproducible shuffles. The online server passes a
 * `crypto`-backed RNG instead (spec §3).
 */
export function createRng(seed: string): Rng {
  let a = hashSeed(seed);
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/**
 * Random RNG. The engine itself defaults to `Math.random` only for optional
 * convenience paths (e.g. bots without an injected rng). The online server
 * injects a `crypto`-backed RNG for all shuffles (spec §3); tests inject
 * `createRng` seeds.
 */
export const randomRng: Rng = Math.random;

/** Point values (Crazy Eights scoring) — used for deadlock tiebreaks and stats. */
const POINTS = {
  A: 1,
  '2': 2,
  '3': 3,
  '4': 4,
  '5': 5,
  '6': 6,
  '7': 7,
  '8': 50,
  '9': 9,
  '10': 10,
  J: 10,
  Q: 10,
  K: 10,
} as const;

export function cardPoints(card: Card): number {
  return POINTS[card.rank];
}

/** Suit/rank of a card id ("d0-H-7" -> { suit: 'H', rank: '7' }); undefined if malformed. */
export function parseCardId(id: string): { suit: Suit; rank: Rank } | undefined {
  const parts = id.split('-');
  if (parts.length !== 3) return undefined;
  const [, suit, rank] = parts;
  if (!SUITS.includes(suit as Suit) || !RANKS.includes(rank as Rank)) return undefined;
  return { suit: suit as Suit, rank: rank as Rank };
}
