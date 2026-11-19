import { describe, expect, it } from 'vitest';
import { createRng } from '../src/cards.js';
import { botChooseAction } from '../src/bots.js';
import { applyAction, getLegalActions } from '../src/game.js';
import { findDuplicateCardId } from '../src/invariant.js';
import { counterRanks, isPowerCard, penaltyDraw, resolvePowers, validateRuleConfig } from '../src/rules.js';
import { buildPresetRules, PRESETS } from '../src/presets.js';
import { simulateBotGame } from '../src/simulate.js';
import { toPlayerView } from '../src/view.js';
import { applyReject, C, rig, rulesFor } from './helpers.js';

const RNG = createRng('gaps');

describe('validateRuleConfig branches', () => {
  it('accepts every shipped preset', () => {
    for (const preset of PRESETS) {
      const rules = preset.build(4);
      expect(validateRuleConfig(rules)).toEqual([]);
    }
    expect(validateRuleConfig(buildPresetRules('crazy8.classic', 2))).toEqual([]);
  });

  it('flags each invalid switch sub-rule', () => {
    const base = () => rulesFor('classic');
    const cases: [string, () => ReturnType<typeof base>][] = [
      ['switch.two.draw', () => ({ ...base(), switch: { ...base().switch, two: { enabled: true, draw: 99 } } })],
      ['switch.three.draw', () => ({ ...base(), switch: { ...base().switch, three: { enabled: true, draw: 99 } } })],
      ['switch.ace.aceOfSpadesDraws', () => ({ ...base(), switch: { ...base().switch, ace: { enabled: true, effect: 'wildSuit' as const, aceOfSpadesDraws: 99 } } })],
      ['switch.questionFailPenalty', () => ({ ...base(), switch: { ...base().switch, questionFailPenalty: -1 } })],
    ];
    for (const [pattern, make] of cases) {
      expect(validateRuleConfig(make())).toEqual(
        expect.arrayContaining([expect.stringMatching(new RegExp(pattern))]),
      );
    }
    expect(validateRuleConfig({ ...base(), callLastPenalty: -1 })).toEqual([
      expect.stringMatching(/callLastPenalty/),
    ]);
    expect(validateRuleConfig({ ...base(), turnTimerSeconds: 3 })).toEqual([
      expect.stringMatching(/turnTimerSeconds/),
    ]);
    expect(validateRuleConfig({ ...base(), presetId: '' })).toEqual([
      expect.stringMatching(/presetId/),
    ]);
    expect(validateRuleConfig({ ...base(), maxDrawsPerTurn: 0 })).toEqual([
      expect.stringMatching(/maxDrawsPerTurn/),
    ]);
    expect(validateRuleConfig({ ...base(), decks: 2 })).toEqual([]); // valid
  });
});

describe('counterRanks branches', () => {
  it('sameRank has no counter for ace or mixed kinds', () => {
    const powers = resolvePowers('switch', buildPresetRules('switch.classic', 3));
    const sameRank = { ...powers, stackPenalties: 'sameRank' as const };
    expect(counterRanks(sameRank, { count: 5, kind: 'ace' }).size).toBe(0);
    expect(counterRanks(sameRank, { count: 5, kind: 'mixed' }).size).toBe(0);
    // twoAndThree counters any pending kind.
    expect(counterRanks(powers, { count: 2, kind: 'two' }).has('2')).toBe(true);
    expect(counterRanks(powers, { count: 2, kind: 'two' }).has('3')).toBe(true);
    expect(counterRanks(powers, { count: 5, kind: 'ace' }).has('2')).toBe(true);
    // off stacking: nothing counters.
    const off = resolvePowers('switch', buildPresetRules('switch.simple', 3));
    expect(counterRanks(off, { count: 2, kind: 'two' }).size).toBe(0);
    // twoAndThree with the 3 disabled: only the 2 can counter.
    const noThree = resolvePowers('switch', {
      ...buildPresetRules('switch.classic', 3),
      switch: { ...buildPresetRules('switch.classic', 3).switch, three: { enabled: false, draw: 3 } },
    });
    expect(counterRanks(noThree, { count: 2, kind: 'two' }).has('2')).toBe(true);
    expect(counterRanks(noThree, { count: 2, kind: 'two' }).has('3')).toBe(false);
    // sameRank with the 2 disabled cannot counter a pending two.
    const noTwo = resolvePowers('switch', {
      ...buildPresetRules('switch.classic', 3),
      switch: { ...buildPresetRules('switch.classic', 3).switch, two: { enabled: false, draw: 2 } },
    });
    expect(counterRanks({ ...noTwo, stackPenalties: 'sameRank' }, { count: 2, kind: 'two' }).size).toBe(0);
    // crazy8: stacking is always off.
    const c8 = resolvePowers('crazy8', buildPresetRules('crazy8.classic', 3));
    expect(counterRanks(c8, { count: 2, kind: 'two' }).size).toBe(0);
    expect(c8.aceWild).toBe(false);
  });
});

describe('buildPresetRules', () => {
  it('resolves every shipped preset id and throws for unknown ids', () => {
    expect(PRESETS).toHaveLength(4);
    expect(buildPresetRules('crazy8.classic', 2).handSize).toBe(7);
    expect(buildPresetRules('crazy8.classic', 4).handSize).toBe(5);
    expect(buildPresetRules('switch.classic', 4).presetId).toBe('switch.classic');
    expect(buildPresetRules('switch.simple', 4).switch.stackPenalties).toBe('off');
    expect(buildPresetRules('switch.hardcore', 4).switch.ace.aceOfSpadesDraws).toBe(5);
    expect(() => buildPresetRules('nope', 3)).toThrow(/Unknown preset/);
    // 6 players -> 2 decks automatically.
    expect(buildPresetRules('switch.classic', 6).decks).toBe(2);
    expect(buildPresetRules('switch.classic', 5).decks).toBe(1);
  });
});

describe('playUntilOneLeft win condition', () => {
  it('keeps playing after a finisher until one player remains', () => {
    const rules = { ...rulesFor('classic'), winCondition: 'playUntilOneLeft' as const };
    const state = rig({
      variant: 'switch',
      rules,
      hands: [[C('H', '9')], [C('H', '4')], [C('S', '6'), C('S', '7')]],
      topCard: C('H', '7'),
    });
    const first = applyAction(state, 'p0', { type: 'play', cardId: C('H', '9').id }, RNG);
    expect(first.ok).toBe(true);
    if (first.ok) {
      expect(first.value.state.phase).toBe('playing');
      expect(first.value.state.winners).toEqual(['p0']);
      // The turn skips the finished player.
      expect(first.value.state.currentSeat).toBe(1);
      // p1 finishes next; only p2 remains -> game over with full ordering.
      const second = applyAction(
        first.value.state,
        'p1',
        { type: 'play', cardId: C('H', '4').id },
        RNG,
      );
      expect(second.ok).toBe(true);
      if (second.ok) {
        expect(second.value.state.phase).toBe('finished');
        expect(second.value.state.winners).toEqual(['p0', 'p1', 'p2']);
      }
    }
  });
});

describe('draw and pass guards', () => {
  it('draw is rejected when nothing is left anywhere', () => {
    const state = rig({
      variant: 'switch',
      rules: rulesFor('classic'),
      hands: [[C('D', '9')], [C('H', '4'), C('H', '5')], [C('S', '6')]],
      topCard: C('H', '7'),
      drawPile: [],
      padDrawPile: false,
    });
    const actions = getLegalActions(state, 'p0');
    expect(actions.some((a) => a.type === 'draw')).toBe(false);
    expect(actions.some((a) => a.type === 'pass')).toBe(true); // forced pass is legal
  });

  it('pass is rejected during a pending question and in drawOneThenPass mode', () => {
    const question = rig({
      variant: 'switch',
      rules: rulesFor('classic'),
      hands: [[C('H', 'Q'), C('D', '4')], [C('H', '3')], [C('S', '6')]],
      topCard: C('H', '7'),
      pendingQuestion: { suit: 'H' },
    });
    expect(applyReject(question, 'p0', { type: 'pass' })).toBe('MUST_ANSWER_QUESTION');
    const rules = { ...rulesFor('classic'), drawMode: 'drawOneThenPass' as const };
    const mode = rig({
      variant: 'switch',
      rules,
      hands: [[C('H', '9'), C('H', '4')], [C('H', '3')], [C('S', '6')]],
      topCard: C('H', '7'),
    });
    expect(applyReject(mode, 'p0', { type: 'pass' })).toBe('CANNOT_PASS');
  });

  it('deadlock tiebreak: equal cards and equal points fall back to seat order', () => {
    const state = rig({
      variant: 'switch',
      rules: rulesFor('classic'),
      hands: [[C('D', '5')], [C('H', '5')]],
      players: ['a', 'b'],
      topCard: C('S', 'K'),
      drawPile: [],
      padDrawPile: false,
    });
    const p0 = applyAction(state, 'a', { type: 'pass' }, RNG);
    expect(p0.ok).toBe(true);
    const p1 = p0.ok ? applyAction(p0.value.state, 'b', { type: 'pass' }, RNG) : p0;
    expect(p1.ok).toBe(true);
    if (p1.ok) {
      expect(p1.value.state.phase).toBe('finished');
      expect(p1.value.state.winners).toEqual(['a', 'b']); // seat order tiebreak
    }
  });
});

describe('view branches', () => {
  it('views a finished game and a pending penalty', () => {
    const state = rig({
      variant: 'switch',
      rules: rulesFor('classic'),
      hands: [[C('H', '9')], [C('H', '4'), C('H', '5')], [C('S', '6')]],
      topCard: C('H', '7'),
    });
    const won = applyAction(state, 'p0', { type: 'play', cardId: C('H', '9').id }, RNG);
    expect(won.ok).toBe(true);
    if (won.ok) {
      const view = toPlayerView(won.value.state, 'p1');
      expect(view.phase).toBe('finished');
      expect(view.yourTurn.canDraw).toBe(false);
      expect(view.catchablePlayerIds).toEqual([]);
      expect(view.players.every((p) => p.finished === (p.id === 'p0'))).toBe(true);
    }
    const penalty = rig({
      variant: 'switch',
      rules: rulesFor('classic'),
      hands: [[C('H', '9'), C('H', '4')], [C('H', '3')], [C('S', '6')]],
      topCard: C('H', '7'),
      pendingPenalty: { count: 4, kind: 'mixed' },
    });
    const view = toPlayerView(penalty, 'p1');
    expect(view.pendingPenalty).toEqual({ count: 4, kind: 'mixed' });
    expect(toPlayerView(penalty, 'p2').pendingPenalty).toEqual({ count: 4, kind: 'mixed' });
  });

  it('topCard is null when the discard pile is somehow empty', () => {
    const state = rig({
      variant: 'switch',
      rules: rulesFor('classic'),
      hands: [[C('H', '9')], [C('H', '4')], [C('S', '6')]],
      topCard: C('H', '7'),
    });
    const empty = { ...state, discardPile: [] };
    expect(toPlayerView(empty, 'p0').topCard).toBeNull();
  });
});

describe('bot fallbacks and simulate guards', () => {
  it('scoring skips finished players (advanceSafe fallback)', () => {
    const state = rig({
      variant: 'switch',
      rules: { ...rulesFor('classic'), winCondition: 'playUntilOneLeft' as const },
      hands: [[C('H', '9'), C('H', '4')], [C('H', '3')], [C('S', '6')]],
      topCard: C('H', '7'),
      currentSeat: 0,
    });
    const twoOut = {
      ...state,
      winners: ['p1', 'p2'],
      phase: 'playing' as const,
    };
    const action = botChooseAction(twoOut, 'p0', 'hard', createRng('fb'));
    expect(action).not.toBeNull();
  });

  it('simulateBotGame resumes from an initialState and throws on stuck bots', () => {
    const state = rig({
      variant: 'switch',
      rules: rulesFor('classic'),
      hands: [[C('D', '9')], [C('H', '4'), C('H', '5')], [C('S', '6')]],
      topCard: C('H', '7'),
    });
    const result = simulateBotGame({
      variant: 'switch',
      rules: state.rules,
      playerIds: ['p0', 'p1', 'p2'],
      seed: 'resume',
      level: 'normal',
      maxActions: 500,
      initialState: state,
    });
    expect(result.state.phase).toBe('finished');

    // A state where the current bot truly has no legal action throws.
    const rules = { ...rulesFor('classic'), drawMode: 'drawOneThenPass' as const };
    const stuck = {
      ...rig({
        variant: 'switch',
        rules,
        hands: [[C('D', '9')], [C('H', '4'), C('H', '5')], [C('S', '6')]],
        topCard: C('H', '7'),
        turnDraws: 1,
      }),
      phase: 'playing' as const,
    };
    expect(getLegalActions(stuck, 'p0').every((a) => a.type === 'callLast' || a.type === 'catchLast')).toBe(true);
    expect(() =>
      simulateBotGame({
        variant: 'switch',
        rules,
        playerIds: ['p0', 'p1', 'p2'],
        seed: 'stuck',
        level: 'normal',
        maxActions: 10,
        initialState: stuck,
      }),
    ).toThrow(/no legal action/);
  });

  it('findDuplicateCardId returns null for a clean table', () => {
    const state = rig({
      variant: 'switch',
      rules: rulesFor('classic'),
      hands: [[C('H', '9')], [C('H', '4')], [C('S', '6')]],
      topCard: C('H', '7'),
    });
    expect(findDuplicateCardId(state)).toBeNull();
  });
});

describe('power resolution with everything disabled', () => {
  it('resolves a fully plain Switch configuration', () => {
    const classic = buildPresetRules('switch.classic', 3);
    const bare = resolvePowers('switch', {
      ...classic,
      switch: {
        two: { enabled: false, draw: 2 },
        three: { enabled: false, draw: 3 },
        stackPenalties: 'twoAndThree',
        ace: { enabled: false, effect: 'wildSuit', aceOfSpadesDraws: 0 },
        jack: { enabled: false, effect: 'skip' },
        king: { enabled: false, effect: 'reverse' },
        questionCards: { enabled: false, ranks: [] },
        questionAnswerRule: 'sameSuitOrQuestion',
        questionFailPenalty: 1,
        reverseIsSkipInTwoPlayer: true,
      },
    });
    expect(bare.two).toBe(0);
    expect(bare.three).toBe(0);
    expect(bare.aceWild).toBe(false);
    expect(bare.aceOfSpadesDraws).toBe(0);
    expect(bare.jackSkip).toBe(false);
    expect(bare.king).toBe('none');
    expect(bare.questionRanks.size).toBe(0);
    // Penalty draws and power detection go quiet for every rank.
    for (const [suit, rank] of [
      ['S', 'A'],
      ['H', '2'],
      ['D', '3'],
      ['C', 'J'],
    ] as const) {
      const card = { id: `d0-${suit}-${rank}`, suit, rank };
      expect(penaltyDraw(bare, card)).toBe(0);
      expect(isPowerCard(bare, card)).toBe(false);
    }
    // A enabled ace with a disabled aceOfSpadesDraws draws nothing.
    const aceNoSpades = resolvePowers('switch', {
      ...classic,
      switch: { ...classic.switch, ace: { enabled: true, effect: 'wildSuit', aceOfSpadesDraws: 0 } },
    });
    expect(penaltyDraw(aceNoSpades, { id: 'd0-S-A', suit: 'S', rank: 'A' })).toBe(0);
        expect(penaltyDraw(bare, { id: 'd0-H-A', suit: 'H', rank: 'A' })).toBe(0);
  });
});

describe('draw auto-pass when nothing is playable or drawable', () => {
  it('a post-draw dead turn passes automatically and counts toward deadlock', () => {
    const rules = { ...rulesFor('classic'), drawMode: 'drawOneThenPlayOrPass' as const };
    const state = rig({
      variant: 'switch',
      rules,
      hands: [[C('D', '9')], [C('H', '4'), C('H', '5')], [C('S', '6')]],
      topCard: C('H', '7'),
      drawPile: [C('D', '4')],
      padDrawPile: false,
    });
    const result = applyAction(state, 'p0', { type: 'draw' }, RNG);
    expect(result.ok).toBe(true);
    if (result.ok) {
      // Drew the unplayable D4; nothing left to draw; turn auto-passes.
      expect(result.value.state.currentSeat).toBe(1);
      expect(result.value.state.consecutivePasses).toBe(1);
      expect(result.value.events.some((e) => e.type === 'passed')).toBe(true);
    }
    // And an explicit draw on a dead table is rejected with CANNOT_DRAW.
    const dead = rig({
      variant: 'switch',
      rules,
      hands: [[C('D', '9')], [C('H', '4'), C('H', '5')], [C('S', '6')]],
      topCard: C('H', '7'),
      drawPile: [],
      padDrawPile: false,
    });
    expect(applyReject(dead, 'p0', { type: 'draw' })).toBe('CANNOT_DRAW');
  });
});
