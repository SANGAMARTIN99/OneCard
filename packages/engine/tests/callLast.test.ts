import { describe, expect, it } from 'vitest';
import { getLegalActions } from '../src/game.js';
import { applyOk, applyReject, C, rig, rulesFor } from './helpers.js';

const SW = () => ({ variant: 'switch', rules: rulesFor('classic') }) as const;

describe('the "One Card!" call (spec 5.5)', () => {
  it('declaring the call with the play sets calledLast and emits lastCalled', () => {
    const state = rig({
      ...SW(),
      hands: [[C('H', '9'), C('H', '4')], [C('D', '9')], [C('S', '6')]],
      topCard: C('H', '7'),
    });
    const { state: after, events } = applyOk(state, 'p0', {
      type: 'play',
      cardId: C('H', '9').id,
      callLast: true,
    });
    expect(after.players[0]!.calledLast).toBe(true);
    expect(after.players[0]!.hand).toHaveLength(1);
    expect(events).toContainEqual(expect.objectContaining({ type: 'lastCalled', playerId: 'p0' }));
  });

  it('forgetting the call leaves the player catchable', () => {
    const state = rig({
      ...SW(),
      hands: [[C('H', '9'), C('H', '4')], [C('D', '9')], [C('S', '6')]],
      topCard: C('H', '7'),
    });
    const { state: after } = applyOk(state, 'p0', { type: 'play', cardId: C('H', '9').id });
    expect(after.players[0]!.calledLast).toBe(false);
    expect(getLegalActions(after, 'p1').some((a) => a.type === 'catchLast')).toBe(true);
  });

  it('a catch makes the target draw the penalty and clears catchability', () => {
    const state = rig({
      ...SW(),
      hands: [[C('H', '9'), C('H', '4')], [C('D', '9'), C('D', '5')], [C('S', '6')]],
      topCard: C('H', '7'),
    });
    const forgot = applyOk(state, 'p0', { type: 'play', cardId: C('H', '9').id });
    const caught = applyOk(forgot.state, 'p1', { type: 'catchLast', targetId: 'p0' });
    expect(caught.state.players[0]!.hand).toHaveLength(3); // 1 + 2 penalty cards
    expect(caught.state.players[0]!.calledLast).toBe(false);
    expect(caught.events).toContainEqual(
      expect.objectContaining({ type: 'caught', byPlayerId: 'p1', targetPlayerId: 'p0', drawn: 2 }),
    );
    // No longer at one card: nobody can catch again.
    expect(
      getLegalActions(caught.state, 'p1').some((a) => a.type === 'catchLast' && a.targetId === 'p0'),
    ).toBe(false);
    // The catch did not disturb the turn.
    expect(caught.state.currentSeat).toBe(forgot.state.currentSeat);
  });

  it('catching a player who already called is rejected', () => {
    const state = rig({
      ...SW(),
      hands: [[C('H', '9'), C('H', '4')], [C('D', '9')], [C('S', '6')]],
      topCard: C('H', '7'),
    });
    const called = applyOk(state, 'p0', { type: 'play', cardId: C('H', '9').id, callLast: true });
    expect(applyReject(called.state, 'p1', { type: 'catchLast', targetId: 'p0' })).toBe(
      'NOT_CATCHABLE',
    );
  });

  it('catching a player with more than one card is rejected', () => {
    const state = rig({
      ...SW(),
      hands: [[C('H', '9'), C('H', '4')], [C('D', '9')], [C('S', '6')]],
      topCard: C('H', '7'),
    });
    expect(applyReject(state, 'p1', { type: 'catchLast', targetId: 'p0' })).toBe('NOT_CATCHABLE');
    expect(applyReject(state, 'p1', { type: 'catchLast', targetId: 'ghost' })).toBe(
      'PLAYER_NOT_FOUND',
    );
  });

  it('the standalone callLast action declares late (within the host window)', () => {
    const state = rig({
      ...SW(),
      hands: [[C('H', '9'), C('H', '4')], [C('D', '9')], [C('S', '6')]],
      topCard: C('H', '7'),
    });
    const forgot = applyOk(state, 'p0', { type: 'play', cardId: C('H', '9').id });
    const called = applyOk(forgot.state, 'p0', { type: 'callLast' });
    expect(called.state.players[0]!.calledLast).toBe(true);
    expect(applyReject(called.state, 'p0', { type: 'callLast' })).toBe('ALREADY_CALLED');
  });

  it('calling is rejected when not at one card or when the rule is off', () => {
    const twoCards = rig({
      ...SW(),
      hands: [[C('H', '9'), C('H', '4')], [C('D', '9')], [C('S', '6')]],
      topCard: C('H', '7'),
    });
    expect(applyReject(twoCards, 'p0', { type: 'callLast' })).toBe('NOT_AT_ONE_CARD');
    const noCall = { ...SW(), rules: rulesFor('c8') }; // crazy8.classic: call not required
    const c8state = rig({ ...noCall, hands: [[C('H', '9')], [C('D', '9')], [C('S', '6')]], topCard: C('H', '7') });
    expect(applyReject(c8state, 'p0', { type: 'callLast' })).toBe('CALL_NOT_REQUIRED');
    expect(applyReject(c8state, 'p1', { type: 'catchLast', targetId: 'p0' })).toBe('CALL_NOT_REQUIRED');
  });

  it('drawing resets calledLast when the hand grows past one card', () => {
    const state = rig({
      ...SW(),
      hands: [[C('H', '9'), C('H', '4')], [C('D', '9'), C('D', '5')], [C('D', '6'), C('D', '2')]],
      topCard: C('H', '7'),
    });
    const called = applyOk(state, 'p0', { type: 'play', cardId: C('H', '9').id, callLast: true });
    expect(called.state.players[0]!.calledLast).toBe(true);
    const p1 = applyOk(called.state, 'p1', { type: 'play', cardId: C('D', '9').id });
    const p2 = applyOk(p1.state, 'p2', { type: 'play', cardId: C('D', '6').id });
    // Back to p0: stuck (H4 vs D6) -> draw, hand grows, calledLast resets.
    const drew = applyOk(p2.state, 'p0', { type: 'draw' });
    expect(drew.state.players[0]!.hand.length).toBeGreaterThanOrEqual(2);
    expect(drew.state.players[0]!.calledLast).toBe(false);
  });
});
