/** RuleConfig, Action, and GameEvent schemas (spec §5.2–5.3, §6). */

import { switchClassic } from '@onecard/engine';
import {
  actionSchema,
  gameEventSchema,
  ruleConfigSchema,
  type Card,
} from '../src/index.js';

const rules = switchClassic(4);
const card = (id: string, suit: Card['suit'], rank: Card['rank']): Card => ({ id, suit, rank });

describe('ruleConfigSchema', () => {
  it('accepts an engine preset', () => {
    expect(ruleConfigSchema.parse(rules)).toEqual(rules);
  });

  it('rejects out-of-range values and unknown fields', () => {
    expect(ruleConfigSchema.safeParse({ ...rules, handSize: 2 }).success).toBe(false);
    expect(ruleConfigSchema.safeParse({ ...rules, handSize: 11 }).success).toBe(false);
    expect(ruleConfigSchema.safeParse({ ...rules, extra: true }).success).toBe(false);
    expect(ruleConfigSchema.safeParse({ ...rules, decks: 3 }).success).toBe(false);
    expect(ruleConfigSchema.safeParse({ ...rules, drawMode: 'drawEverything' }).success).toBe(false);
    expect(
      ruleConfigSchema.safeParse({ ...rules, switch: { ...rules.switch, stackPenalties: 'all' } }).success,
    ).toBe(false);
  });
});

describe('actionSchema', () => {
  it('accepts every action shape', () => {
    expect(actionSchema.parse({ type: 'play', cardId: 'd0-H-2', chosenSuit: 'D', callLast: true })).toEqual({
      type: 'play',
      cardId: 'd0-H-2',
      chosenSuit: 'D',
      callLast: true,
    });
    expect(actionSchema.parse({ type: 'draw' })).toEqual({ type: 'draw' });
    expect(actionSchema.parse({ type: 'pass' })).toEqual({ type: 'pass' });
    expect(actionSchema.parse({ type: 'callLast' })).toEqual({ type: 'callLast' });
    expect(actionSchema.parse({ type: 'catchLast', targetId: 'p2' })).toEqual({
      type: 'catchLast',
      targetId: 'p2',
    });
  });

  it('rejects malformed actions', () => {
    expect(actionSchema.safeParse({ type: 'play' }).success).toBe(false);
    expect(actionSchema.safeParse({ type: 'play', cardId: 'x', chosenSuit: 'X' }).success).toBe(false);
    expect(actionSchema.safeParse({ type: 'draw', extra: 1 }).success).toBe(false);
    expect(actionSchema.safeParse({ type: 'nuke' }).success).toBe(false);
    expect(actionSchema.safeParse({ type: 'catchLast' }).success).toBe(false);
  });
});

describe('gameEventSchema', () => {
  it('round-trips a representative event of every kind', () => {
    const events = [
      { type: 'dealt', seq: 0, playerId: 'p1', cardIds: ['d0-H-2'] },
      { type: 'played', seq: 1, playerId: 'p1', card: card('d0-H-2', 'H', '2'), chosenSuit: 'S' },
      { type: 'drawn', seq: 2, playerId: 'p1', count: 2 },
      { type: 'penaltyApplied', seq: 3, toPlayerId: 'p2', count: 2, kind: 'two' },
      { type: 'suitChanged', seq: 4, suit: 'S', viaWild: true },
      { type: 'directionReversed', seq: 5 },
      { type: 'skipped', seq: 6, seat: 2 },
      { type: 'reshuffled', seq: 7, newDrawCount: 12 },
      { type: 'questionAsked', seq: 8, playerId: 'p1', suit: 'H' },
      { type: 'questionFailed', seq: 9, playerId: 'p1', drawn: 1 },
      { type: 'lastCalled', seq: 10, playerId: 'p1' },
      { type: 'caught', seq: 11, byPlayerId: 'p2', targetPlayerId: 'p1', drawn: 2 },
      { type: 'passed', seq: 12, playerId: 'p1' },
      { type: 'turnPassed', seq: 13, seat: 1 },
      { type: 'finished', seq: 14, winners: ['p1'] },
    ] as const;
    for (const event of events) {
      expect(gameEventSchema.parse(event)).toEqual(event);
    }
  });

  it('rejects unknown event types and bad payloads', () => {
    expect(gameEventSchema.safeParse({ type: 'exploded', seq: 1 }).success).toBe(false);
    expect(gameEventSchema.safeParse({ type: 'drawn', seq: 1, playerId: 'p', count: -1 }).success).toBe(false);
    expect(gameEventSchema.safeParse({ type: 'skipped', seat: -1, seq: 1 }).success).toBe(false);
  });
});
