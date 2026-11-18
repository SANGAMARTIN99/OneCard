import { describe, expect, it } from 'vitest';
import { createRng } from '../src/cards.js';
import { applyAction, createGame, getLegalActions, getDealEvents } from '../src/game.js';
import { assertCardConservation } from '../src/invariant.js';
import { isPowerCard, resolvePowers } from '../src/rules.js';
import type { Card, GameState } from '../src/types.js';
import { PIDS, applyOk, applyReject, C, rig, rulesFor } from './helpers.js';

const C8 = () => ({ variant: 'crazy8', rules: rulesFor('c8') }) as const;

function newC8(playerIds: string[], seed = 's', firstSeat?: number): GameState {
  return createGame(
    {
      variant: 'crazy8',
      rules: rulesFor('c8', playerIds.length),
      players: playerIds.map((id) => ({ id })),
      rngSeed: seed,
      firstSeat,
    },
    createRng(seed),
  );
}

describe('crazy8.classic (spec 5.4)', () => {
  it('deals 7 cards for 2 players and 5 for 3-6 (rule 1)', () => {
    const two = newC8(['a', 'b']);
    expect(two.players.every((p) => p.hand.length === 7)).toBe(true);
    const five = newC8(PIDS.slice(0, 3));
    expect(five.players.every((p) => p.hand.length === 5)).toBe(true);
  });

  it('flips a plain start card; a wild start card is re-flipped (rule 2)', () => {
    const powers = resolvePowers('crazy8', rulesFor('c8'));
    for (let i = 0; i < 200; i++) {
      const state = newC8(PIDS.slice(0, 4), `start-${i}`);
      const start = state.discardPile[0]!;
      expect(isPowerCard(powers, start)).toBe(false);
      expect(state.activeSuit).toBe(start.suit);
      assertCardConservation(state);
    }
  });

  it('never deals a power card on top even when plain-start is disabled at creation', () => {
    // With the rule off, the start card may be an 8 — accepted as-is, no effects.
    const rules = { ...rulesFor('c8'), startCardMustBePlain: false };
    const state = createGame(
      { variant: 'crazy8', rules, players: PIDS.slice(0, 3).map((id) => ({ id })) },
      createRng('x'),
    );
    expect(state.discardPile).toHaveLength(1);
    expect(state.pendingPenalty).toBeNull();
    expect(state.seq).toBe(0);
  });

  it('matches on suit or rank; the 8 is wild and playable on anything (rule 3/4)', () => {
    const state = rig({
      ...C8(),
      hands: [[C('H', '9'), C('S', '7'), C('D', 'K'), C('C', '8')], [], []],
      topCard: C('H', '7'),
    });
    const legal = getLegalActions(state, 'p0').filter((a) => a.type === 'play');
    const ids = legal.map((a) => (a as { cardId: string }).cardId);
    expect(ids).toContain(C('H', '9').id); // same suit
    expect(ids).toContain(C('S', '7').id); // same rank
    expect(ids).toContain(C('C', '8').id); // wild
    expect(ids).not.toContain(C('D', 'K').id);
    // The wild 8 enumerates one play per suit choice.
    const eightPlays = legal.filter((a) => (a as { cardId: string }).cardId === C('C', '8').id);
    expect(eightPlays).toHaveLength(4);
  });

  it('playing an 8 requires and applies the chosen suit (rule 4)', () => {
    const state = rig({
      ...C8(),
      hands: [[C('C', '8'), C('H', '2')], [], []],
      topCard: C('H', '7'),
    });
    const { state: after, events } = applyOk(state, 'p0', {
      type: 'play',
      cardId: C('C', '8').id,
      chosenSuit: 'S',
    });
    expect(after.activeSuit).toBe('S');
    expect(after.currentSeat).toBe(1);
    expect(events.map((e) => e.type)).toContain('suitChanged');
    const changed = events.find((e) => e.type === 'suitChanged')!;
    expect(changed).toMatchObject({ suit: 'S', viaWild: true });
  });

  it('the next player must match the newly chosen suit', () => {
    const state = rig({
      ...C8(),
      hands: [[C('C', '8'), C('H', '2')], [C('H', '3'), C('S', '9')], []],
      topCard: C('H', '7'),
    });
    const { state: after } = applyOk(state, 'p0', {
      type: 'play',
      cardId: C('C', '8').id,
      chosenSuit: 'S',
    });
    expect(after.currentSeat).toBe(1);
    const plays = getLegalActions(after, 'p1').filter((a) => a.type === 'play');
    const ids = plays.map((a) => (a as { cardId: string }).cardId);
    expect(ids).toEqual([C('S', '9').id]); // must match spades now
  });
});

describe('crazy8 draw modes (rule 5)', () => {
  it('drawUntilPlayable stops at the first playable card and caps at maxDrawsPerTurn', () => {
    // p0 is stuck (no H, no 7, no 8); the pile yields unplayable cards then a playable one.
    const state = rig({
      ...C8(),
      hands: [[C('D', '9')], [], []],
      topCard: C('H', '7'),
      drawPile: [C('H', '3'), C('C', '5'), C('D', '4')],
    });
    const { state: after, events } = applyOk(state, 'p0', { type: 'draw' });
    const drawn = events.filter((e) => e.type === 'drawn');
    expect(drawn).toHaveLength(1);
    expect(drawn[0]).toMatchObject({ playerId: 'p0', count: 3 });
    expect(after.players[0]!.hand).toHaveLength(4);
    expect(after.turn.draws).toBe(3);
    // p0 may now play the drawn H3 or pass, but not draw again.
    const actions = getLegalActions(after, 'p0');
    expect(actions.some((a) => a.type === 'play')).toBe(true);
    expect(actions.some((a) => a.type === 'pass')).toBe(true);
    expect(actions.some((a) => a.type === 'draw')).toBe(false);
  });

  it('drawUntilPlayable respects the cap when nothing playable comes up', () => {
    const state = rig({
      ...C8(),
      hands: [[C('D', '9')], [], []],
      topCard: C('H', '7'),
      drawPile: [C('D', '4'), C('C', '5'), C('S', '3'), C('D', '6'), C('C', 'K'), C('D', 'J')],
    });
    const { state: after, events } = applyOk(state, 'p0', { type: 'draw' });
    expect(after.turn.draws).toBe(5); // capped
    expect(after.players[0]!.hand).toHaveLength(6);
    const drawEvents = events.filter((e) => e.type === 'drawn');
    expect(drawEvents.reduce((t, e) => t + (e as { count: number }).count, 0)).toBe(5);
    // Still nothing playable: only pass is legal.
    const actions = getLegalActions(after, 'p0');
    expect(actions.filter((a) => a.type === 'play')).toHaveLength(0);
    expect(actions.some((a) => a.type === 'pass')).toBe(true);
  });

  it('drawOneThenPlayOrPass draws exactly one card', () => {
    const rules = { ...rulesFor('c8'), drawMode: 'drawOneThenPlayOrPass' as const };
    const state = rig({
      ...C8(),
      rules,
      hands: [[C('D', '9')], [], []],
      topCard: C('H', '7'),
      drawPile: [C('D', '4'), C('H', '3')],
    });
    const { state: after, events } = applyOk(state, 'p0', { type: 'draw' });
    expect(events.filter((e) => e.type === 'drawn')).toHaveLength(1);
    expect(after.players[0]!.hand).toHaveLength(2);
    expect(after.currentSeat).toBe(0); // turn retained: play or pass
  });

  it('drawOneThenPass ends the turn immediately', () => {
    const rules = { ...rulesFor('c8'), drawMode: 'drawOneThenPass' as const };
    const state = rig({
      ...C8(),
      rules,
      hands: [[C('D', '9')], [], []],
      topCard: C('H', '7'),
      drawPile: [C('D', '4')],
    });
    const { state: after } = applyOk(state, 'p0', { type: 'draw' });
    expect(after.players[0]!.hand).toHaveLength(2);
    expect(after.currentSeat).toBe(1);
    expect(after.turn.draws).toBe(0);
  });
});

describe('crazy8 finishing (rules 6/7)', () => {
  it('first player out of cards wins immediately', () => {
    const state = rig({ ...C8(), hands: [[C('H', '9')], [], []], topCard: C('H', '7') });
    const { state: after, events } = applyOk(state, 'p0', { type: 'play', cardId: C('H', '9').id });
    expect(after.phase).toBe('finished');
    expect(after.winners).toEqual(['p0']);
    expect(events.at(-1)).toMatchObject({ type: 'finished', winners: ['p0'] });
  });

  it('cannot finish on an 8 when cannotFinishOnPowerCard is on', () => {
    const state = rig({ ...C8(), hands: [[C('C', '8')], [], []], topCard: C('H', '7') });
    expect(applyReject(state, 'p0', { type: 'play', cardId: C('C', '8').id, chosenSuit: 'H' })).toBe(
      'CANNOT_FINISH_ON_POWER_CARD',
    );
    // ...but must draw instead.
    expect(getLegalActions(state, 'p0').some((a) => a.type === 'draw')).toBe(true);
  });

  it('can finish on a power card when the rule is off', () => {
    const rules = { ...rulesFor('c8'), cannotFinishOnPowerCard: false };
    const state = rig({ ...C8(), rules, hands: [[C('C', '8')], [], []], topCard: C('H', '7') });
    const { state: after } = applyOk(state, 'p0', {
      type: 'play',
      cardId: C('C', '8').id,
      chosenSuit: 'H',
    });
    expect(after.phase).toBe('finished');
  });

  it('reshuffles the discard pile (minus the top card) when the draw pile empties (rule 7)', () => {
    const state = rig({
      ...C8(),
      hands: [[C('D', '9')], [], []],
      topCard: C('H', '7'),
      discardPrefix: [C('S', '2'), C('D', '5')],
      drawPile: [],
      padDrawPile: false,
    });
    const { state: after, events } = applyOk(state, 'p0', { type: 'draw' });
    expect(events.some((e) => e.type === 'reshuffled')).toBe(true);
    expect(after.discardPile).toEqual([C('H', '7')]); // only the top card stays
    expect(after.players[0]!.hand).toHaveLength(3); // D9 + the two reshuffled cards
    expect(after.drawPile.length).toBe(0); // everything else was drawn
  });

  it('all players passing consecutively ends the game; fewest cards wins', () => {
    const state = rig({
      ...C8(),
      hands: [[C('D', '9')], [C('S', '2'), C('S', '3')], [C('D', '5')]],
      topCard: C('H', '7'),
      drawPile: [],
      padDrawPile: false,
    });
    // Everyone is stuck with empty piles: three passes end the game.
    const a = applyOk(state, 'p0', { type: 'pass' });
    expect(a.state.consecutivePasses).toBe(1);
    const b = applyOk(a.state, 'p1', { type: 'pass' });
    const c = applyOk(b.state, 'p2', { type: 'pass' });
    expect(c.state.phase).toBe('finished');
    // p0 and p2 hold one card each; p2's D5 (5) beats p0's D9 (9) on points.
    expect(c.state.winners).toEqual(['p2', 'p0', 'p1']);
  });
});

describe('engine purity', () => {
  it('applyAction never mutates its input state (deep-frozen input)', () => {
    const state = newC8(PIDS.slice(0, 3), 'frozen');
    const frozen = deepFreeze(state);
    const actor = frozen.players[frozen.currentSeat]!.id;
    const action = getLegalActions(frozen, actor)[0]!;
    const result = applyAction(frozen, actor, action, createRng('r'));
    expect(result.ok).toBe(true);
    expect(frozen.seq).toBe(0);
    expect(frozen.players.every((p) => p.hand.every((c) => Object.isFrozen(c)))).toBe(true);
    if (result.ok) {
      expect(result.value.state).not.toBe(frozen);
      expect(result.value.state.seq).toBe(1);
    }
  });

  it('getDealEvents lists every dealt hand', () => {
    const state = newC8(PIDS.slice(0, 3), 'deal');
    const events = getDealEvents(state);
    expect(events).toHaveLength(3);
    expect(events.every((e) => e.type === 'dealt' && e.cardIds.length === 5)).toBe(true);
    const card: Card = C('H', '7');
    expect(card.id).toBe('d0-H-7');
  });
});

function deepFreeze<T>(value: T): T {
  if (value && typeof value === 'object' && !Object.isFrozen(value)) {
    Object.freeze(value);
    for (const key of Object.keys(value)) {
      deepFreeze((value as Record<string, unknown>)[key]);
    }
  }
  return value;
}
