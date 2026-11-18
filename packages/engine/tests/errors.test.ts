import { describe, expect, it } from 'vitest';
import { createRng } from '../src/cards.js';
import { applyAction, createGame, getLegalActions } from '../src/game.js';
import { PIDS, applyOk, applyReject, C, rig, rulesFor } from './helpers.js';

const RNG = createRng('err');

describe('createGame validation', () => {
  it('rejects bad player counts and duplicate ids', () => {
    const rules = rulesFor('classic');
    expect(() =>
      createGame({ variant: 'switch', rules, players: [{ id: 'a' }] }, RNG),
    ).toThrow(/2-6 players/);
    expect(() =>
      createGame(
        { variant: 'switch', rules, players: Array.from({ length: 7 }, (_, i) => ({ id: `p${i}` })) },
        RNG,
      ),
    ).toThrow(/2-6 players/);
    expect(() =>
      createGame({ variant: 'switch', rules, players: [{ id: 'a' }, { id: 'a' }] }, RNG),
    ).toThrow(/unique/);
  });

  it('rejects invalid rule configs', () => {
    const bad = { ...rulesFor('classic'), handSize: 11 };
    expect(() =>
      createGame({ variant: 'switch', rules: bad, players: PIDS.map((id) => ({ id })).slice(0, 2) }, RNG),
    ).toThrow(/handSize/);
    const badDecks = { ...rulesFor('classic'), decks: 3 as 1 };
    expect(() =>
      createGame({ variant: 'switch', rules: badDecks, players: PIDS.map((id) => ({ id })).slice(0, 3) }, RNG),
    ).toThrow(/decks/);
    const tooMany = { ...rulesFor('classic'), handSize: 10 };
    const six = Array.from({ length: 6 }, (_, i) => ({ id: `q${i}` }));
    expect(() =>
      createGame({ variant: 'switch', rules: tooMany, players: six }, RNG),
    ).toThrow(/not enough cards/);
  });

  it('validates switch sub-rules', () => {
    const bad = rulesFor('classic');
    bad.switch.two.draw = 0;
    expect(() =>
      createGame({ variant: 'switch', rules: bad, players: PIDS.map((id) => ({ id })).slice(0, 3) }, RNG),
    ).toThrow(/switch.two.draw/);
    const emptyRanks = rulesFor('classic');
    emptyRanks.switch.questionCards.ranks = [];
    expect(() =>
      createGame({ variant: 'switch', rules: emptyRanks, players: PIDS.map((id) => ({ id })).slice(0, 3) }, RNG),
    ).toThrow(/questionCards.ranks/);
  });
});

describe('applyAction rejection codes', () => {
  it('rejects unknown players and out-of-turn actions', () => {
    const state = rig({ hands: [[C('H', '9')], [], []], topCard: C('H', '7') });
    expect(applyAction(state, 'ghost', { type: 'pass' }, RNG)).toMatchObject({
      ok: false,
      code: 'PLAYER_NOT_FOUND',
    });
    expect(applyAction(state, 'p1', { type: 'pass' }, RNG)).toMatchObject({
      ok: false,
      code: 'NOT_YOUR_TURN',
    });
  });

  it('rejects plays of cards not in hand or not matching the table', () => {
    const state = rig({ hands: [[C('S', '9'), C('D', '4')], [], []], topCard: C('H', '7') });
    expect(applyAction(state, 'p0', { type: 'play', cardId: 'd0-C-2' }, RNG)).toMatchObject({
      ok: false,
      code: 'ILLEGAL_CARD',
    });
    expect(applyAction(state, 'p0', { type: 'play', cardId: C('D', '4').id }, RNG)).toMatchObject({
      ok: false,
      code: 'ILLEGAL_CARD',
    });
  });

  it('rejects wild plays without a suit and non-wild plays with one', () => {
    const c8 = rig({
      variant: 'crazy8',
      rules: rulesFor('c8'),
      hands: [[C('H', '8')], [], []],
      topCard: C('H', '7'),
    });
    expect(applyAction(c8, 'p0', { type: 'play', cardId: C('H', '8').id }, RNG)).toMatchObject({
      ok: false,
      code: 'WILD_NEEDS_SUIT',
    });
    const sw = rig({ hands: [[C('H', '9')], [], []], topCard: C('H', '7') });
    expect(
      applyAction(sw, 'p0', { type: 'play', cardId: C('H', '9').id, chosenSuit: 'S' }, RNG),
    ).toMatchObject({ ok: false, code: 'INVALID_SUIT' });
  });

  it('rejects callLast misuse', () => {
    // Playing from a 3-card hand cannot declare the last-card call.
    const three = rig({ hands: [[C('H', '9'), C('H', '4'), C('H', '2')], [], []], topCard: C('H', '7') });
    expect(
      applyAction(three, 'p0', { type: 'play', cardId: C('H', '9').id, callLast: true }, RNG),
    ).toMatchObject({ ok: false, code: 'NOT_AT_ONE_CARD' });
    // A 2-card play WITH callLast is valid (covered in callLast tests).
  });

  it('rejects every action after the game finishes', () => {
    const state = rig({
      hands: [[C('H', '9')], [], []],
      topCard: C('H', '7'),
    });
    const won = applyOk(state, 'p0', { type: 'play', cardId: C('H', '9').id });
    expect(won.state.phase).toBe('finished');
    for (const action of [
      { type: 'draw' },
      { type: 'pass' },
      { type: 'callLast' },
    ] as const) {
      expect(applyAction(won.state, 'p1', action, RNG)).toMatchObject({
        ok: false,
        code: 'GAME_OVER',
      });
    }
  });

  it('rejects drawing when a playable card exists or when already drawn', () => {
    const state = rig({ hands: [[C('H', '9')], [], []], topCard: C('H', '7') });
    expect(applyReject(state, 'p0', { type: 'draw' })).toBe('HAS_PLAYABLE_CARD');
    const drawn = applyOk(
      rig({ hands: [[C('S', '9')], [], []], topCard: C('H', '7') }),
      'p0',
      { type: 'draw' },
    );
    // After drawing, the drawn card may be playable; drawing again is not allowed.
    expect(applyReject(drawn.state, 'p0', { type: 'draw' })).toBe('CANNOT_DRAW');
  });

  it('rejects passing without having drawn or being stuck', () => {
    const state = rig({ hands: [[C('H', '9')], [], []], topCard: C('H', '7') });
    expect(applyReject(state, 'p0', { type: 'pass' })).toBe('CANNOT_PASS');
  });

  it('getLegalActions returns nothing for unknown players or finished games', () => {
    const state = rig({ hands: [[C('H', '9')], [], []], topCard: C('H', '7') });
    expect(getLegalActions(state, 'ghost')).toEqual([]);
    const won = applyOk(state, 'p0', { type: 'play', cardId: C('H', '9').id });
    expect(getLegalActions(won.state, 'p0')).toEqual([]);
  });
});
