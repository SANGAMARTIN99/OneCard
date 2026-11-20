/** `RuleConfig` wire schema (spec §5.3) — one shape for both variants. */

import { z } from 'zod';

import { rankSchema } from './primitives';

const drawCount = z.number().int().min(0).max(20);

export const switchRulesSchema = z.strictObject({
  two: z.strictObject({ enabled: z.boolean(), draw: drawCount }),
  three: z.strictObject({ enabled: z.boolean(), draw: drawCount }),
  stackPenalties: z.enum(['off', 'sameRank', 'twoAndThree']),
  ace: z.strictObject({
    enabled: z.boolean(),
    effect: z.literal('wildSuit'),
    aceOfSpadesDraws: drawCount,
  }),
  jack: z.strictObject({ enabled: z.boolean(), effect: z.literal('skip') }),
  king: z.strictObject({ enabled: z.boolean(), effect: z.enum(['reverse', 'skip']) }),
  questionCards: z.strictObject({ enabled: z.boolean(), ranks: z.array(rankSchema).max(13) }),
  questionAnswerRule: z.literal('sameSuitOrQuestion'),
  questionFailPenalty: z.number().int().min(0).max(10),
  reverseIsSkipInTwoPlayer: z.boolean(),
});

export const ruleConfigSchema = z.strictObject({
  presetId: z.string().min(1).max(48),
  handSize: z.number().int().min(3).max(10),
  decks: z.union([z.literal(1), z.literal(2)]),
  drawMode: z.enum(['drawUntilPlayable', 'drawOneThenPlayOrPass', 'drawOneThenPass']),
  maxDrawsPerTurn: z.number().int().min(1).max(52).optional(),
  startCardMustBePlain: z.boolean(),
  reshuffleDiscardWhenEmpty: z.boolean(),
  wildRank: rankSchema.nullable(),
  switch: switchRulesSchema,
  callLastRequired: z.boolean(),
  callLastPenalty: z.number().int().min(0).max(10),
  cannotFinishOnPowerCard: z.boolean(),
  winCondition: z.enum(['firstOut', 'playUntilOneLeft']),
  turnTimerSeconds: z.number().int().min(5).max(600).nullable(),
});
