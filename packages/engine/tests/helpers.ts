import { buildDeck, createRng } from '../src/cards.js';
import { applyAction, createGame } from '../src/game.js';
import { assertCardConservation } from '../src/invariant.js';
import { crazy8Classic, switchClassic, switchHardcore, switchSimple } from '../src/presets.js';
import type {
  Action,
  Card,
  Direction,
  GameState,
  Rank,
  RuleConfig,
  Suit,
} from '../src/types.js';

/** Card helper: `C('H', '7')` -> { id: 'd0-H-7', suit: 'H', rank: '7' }. */
export function C(suit: Suit, rank: Rank, deck = 0): Card {
  return { id: `d${deck}-${suit}-${rank}`, suit, rank };
}

export const PIDS = ['p0', 'p1', 'p2', 'p3'];

export function rulesFor(
  preset: 'c8' | 'classic' | 'simple' | 'hardcore',
  playerCount = 3,
): RuleConfig {
  switch (preset) {
    case 'c8':
      return crazy8Classic(playerCount);
    case 'simple':
      return switchSimple(playerCount);
    case 'hardcore':
      return switchHardcore(playerCount);
    default:
      return switchClassic(playerCount);
  }
}

export interface RigOptions {
  variant?: 'crazy8' | 'switch';
  rules?: RuleConfig;
  players?: string[];
  hands?: Card[][];
  topCard?: Card;
  discardPrefix?: Card[];
  activeSuit?: Suit;
  drawPile?: Card[];
  currentSeat?: number;
  direction?: Direction;
  pendingPenalty?: GameState['pendingPenalty'];
  pendingQuestion?: GameState['pendingQuestion'];
  turnDraws?: number;
  consecutivePasses?: number;
  /** Set false for empty-pile scenarios; default true pads with unused cards. */
  padDrawPile?: boolean;
}

/**
 * Builds a GameState with exact hands, top card, and piles. The draw pile is
 * padded with unused deck cards so the conservation invariant always holds.
 */
export function rig(opts: RigOptions): GameState {
  const variant = opts.variant ?? 'switch';
  const rules = opts.rules ?? rulesFor(variant === 'crazy8' ? 'c8' : 'classic');
  const players = opts.players ?? PIDS.slice(0, Math.max(2, opts.hands?.length ?? 3));
  const hands = opts.hands ?? players.map(() => [] as Card[]);
  const topCard = opts.topCard ?? C('H', '7');
  const used = new Set<string>();
  for (const card of [...hands.flat(), ...(opts.discardPrefix ?? []), topCard, ...(opts.drawPile ?? [])]) {
    if (used.has(card.id)) throw new Error(`rig: duplicate card ${card.id}`);
    used.add(card.id);
  }
  const drawPile = [
    ...(opts.padDrawPile === false ? [] : buildDeck(rules.decks).filter((c) => !used.has(c.id))),
    ...(opts.drawPile ?? []),
  ];

  return {
    variant,
    rules,
    players: players.map((id, i) => ({ id, hand: [...(hands[i] ?? [])], calledLast: false })),
    drawPile: [...drawPile],
    discardPile: [...(opts.discardPrefix ?? []), topCard],
    currentSeat: opts.currentSeat ?? 0,
    direction: opts.direction ?? 1,
    activeSuit: opts.activeSuit ?? topCard.suit,
    pendingPenalty: opts.pendingPenalty ?? null,
    pendingQuestion: opts.pendingQuestion ?? null,
    phase: 'playing',
    winners: [],
    seq: 0,
    consecutivePasses: opts.consecutivePasses ?? 0,
    reshuffles: 0,
    turn: { draws: opts.turnDraws ?? 0 },
  };
}

const RNG = createRng('test');

/** Applies an action, asserting success. (Rigged states may hold partial
 * decks, so conservation is asserted separately where it applies.) */
export function applyOk(state: GameState, playerId: string, action: Action) {
  const result = applyAction(state, playerId, action, RNG);
  if (!result.ok) throw new Error(`action rejected: ${result.code} — ${result.message}`);
  return result.value;
}

/** Applies an action, expecting rejection; returns the reject code. */
export function applyReject(state: GameState, playerId: string, action: Action) {
  const result = applyAction(state, playerId, action, RNG);
  if (result.ok) throw new Error('action unexpectedly accepted');
  return result.code;
}

export { applyAction, createGame, assertCardConservation, createRng };
