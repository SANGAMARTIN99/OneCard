import { describe, expect, it } from 'vitest';
import { createRng } from '../src/cards.js';
import { botChooseAction } from '../src/bots.js';
import { simulateBotGame } from '../src/simulate.js';
import { crazy8Classic, switchClassic, switchHardcore, switchSimple } from '../src/presets.js';
import type { BotLevel, GameState } from '../src/types.js';
import { C, rig, rulesFor } from './helpers.js';

const LEVELS: BotLevel[] = ['easy', 'normal', 'hard'];

describe('botChooseAction (spec 5.6)', () => {
  it('always returns a legal action for every level', () => {
    for (const level of LEVELS) {
      for (const seed of ['a', 'b', 'c']) {
        for (const preset of ['c8', 'classic', 'simple', 'hardcore'] as const) {
          const variant = preset === 'c8' ? 'crazy8' : 'switch';
          const rules =
            preset === 'c8'
              ? crazy8Classic(3)
              : preset === 'classic'
                ? switchClassic(3)
                : preset === 'simple'
                  ? switchSimple(3)
                  : switchHardcore(3);
          const result = simulateBotGame({
            variant,
            rules,
            playerIds: ['p1', 'p2', 'p3'],
            seed,
            level,
            checkEachAction: true,
          });
          expect(result.state.phase).toBe('finished');
          expect(result.endedByCap).toBe(false);
        }
      }
    }
  });

  it('is deterministic for a fixed seed', () => {
    const state = rig({
      variant: 'switch',
      rules: rulesFor('classic'),
      hands: [[C('H', '9'), C('H', '4')], [C('D', '9')], [C('S', '6')]],
      topCard: C('H', '7'),
    });
    const a = botChooseAction(state, 'p0', 'normal', createRng('x'));
    const b = botChooseAction(state, 'p0', 'normal', createRng('x'));
    expect(a).toEqual(b);
    const c = botChooseAction(state, 'p0', 'normal', createRng('y'));
    expect(JSON.stringify(c) === JSON.stringify(a)).toBe(false);
  });

  it('easy never forgets the call; hard forgets at about 8%', () => {
    // rig: current player at 2 cards with a playable plain card.
    const state = rig({
      variant: 'switch',
      rules: rulesFor('classic'),
      hands: [[C('H', '9'), C('H', '4')], [C('D', '9'), C('D', '5')], [C('S', '6'), C('S', '7')]],
      topCard: C('H', '7'),
    });
    let easyCalled = 0;
    let hardCalled = 0;
    for (let i = 0; i < 500; i++) {
      for (const level of LEVELS) {
        const action = botChooseAction(state, 'p0', level, createRng(`f${i}-${level}`));
        if (action?.type === 'play' && action.callLast) {
          if (level === 'easy') easyCalled += 1;
          if (level === 'hard') hardCalled += 1;
        }
      }
    }
    expect(easyCalled).toBe(500); // never forgets
    expect(hardCalled).toBeGreaterThan(350); // ~92% remember => ~460, with margin
    expect(hardCalled).toBeLessThan(500); // and does forget sometimes
  });

  it('prefers saving the wild Ace when it has other plays (normal/hard)', () => {
    const state = rig({
      variant: 'switch',
      rules: rulesFor('classic'),
      hands: [[C('H', '9'), C('H', '4'), C('C', 'A'), C('H', '5')], [C('D', '9'), C('D', '5')], [C('S', '6'), C('S', '7')]],
      topCard: C('H', '7'),
    });
    let wildPlays = 0;
    for (let i = 0; i < 200; i++) {
      const action = botChooseAction(state, 'p0', 'hard', createRng(`w${i}`));
      if (action?.type === 'play' && action.cardId === C('C', 'A').id) wildPlays += 1;
    }
    // Wilds are heavily deprioritized (score -30), but not impossible.
    expect(wildPlays).toBeLessThan(40);
  });

  it('catches a forgotten call with level-dependent probability', () => {
    const state = rig({
      variant: 'switch',
      rules: rulesFor('classic'),
      hands: [[C('H', '9')], [C('D', '9'), C('D', '5')], [C('S', '6'), C('S', '7')]],
      topCard: C('H', '7'),
      currentSeat: 1,
    });
    const catches: Record<BotLevel, number> = { easy: 0, normal: 0, hard: 0 };
    for (let i = 0; i < 300; i++) {
      for (const level of LEVELS) {
        const action = botChooseAction(state, 'p1', level, createRng(`c${i}-${level}`));
        if (action?.type === 'catchLast') catches[level] += 1;
      }
    }
    expect(catches.easy).toBeLessThan(catches.normal);
    expect(catches.normal).toBeLessThan(catches.hard);
    expect(catches.hard).toBeGreaterThan(200);
  });

  it('chooses the wild suit it holds most of', () => {
    // Only the Ace is playable (nothing else matches H7), and the bot holds
    // three diamonds, so the wild suit should be diamonds.
    const state = rig({
      variant: 'switch',
      rules: rulesFor('classic'),
      hands: [
        [C('C', 'A'), C('D', '2'), C('D', '5'), C('D', '9')],
        [C('H', '9'), C('H', '5')],
        [C('S', '6'), C('S', '7')],
      ],
      topCard: C('H', '7'),
    });
    let choseDiamonds = 0;
    for (let i = 0; i < 100; i++) {
      const action = botChooseAction(state, 'p0', 'normal', createRng(`s${i}`));
      if (action?.type === 'play' && action.cardId === C('C', 'A').id && action.chosenSuit === 'D') {
        choseDiamonds += 1;
      }
    }
    expect(choseDiamonds).toBe(100);
  });

  it('returns null when there is nothing legal', () => {
    const finished: GameState = {
      ...rig({
        variant: 'switch',
        rules: rulesFor('classic'),
        hands: [[C('H', '9')], [C('D', '9')], [C('S', '6')]],
        topCard: C('H', '7'),
      }),
      phase: 'finished',
      winners: ['p0'],
    };
    expect(botChooseAction(finished, 'p0', 'easy', createRng('z'))).toBeNull();
    expect(botChooseAction(finished, 'ghost', 'easy', createRng('z'))).toBeNull();
  });

  it('returns null (never undefined) for an out-of-turn bot with only call/catch actions', () => {
    // p1 is not the current player and holds one uncalled card: their only
    // legal actions are callLast/catchLast, which bots ignore out of turn.
    // Regression: the easy path used `pick(...)!` and leaked `undefined`.
    const state = rig({
      variant: 'switch',
      rules: rulesFor('classic'),
      hands: [[C('H', '9'), C('D', '3')], [C('S', 'K')], [C('S', '6'), C('S', '7')]],
      topCard: C('H', '7'),
    });
    const action = botChooseAction(state, 'p1', 'easy', createRng('nonturn'));
    expect(action).toBeNull();
  });
});
