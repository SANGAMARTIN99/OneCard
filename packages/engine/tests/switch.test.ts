import { describe, expect, it } from 'vitest';
import { getLegalActions } from '../src/game.js';
import type { Action } from '../src/types.js';
import { applyOk, applyReject, C, rig, rulesFor } from './helpers.js';

const SW = () => ({ variant: 'switch', rules: rulesFor('classic') }) as const;

function playIds(state: ReturnType<typeof rig>, playerId: string): string[] {
  return getLegalActions(state, playerId)
    .filter((a): a is Extract<Action, { type: 'play' }> => a.type === 'play')
    .map((a) => a.cardId);
}

describe('switch power cards (spec 5.5 table)', () => {
  it('a plain card just advances the turn', () => {
    const state = rig({
      ...SW(),
      hands: [[C('H', '9'), C('H', '5')], [C('H', '3')], [C('S', '6')]],
      topCard: C('H', '7'),
    });
    const { state: after, events } = applyOk(state, 'p0', { type: 'play', cardId: C('H', '9').id });
    expect(after.currentSeat).toBe(1);
    expect(after.activeSuit).toBe('H');
    expect(events.map((e) => e.type)).toEqual(['played', 'turnPassed']); // suit unchanged: no event
  });

  it('2: next player must draw 2 unless they can stack', () => {
    const state = rig({
      ...SW(),
      hands: [[C('H', '2'), C('H', '5')], [C('D', '9')], [C('S', '6')]],
      topCard: C('H', '7'),
    });
    const { state: after, events } = applyOk(state, 'p0', { type: 'play', cardId: C('H', '2').id });
    expect(after.pendingPenalty).toEqual({ count: 2, kind: 'two' });
    expect(after.currentSeat).toBe(1);
    expect(events).toContainEqual(
      expect.objectContaining({ type: 'penaltyApplied', toPlayerId: 'p1', count: 2, kind: 'two' }),
    );
    // p1 has no counter: must draw the pending total and lose the turn.
    const actions = getLegalActions(after, 'p1');
    expect(actions.some((a) => a.type === 'play')).toBe(false);
    expect(actions.some((a) => a.type === 'draw')).toBe(true);
    expect(actions.some((a) => a.type === 'pass')).toBe(false);
    const drew = applyOk(after, 'p1', { type: 'draw' });
    expect(drew.state.players[1]!.hand).toHaveLength(3);
    expect(drew.state.pendingPenalty).toBeNull();
    expect(drew.state.currentSeat).toBe(2);
    expect(drew.events).toContainEqual(expect.objectContaining({ type: 'drawn', count: 2 }));
  });

  it('3: next player must draw 3', () => {
    const state = rig({
      ...SW(),
      hands: [[C('H', '3'), C('H', '5')], [C('D', '9')], [C('S', '6')]],
      topCard: C('H', '7'),
    });
    const { state: after } = applyOk(state, 'p0', { type: 'play', cardId: C('H', '3').id });
    expect(after.pendingPenalty).toEqual({ count: 3, kind: 'three' });
    const drew = applyOk(after, 'p1', { type: 'draw' });
    expect(drew.state.players[1]!.hand).toHaveLength(4);
    expect(drew.state.currentSeat).toBe(2);
  });

  it('Ace: wild — playable on anything and chooses the new suit', () => {
    const state = rig({
      ...SW(),
      hands: [[C('D', '4'), C('C', 'A')], [C('H', '2'), C('S', '9')], [C('S', '6')]],
      topCard: C('H', '7'),
    });
    // The Ace is legal even though it matches nothing (the 4 does not).
    const ids = playIds(state, 'p0');
    expect(ids).toContain(C('C', 'A').id);
    expect(ids).not.toContain(C('D', '4').id);
    expect(ids.filter((id) => id === C('C', 'A').id)).toHaveLength(4); // one per suit choice
    const { state: after, events } = applyOk(state, 'p0', {
      type: 'play',
      cardId: C('C', 'A').id,
      chosenSuit: 'S',
    });
    expect(after.activeSuit).toBe('S');
    expect(after.pendingPenalty).toBeNull();
    expect(events.some((e) => e.type === 'suitChanged' && e.suit === 'S')).toBe(true);
    expect(after.currentSeat).toBe(1);
    // p1 must match spades (the 2 of hearts matches neither suit nor rank).
    expect(playIds(after, 'p1')).toEqual([C('S', '9').id]);
  });
});

describe('skip and reverse', () => {
  it('Jack skips the next player', () => {
    const state = rig({
      ...SW(),
      hands: [[C('H', 'J'), C('H', '5')], [C('D', '9')], [C('S', '6')]],
      topCard: C('H', '7'),
    });
    const { state: after, events } = applyOk(state, 'p0', { type: 'play', cardId: C('H', 'J').id });
    expect(after.currentSeat).toBe(2);
    expect(events).toContainEqual(expect.objectContaining({ type: 'skipped', seat: 1 }));
  });

  it('King reverses direction in 3+ player games', () => {
    const state = rig({
      ...SW(),
      hands: [[C('H', 'K'), C('H', '5')], [C('D', '9')], [C('S', '6')]],
      topCard: C('H', '7'),
    });
    const { state: after, events } = applyOk(state, 'p0', { type: 'play', cardId: C('H', 'K').id });
    expect(after.direction).toBe(-1);
    expect(after.currentSeat).toBe(2); // play order now runs p0 -> p2 -> p1
    expect(events.some((e) => e.type === 'directionReversed')).toBe(true);
  });

  it('King acts as skip in a 2-player game (default)', () => {
    const state = rig({
      ...SW(),
      players: ['a', 'b'],
      hands: [[C('H', 'K'), C('H', '5')], [C('D', '9')]],
      topCard: C('H', '7'),
    });
    const { state: after, events } = applyOk(state, 'a', { type: 'play', cardId: C('H', 'K').id });
    expect(after.direction).toBe(1); // direction untouched
    expect(after.currentSeat).toBe(0); // same player goes again
    expect(events.some((e) => e.type === 'skipped')).toBe(true);
  });

  it('King-as-skip when configured, in any player count', () => {
    const rules = rulesFor('classic');
    rules.switch.king.effect = 'skip';
    const state = rig({
      ...SW(),
      rules,
      hands: [[C('H', 'K'), C('H', '5')], [C('D', '9')], [C('S', '6')]],
      topCard: C('H', '7'),
    });
    const { state: after } = applyOk(state, 'p0', { type: 'play', cardId: C('H', 'K').id });
    expect(after.direction).toBe(1);
    expect(after.currentSeat).toBe(2);
  });

  it('Jack in a 2-player game means the same player plays again', () => {
    const state = rig({
      ...SW(),
      players: ['a', 'b'],
      hands: [[C('H', 'J'), C('H', '5')], [C('D', '9')]],
      topCard: C('H', '7'),
    });
    const { state: after } = applyOk(state, 'a', { type: 'play', cardId: C('H', 'J').id });
    expect(after.currentSeat).toBe(0);
  });
});

describe('penalty stacking (spec 5.5)', () => {
  it('a 2 counter adds to the pending penalty and passes it on (2 on 2 = 4)', () => {
    const state = rig({
      ...SW(),
      hands: [[C('H', '2'), C('H', '5')], [C('D', '2'), C('C', '3')], [C('S', '6')]],
      topCard: C('H', '7'),
    });
    const two = applyOk(state, 'p0', { type: 'play', cardId: C('H', '2').id });
    expect(two.state.pendingPenalty).toEqual({ count: 2, kind: 'two' });
    // p1 counters with their 2 — even from another suit (penalty cards may stack cross-suit).
    expect(playIds(two.state, 'p1')).toContain(C('D', '2').id);
    const four = applyOk(two.state, 'p1', { type: 'play', cardId: C('D', '2').id });
    expect(four.state.pendingPenalty).toEqual({ count: 4, kind: 'two' });
    expect(four.state.currentSeat).toBe(2);
    // p2 has no counter and must draw 4.
    const drew = applyOk(four.state, 'p2', { type: 'draw' });
    expect(drew.state.players[2]!.hand).toHaveLength(5);
    expect(drew.state.pendingPenalty).toBeNull();
    expect(drew.state.currentSeat).toBe(0);
  });

  it('mixed stacking (3 on 2) becomes kind mixed; a further 3 makes 8', () => {
    const state = rig({
      ...SW(),
      hands: [[C('H', '2'), C('H', '5')], [C('D', '3'), C('D', '9')], [C('S', '6')]],
      topCard: C('H', '7'),
    });
    const two = applyOk(state, 'p0', { type: 'play', cardId: C('H', '2').id });
    const five = applyOk(two.state, 'p1', { type: 'play', cardId: C('D', '3').id });
    expect(five.state.pendingPenalty).toEqual({ count: 5, kind: 'mixed' });
    // Stacked across players: p2 receives it and passes a 3 on (8 total).
    const sevenState = rig({
      ...SW(),
      hands: [
        five.state.players[0]!.hand,
        five.state.players[1]!.hand,
        [C('C', '3'), C('C', '4'), C('C', '5')],
      ],
      topCard: C('D', '3'),
      currentSeat: 2,
      pendingPenalty: five.state.pendingPenalty,
    });
    expect(playIds(sevenState, 'p2')).toContain(C('C', '3').id);
    const seven = applyOk(sevenState, 'p2', { type: 'play', cardId: C('C', '3').id });
    expect(seven.state.pendingPenalty).toEqual({ count: 8, kind: 'mixed' });
  });

  it('while a penalty is pending no other card is legal — not even an Ace or Jack', () => {
    const state = rig({
      ...SW(),
      hands: [[C('H', '2'), C('H', '5')], [C('D', 'A'), C('S', 'J'), C('D', '4'), C('D', '2')], [C('S', '6')]],
      topCard: C('H', '7'),
    });
    const two = applyOk(state, 'p0', { type: 'play', cardId: C('H', '2').id });
    const ids = playIds(two.state, 'p1');
    expect(ids).toEqual([C('D', '2').id]);
    expect(applyReject(two.state, 'p1', { type: 'play', cardId: C('S', 'J').id })).toBe(
      'PENALTY_PENDING',
    );
    expect(
      applyReject(two.state, 'p1', { type: 'play', cardId: C('D', 'A').id, chosenSuit: 'S' }),
    ).toBe('PENALTY_PENDING');
  });

  it('passing is illegal while a penalty is pending', () => {
    const state = rig({
      ...SW(),
      hands: [[C('H', '2'), C('H', '5')], [C('D', '9')], [C('S', '6')]],
      topCard: C('H', '7'),
    });
    const two = applyOk(state, 'p0', { type: 'play', cardId: C('H', '2').id });
    expect(applyReject(two.state, 'p1', { type: 'pass' })).toBe('PENALTY_PENDING');
  });

  it('the victim may choose to draw the pending total even when holding a counter', () => {
    const state = rig({
      ...SW(),
      hands: [[C('H', '2'), C('H', '5')], [C('D', '2'), C('C', '5')], [C('S', '6')]],
      topCard: C('H', '7'),
    });
    const two = applyOk(state, 'p0', { type: 'play', cardId: C('H', '2').id });
    const actions = getLegalActions(two.state, 'p1');
    expect(actions.some((a) => a.type === 'play')).toBe(true);
    expect(actions.some((a) => a.type === 'draw')).toBe(true); // voluntary draw
    const drew = applyOk(two.state, 'p1', { type: 'draw' });
    expect(drew.state.players[1]!.hand).toHaveLength(4); // 2 cards + 2 drawn
    expect(drew.state.pendingPenalty).toBeNull();
  });

  it('draw pile emptying mid-penalty reshuffles the discard and continues drawing', () => {
    const state = rig({
      ...SW(),
      hands: [[C('H', '2'), C('H', '5')], [C('D', '9')], [C('S', '6')]],
      topCard: C('H', '7'),
      discardPrefix: [C('C', '4'), C('D', '8')],
      drawPile: [C('S', '3')],
      padDrawPile: false,
    });
    const two = applyOk(state, 'p0', { type: 'play', cardId: C('H', '2').id });
    const drew = applyOk(two.state, 'p1', { type: 'draw' });
    // 1 from the pile, then a reshuffle, then the rest from the reshuffled discards.
    expect(drew.events.some((e) => e.type === 'reshuffled')).toBe(true);
    expect(drew.state.players[1]!.hand).toHaveLength(3); // D9 + S3 + one reshuffled card
    expect(drew.state.pendingPenalty).toBeNull();
    expect(drew.state.discardPile).toEqual([C('H', '2')]);
    expect(drew.state.drawPile).toHaveLength(2); // two reshuffled cards left
  });

  it('with stacking off (switch.simple) the victim cannot counter', () => {
    const rules = rulesFor('simple');
    const state = rig({
      ...SW(),
      rules,
      hands: [[C('H', '2'), C('H', '5')], [C('D', '2'), C('C', '5')], [C('S', '6')]],
      topCard: C('H', '7'),
    });
    const two = applyOk(state, 'p0', { type: 'play', cardId: C('H', '2').id });
    expect(playIds(two.state, 'p1')).toEqual([]);
    expect(applyReject(two.state, 'p1', { type: 'play', cardId: C('D', '2').id })).toBe(
      'PENALTY_PENDING',
    );
  });

  it('sameRank stacking only allows the same rank to counter', () => {
    const rules = rulesFor('classic');
    rules.switch.stackPenalties = 'sameRank';
    const state = rig({
      ...SW(),
      rules,
      hands: [[C('H', '2'), C('H', '5')], [C('D', '2'), C('C', '3')], [C('S', '6')]],
      topCard: C('H', '7'),
    });
    const two = applyOk(state, 'p0', { type: 'play', cardId: C('H', '2').id });
    expect(playIds(two.state, 'p1')).toEqual([C('D', '2').id]); // the 3 cannot counter a 2
    expect(applyReject(two.state, 'p1', { type: 'play', cardId: C('C', '3').id })).toBe(
      'PENALTY_PENDING',
    );
  });

  it('Ace of spades draws 5 in hardcore and stacks like other penalties', () => {
    const rules = rulesFor('hardcore');
    const state = rig({
      ...SW(),
      rules,
      hands: [[C('S', 'A'), C('H', '5')], [C('D', '2'), C('C', '5')], [C('S', '6')]],
      topCard: C('H', '7'),
    });
    const played = applyOk(state, 'p0', { type: 'play', cardId: C('S', 'A').id, chosenSuit: 'S' });
    expect(played.state.pendingPenalty).toEqual({ count: 5, kind: 'ace' });
    expect(played.state.activeSuit).toBe('S'); // still wild: suit chosen
    // A 2 counter stacks onto the ace penalty -> mixed 7.
    const stacked = applyOk(played.state, 'p1', { type: 'play', cardId: C('D', '2').id });
    expect(stacked.state.pendingPenalty).toEqual({ count: 7, kind: 'mixed' });
  });
});

describe('question cards: Q and 8 (spec 5.5)', () => {
  it('playing a Q holds the turn: the player must answer', () => {
    const state = rig({
      ...SW(),
      hands: [[C('H', 'Q'), C('H', '3'), C('H', '9')], [C('D', '9')], [C('S', '6')]],
      topCard: C('H', '7'),
    });
    const { state: after, events } = applyOk(state, 'p0', { type: 'play', cardId: C('H', 'Q').id });
    expect(after.pendingQuestion).toEqual({ suit: 'H' });
    expect(after.currentSeat).toBe(0); // same player answers
    expect(events.some((e) => e.type === 'questionAsked' && e.suit === 'H')).toBe(true);
    // Only same-suit cards or another question card are legal answers.
    expect(playIds(after, 'p0')).toEqual([C('H', '3').id, C('H', '9').id]);
  });

  it('the 8 is also a question card in Switch (not a wild)', () => {
    const state = rig({
      ...SW(),
      hands: [[C('H', '8'), C('D', '4')], [C('D', '9')], [C('S', '6')]],
      topCard: C('D', '8'),
    });
    // The 8 is only playable via rank match (D4 on the table).
    expect(playIds(state, 'p0')).toContain(C('H', '8').id);
    const { state: after } = applyOk(state, 'p0', { type: 'play', cardId: C('H', '8').id });
    expect(after.pendingQuestion).toEqual({ suit: 'H' });
    // An Ace is NOT an answer unless it is the same suit (default rule).
    const aceState = rig({
      ...SW(),
      hands: [[C('H', 'Q'), C('S', 'A'), C('D', '2')], [C('D', '9')], [C('S', '6')]],
      topCard: C('H', '7'),
    });
    const q = applyOk(aceState, 'p0', { type: 'play', cardId: C('H', 'Q').id });
    expect(playIds(q.state, 'p0')).not.toContain(C('S', 'A').id);
    expect(
      applyReject(q.state, 'p0', { type: 'play', cardId: C('S', 'A').id, chosenSuit: 'S' }),
    ).toBe('MUST_ANSWER_QUESTION');
  });

  it('answering with the same suit clears the question and fires card effects', () => {
    const state = rig({
      ...SW(),
      hands: [[C('H', 'Q'), C('H', 'J'), C('H', '5')], [C('D', '9')], [C('S', '6')]],
      topCard: C('H', '7'),
    });
    const q = applyOk(state, 'p0', { type: 'play', cardId: C('H', 'Q').id });
    const answered = applyOk(q.state, 'p0', { type: 'play', cardId: C('H', 'J').id });
    expect(answered.state.pendingQuestion).toBeNull();
    // The answer's skip effect fired: p1 was skipped.
    expect(answered.state.currentSeat).toBe(2);
    expect(answered.state.discardPile.map((c) => c.id)).toEqual([C('H', '7').id, C('H', 'Q').id, C('H', 'J').id]);
  });

  it('answering with another question card chains a new question in the new suit', () => {
    const state = rig({
      ...SW(),
      hands: [[C('H', 'Q'), C('S', '8'), C('S', '2')], [C('D', '9')], [C('S', '6')]],
      topCard: C('H', '7'),
    });
    const q = applyOk(state, 'p0', { type: 'play', cardId: C('H', 'Q').id });
    // The 8 of spades is a valid answer (question card of any suit).
    expect(playIds(q.state, 'p0')).toContain(C('S', '8').id);
    const chained = applyOk(q.state, 'p0', { type: 'play', cardId: C('S', '8').id });
    expect(chained.state.pendingQuestion).toEqual({ suit: 'S' });
    expect(chained.state.currentSeat).toBe(0);
    expect(chained.state.activeSuit).toBe('S');
  });

  it('answering with a 2 of the suit imposes the penalty on the next player', () => {
    const state = rig({
      ...SW(),
      hands: [[C('H', 'Q'), C('H', '2'), C('H', '5')], [C('D', '9')], [C('S', '6')]],
      topCard: C('H', '7'),
    });
    const q = applyOk(state, 'p0', { type: 'play', cardId: C('H', 'Q').id });
    const answered = applyOk(q.state, 'p0', { type: 'play', cardId: C('H', '2').id });
    expect(answered.state.pendingQuestion).toBeNull();
    expect(answered.state.pendingPenalty).toEqual({ count: 2, kind: 'two' });
    expect(answered.state.currentSeat).toBe(1);
  });

  it('failing to answer draws the fail penalty and passes the turn', () => {
    const state = rig({
      ...SW(),
      hands: [[C('H', 'Q'), C('D', '4')], [C('D', '9')], [C('S', '6')]],
      topCard: C('H', '7'),
    });
    const q = applyOk(state, 'p0', { type: 'play', cardId: C('H', 'Q').id });
    // No same-suit card and no other question card: only drawing (the fail) is legal.
    expect(playIds(q.state, 'p0')).toEqual([]);
    const actions = getLegalActions(q.state, 'p0');
    expect(actions.some((a) => a.type === 'draw')).toBe(true);
    expect(actions.some((a) => a.type === 'pass')).toBe(false);
    const failed = applyOk(q.state, 'p0', { type: 'draw' });
    expect(failed.state.pendingQuestion).toBeNull();
    expect(failed.state.currentSeat).toBe(1);
    expect(failed.state.players[0]!.hand).toHaveLength(2); // D4 + fail draw
    expect(failed.events).toContainEqual(
      expect.objectContaining({ type: 'questionFailed', playerId: 'p0', drawn: 1 }),
    );
  });

  it('a question card as the last-but-one card: answer with the last card to win', () => {
    const state = rig({
      ...SW(),
      hands: [[C('H', 'Q'), C('H', '6')], [C('D', '9')], [C('S', '6')]],
      topCard: C('H', '7'),
    });
    const q = applyOk(state, 'p0', { type: 'play', cardId: C('H', 'Q').id });
    const win = applyOk(q.state, 'p0', { type: 'play', cardId: C('H', '6').id });
    expect(win.state.phase).toBe('finished');
    expect(win.state.winners).toEqual(['p0']);
  });

  it('a question card as the last card cannot finish (power card) — must draw instead', () => {
    const state = rig({
      ...SW(),
      hands: [[C('H', 'Q')], [C('D', '9')], [C('S', '6')]],
      topCard: C('H', '7'),
    });
    // The Q is the only card: playing it would finish on a power card.
    expect(applyReject(state, 'p0', { type: 'play', cardId: C('H', 'Q').id })).toBe(
      'CANNOT_FINISH_ON_POWER_CARD',
    );
    expect(getLegalActions(state, 'p0').some((a) => a.type === 'draw')).toBe(true);
  });

  it('with question cards disabled (switch.simple) Q and 8 are plain cards', () => {
    const rules = rulesFor('simple');
    const state = rig({
      ...SW(),
      rules,
      hands: [[C('H', 'Q'), C('D', '4')], [C('D', '9')], [C('S', '6')]],
      topCard: C('H', '7'),
    });
    const { state: after } = applyOk(state, 'p0', { type: 'play', cardId: C('H', 'Q').id });
    expect(after.pendingQuestion).toBeNull();
    expect(after.currentSeat).toBe(1);
    // Q is not a power card here: it may finish the game.
    const finishState = rig({ ...SW(), rules, hands: [[C('H', 'Q')], [C('D', '9')], [C('S', '6')]], topCard: C('H', '7') });
    const fin = applyOk(finishState, 'p0', { type: 'play', cardId: C('H', 'Q').id });
    expect(fin.state.phase).toBe('finished');
  });

  it('answering with an Ace of the same suit is legal and its wild effect applies', () => {
    const state = rig({
      ...SW(),
      hands: [[C('H', 'Q'), C('H', 'A'), C('D', '4')], [C('D', '9')], [C('S', '6')]],
      topCard: C('H', '7'),
    });
    const q = applyOk(state, 'p0', { type: 'play', cardId: C('H', 'Q').id });
    expect(playIds(q.state, 'p0')).toContain(C('H', 'A').id);
    const wildAnswer = applyOk(q.state, 'p0', {
      type: 'play',
      cardId: C('H', 'A').id,
      chosenSuit: 'D',
    });
    expect(wildAnswer.state.pendingQuestion).toBeNull();
    expect(wildAnswer.state.activeSuit).toBe('D');
    expect(wildAnswer.state.currentSeat).toBe(1);
  });
});
