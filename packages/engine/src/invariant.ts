import { buildDeck } from './cards';
import type { GameState } from './types';

/** Total cards that should be in play (draw + discard + all hands). */
export function expectedCardCount(state: GameState): number {
  return 52 * state.rules.decks;
}

function allCards(state: GameState) {
  return [...state.drawPile, ...state.discardPile, ...state.players.flatMap((p) => p.hand)];
}

/** Returns the first duplicated card id found, or null. */
export function findDuplicateCardId(state: GameState): string | null {
  const seen = new Set<string>();
  for (const card of allCards(state)) {
    if (seen.has(card.id)) return card.id;
    seen.add(card.id);
  }
  return null;
}

/** Throws when card conservation is violated (spec §5.7 invariant). */
export function assertCardConservation(state: GameState): void {
  const total = allCards(state).length;
  const expected = expectedCardCount(state);
  if (total !== expected) {
    throw new Error(`card conservation violated: ${total} cards, expected ${expected}`);
  }
  const dup = findDuplicateCardId(state);
  if (dup) throw new Error(`duplicate card id: ${dup}`);
  const valid = new Set(buildDeck(state.rules.decks).map((c) => c.id));
  for (const card of allCards(state)) {
    if (!valid.has(card.id)) throw new Error(`foreign card id: ${card.id}`);
  }
}
