import fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import { assertCardConservation } from '../src/invariant.js';
import { crazy8Classic, switchClassic, switchHardcore, switchSimple } from '../src/presets.js';
import { simulateBotGame } from '../src/simulate.js';
import type { BotLevel, RuleConfig, Variant } from '../src/types.js';

/**
 * Spec 5.7: 10,000 full bot-vs-bot games per variant across 2-6 players and
 * all presets; no thrown errors, every game terminates within the 2,000
 * action cap, and the card conservation invariant holds.
 *
 * Run count is configurable: ONECARD_PROPERTY_RUNS (default 400 for quick
 * local runs; the spec-mandated 10,000 runs via `pnpm test:property`).
 */
const RUNS = Number(process.env['ONECARD_PROPERTY_RUNS'] ?? 400);
const TURN_CAP = 2000;

const playerIdsArb = fc
  .integer({ min: 2, max: 6 })
  .chain((count) => fc.constant(Array.from({ length: count }, (_, i) => `p${i}`)));

const switchPresetArb = fc.constantFrom<() => RuleConfig>(
  () => switchClassic(3),
  () => switchSimple(3),
  () => switchHardcore(3),
);

function runGame(variant: Variant, rulesForPlayers: (n: number) => RuleConfig, ids: string[], seed: string, level: BotLevel) {
  const result = simulateBotGame({
    variant,
    rules: rulesForPlayers(ids.length),
    playerIds: ids,
    seed,
    level,
    maxActions: TURN_CAP,
    checkEachAction: true,
  });
  return result;
}

describe('property: bot-vs-bot games (spec 5.7)', () => {
  it('crazy8 — all games terminate, conserve cards, and produce winners', () => {
    const prop = fc.property(playerIdsArb, fc.string({ minLength: 1, maxLength: 12 }), (ids, seed) => {
      const result = runGame('crazy8', (n) => crazy8Classic(n), ids, seed, 'normal');
      expect(result.endedByCap).toBe(false);
      expect(result.state.phase).toBe('finished');
      expect(result.state.winners.length).toBeGreaterThan(0);
      expect(result.actions).toBeLessThan(TURN_CAP);
    });
    fc.assert(prop, { numRuns: RUNS });
  }, 180000);

  it('switch — all games terminate, conserve cards, and produce winners', () => {
    const prop = fc.property(
      playerIdsArb,
      switchPresetArb,
      fc.string({ minLength: 1, maxLength: 12 }),
      (ids, preset, seed) => {
        const rules = preset();
        const result = runGame('switch', () => rules, ids, seed, 'normal');
        expect(result.endedByCap).toBe(false);
        expect(result.state.phase).toBe('finished');
        expect(result.state.winners.length).toBeGreaterThan(0);
        expect(result.actions).toBeLessThan(TURN_CAP);
        // Piles never go negative and the deck is intact at the end.
        assertCardConservation(result.state);
      },
    );
    fc.assert(prop, { numRuns: RUNS });
  }, 180000);

  it('hard bots terminate too (slower strategies)', () => {
    const prop = fc.property(
      fc.integer({ min: 2, max: 4 }),
      fc.string({ minLength: 1, maxLength: 8 }),
      (count, seed) => {
        const ids = Array.from({ length: count }, (_, i) => `p${i}`);
        const result = runGame('switch', (n) => switchClassic(n), ids, seed, 'hard');
        expect(result.endedByCap).toBe(false);
        expect(result.state.phase).toBe('finished');
      },
    );
    fc.assert(prop, { numRuns: Math.max(50, Math.floor(RUNS / 4)) });
  }, 180000);
});
