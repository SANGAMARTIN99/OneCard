import { getLegalActions, resolvePowersFor } from './game';
import { isWild } from './rules';
import type { Action, BotLevel, GameState, Rng, Suit } from './types';
import { SUITS } from './types';

/** Probability a bot forgets the "One Card!" call when dropping to one card. */
const FORGET_RATE: Record<BotLevel, number> = { easy: 0, normal: 0.04, hard: 0.08 };
/** Probability a bot catches a forgotten call (host applies the time window). */
const CATCH_RATE: Record<BotLevel, number> = { easy: 0.1, normal: 0.6, hard: 0.95 };

function pick<T>(items: readonly T[], rng: Rng): T | undefined {
  if (items.length === 0) return undefined;
  return items[Math.floor(rng() * items.length)];
}

function suitCounts(hand: { suit: Suit }[]): Map<Suit, number> {
  const counts = new Map<Suit, number>();
  for (const c of hand) counts.set(c.suit, (counts.get(c.suit) ?? 0) + 1);
  return counts;
}

/** Wild suit choice: the suit the bot holds most of. */
function bestWildSuit(hand: { suit: Suit }[], rng: Rng): Suit {
  const counts = suitCounts(hand);
  let best: Suit = SUITS[0]!;
  let bestCount = -1;
  for (const suit of SUITS) {
    const count = counts.get(suit) ?? 0;
    if (count > bestCount || (count === bestCount && rng() < 0.5)) {
      best = suit;
      bestCount = count;
    }
  }
  return best;
}

interface PlayAction {
  type: 'play';
  cardId: string;
  chosenSuit?: Suit;
  callLast?: boolean;
}

function isPlay(a: Action): a is PlayAction {
  return a.type === 'play';
}

/**
 * Chooses an action for a bot. `rng` is required for determinism in tests;
 * the host drives any thinking delay (700-1600ms, spec §5.6) outside the engine.
 */
export function botChooseAction(
  state: GameState,
  playerId: string,
  level: BotLevel,
  rng: Rng = Math.random,
): Action | null {
  const legal = getLegalActions(state, playerId);
  if (legal.length === 0) return null;
  const seat = state.players.findIndex((p) => p.id === playerId);
  const me = state.players[seat]!;
  const powers = resolvePowersFor(state);

  // Catch a forgotten "One Card!" call.
  const catches = legal.filter((a): a is Extract<Action, { type: 'catchLast' }> => a.type === 'catchLast');
  const catchable = catches.length > 0 && rng() < CATCH_RATE[level];
  if (catchable) return pick(catches, rng)!;

  const plays = legal.filter(isPlay);
  const draws = legal.filter((a) => a.type === 'draw');
  const passes = legal.filter((a) => a.type === 'pass');

  // Attaching the call when a play would leave one card.
  const withCall = (play: PlayAction): PlayAction => {
    if (level !== 'easy' && me.hand.length === 2 && rng() < FORGET_RATE[level]) return play;
    return me.hand.length === 2 ? { ...play, callLast: true } : play;
  };

  if (level === 'easy') {
    // Random legal action; rarely strategic, never forgets the call.
    const pool: Action[] = [...plays, ...draws, ...passes];
    const chosen = pick(pool, rng);
    // Out-of-turn callers (host bot-catch loop) may have no turn action.
    if (!chosen) return null;
    return isPlay(chosen) ? withCall(chosen) : chosen;
  }

  // normal / hard: prefer non-wild, suit-dumping plays; save wilds and counters.
  const scored = plays.map((p) => {
    const card = me.hand.find((c) => c.id === p.cardId)!;
    let score = 0;
    if (isWild(powers, card)) score -= level === 'hard' ? 30 : 20;
    if (level === 'hard' && state.pendingPenalty) score += 10; // stack when facing a penalty
    const counts = suitCounts(me.hand);
    score += (counts.get(card.suit) ?? 0) * 2;
    // Use skips/penalties against the player closest to winning.
    const next = state.players[advanceSafe(state, state.currentSeat, 1)]!;
    if (next && next.hand.length <= 2) {
      if (card.rank === 'J' || card.rank === 'K') score += 8;
      if (card.rank === '2' || card.rank === '3') score += 8;
    }
    score += rng() * 2;
    return { play: p, score };
  });
  scored.sort((a, b) => b.score - a.score);
  const best = scored[0]?.play;

  if (best) {
    if (isWild(powers, me.hand.find((c) => c.id === best.cardId)!)) {
      return withCall({ ...best, chosenSuit: bestWildSuit(me.hand, rng) });
    }
    return withCall(best);
  }
  if (draws.length > 0) return draws[0]!;
  return passes[0] ?? null;
}

function advanceSafe(state: GameState, from: number, steps: number): number {
  const n = state.players.length;
  let seat = from;
  let remaining = steps;
  for (let guard = 0; guard < n * 2; guard++) {
    seat = (seat + state.direction + n) % n;
    if (state.winners.includes(state.players[seat]!.id)) continue;
    remaining -= 1;
    if (remaining === 0) return seat;
  }
  return seat;
}
