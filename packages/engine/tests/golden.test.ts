import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { crazy8Classic, switchClassic } from '../src/presets.js';
import { simulateBotGame } from '../src/simulate.js';

interface Fixture {
  seed: string;
  variant: 'crazy8' | 'switch';
  players: string[];
  actions: number;
  endedByCap: boolean;
  winners: string[];
  finalHandCounts: number[];
  events: unknown[];
}

function loadFixture(name: string): Fixture {
  return JSON.parse(readFileSync(new URL(`./fixtures/${name}`, import.meta.url), 'utf8')) as Fixture;
}

/** Spec 5.7 golden tests: deterministic seeded games with fixed event logs. */
describe('golden games', () => {
  it('crazy8 3-player game matches the committed event log exactly', () => {
    const fixture = loadFixture('crazy8-3p.json');
    const result = simulateBotGame({
      variant: 'crazy8',
      rules: crazy8Classic(3),
      playerIds: fixture.players,
      seed: fixture.seed,
      level: 'normal',
      maxActions: 2000,
      checkEachAction: true,
    });
    expect(result.actions).toBe(fixture.actions);
    expect(result.endedByCap).toBe(fixture.endedByCap);
    expect(result.state.winners).toEqual(fixture.winners);
    expect(result.state.players.map((p) => p.hand.length)).toEqual(fixture.finalHandCounts);
    expect(result.events).toEqual(fixture.events);
  });

  it('switch 4-player game matches the committed event log exactly', () => {
    const fixture = loadFixture('switch-4p.json');
    const result = simulateBotGame({
      variant: 'switch',
      rules: switchClassic(4),
      playerIds: fixture.players,
      seed: fixture.seed,
      level: 'normal',
      maxActions: 2000,
      checkEachAction: true,
    });
    expect(result.actions).toBe(fixture.actions);
    expect(result.state.winners).toEqual(fixture.winners);
    expect(result.events).toEqual(fixture.events);
    // Every event carries the seq of the action that produced it.
    for (const event of result.events) {
      expect(event.seq).toBeGreaterThan(0);
    }
  });
});
