import { writeFileSync } from 'node:fs';
import { it } from 'vitest';
import { simulateBotGame } from '../src/simulate.js';
import { crazy8Classic, switchClassic } from '../src/presets.js';

/**
 * Regenerates the golden fixtures. Run explicitly:
 *   vitest run tests/golden.generate.test.ts
 * Fixtures are deterministic (fixed seed) and committed to git; the golden
 * test re-runs the simulation and asserts the log still matches.
 */
it('writes golden fixtures', { timeout: 120000 }, () => {
const specs = [
  { file: 'crazy8-3p.json', variant: 'crazy8' as const, rules: crazy8Classic(3), ids: ['a', 'b', 'c'] },
  { file: 'switch-4p.json', variant: 'switch' as const, rules: switchClassic(4), ids: ['a', 'b', 'c', 'd'] },
];

for (const spec of specs) {
  const result = simulateBotGame({
    variant: spec.variant,
    rules: spec.rules,
    playerIds: spec.ids,
    seed: 'golden-v1',
    level: 'normal',
    maxActions: 2000,
    checkEachAction: true,
  });
  const fixture = {
    seed: 'golden-v1',
    variant: spec.variant,
    players: spec.ids,
    actions: result.actions,
    endedByCap: result.endedByCap,
    winners: result.state.winners,
    finalHandCounts: result.state.players.map((p) => p.hand.length),
    events: result.events,
  };
  writeFileSync(new URL(`./fixtures/${spec.file}`, import.meta.url), JSON.stringify(fixture, null, 2));
  console.log(spec.file, 'events:', result.events.length, 'winners:', result.state.winners);
  }
});
