import { describe, expect, it } from 'vitest';
import { createRng } from '../src/cards.js';
import { applyAction, createGame, getLegalActions } from '../src/game.js';
import { crazy8Classic } from '../src/presets.js';
import { assertCardConservation } from '../src/invariant.js';
import { simulateBotGame } from '../src/simulate.js';
import { switchClassic } from '../src/presets.js';

describe('smoke', () => {
  it('creates a Crazy Eights game and plays a legal card', () => {
    const rules = crazy8Classic(3);
    const rng = createRng('seed-1');
    const state = createGame(
      { variant: 'crazy8', rules, players: [{ id: 'a' }, { id: 'b' }, { id: 'c' }] },
      rng,
    );
    assertCardConservation(state);
    expect(state.players).toHaveLength(3);
    expect(state.players[0]!.hand).toHaveLength(5);
    expect(state.discardPile).toHaveLength(1);
    expect(state.phase).toBe('playing');

    const current = state.players[state.currentSeat]!;
    const plays = getLegalActions(state, current.id).filter((a) => a.type === 'play');
    expect(plays.length).toBeGreaterThan(0);
    const first = plays[0]!;
    const result = applyAction(
      state,
      current.id,
      first.type === 'play' ? first : { type: 'pass' },
      createRng('seed-1'),
    );
    expect(result.ok).toBe(true);
    if (result.ok) {
      assertCardConservation(result.value.state);
      expect(result.value.state.seq).toBe(1);
      expect(result.value.events.length).toBeGreaterThan(0);
    }
  });

  it('simulates full bot games', () => {
    for (const [variant, rules] of [
      ['crazy8', crazy8Classic(4)],
      ['switch', switchClassic(4)],
    ] as const) {
      const result = simulateBotGame({
        variant,
        rules,
        playerIds: ['p1', 'p2', 'p3', 'p4'],
        seed: 'smoke',
        level: 'normal',
        checkEachAction: true,
      });
      expect(result.state.phase).toBe('finished');
      expect(result.endedByCap).toBe(false);
      expect(result.state.winners.length).toBeGreaterThan(0);
    }
  });
});
