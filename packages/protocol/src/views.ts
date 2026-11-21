/** `PlayerView` (hidden-information projection, spec §4.2) and `RoomView`. */

import { z } from 'zod';

import { isValidRoomCode } from './roomCode';
import { cardSchema, directionSchema, idField, pendingPenaltySchema, pendingQuestionSchema, seqField, suitSchema, variantSchema, botLevelSchema } from './primitives';
import { ruleConfigSchema } from './rules';

export const playerViewSchema = z.strictObject({
  seq: seqField,
  variant: variantSchema,
  phase: z.enum(['playing', 'finished']),
  winners: z.array(idField),
  activeSuit: suitSchema,
  direction: directionSchema,
  currentSeat: z.number().int().min(0),
  questionPendingForSeat: z.number().int().min(0).nullable(),
  pendingQuestion: pendingQuestionSchema.nullable(),
  pendingPenalty: pendingPenaltySchema.nullable(),
  topCard: cardSchema.nullable(),
  recentDiscards: z.array(cardSchema),
  drawPileCount: z.number().int().min(0),
  you: z.strictObject({
    id: idField,
    seat: z.number().int().min(0),
    hand: z.array(cardSchema),
    calledLast: z.boolean(),
    playableCardIds: z.array(idField),
    wildCardIds: z.array(idField),
  }),
  players: z.array(
    z.strictObject({
      id: idField,
      seat: z.number().int().min(0),
      handCount: z.number().int().min(0),
      calledLast: z.boolean(),
      finished: z.boolean(),
    }),
  ),
  catchablePlayerIds: z.array(idField),
  yourTurn: z.strictObject({
    canPlay: z.boolean(),
    canDraw: z.boolean(),
    canPass: z.boolean(),
  }),
});

export const roomSeatSchema = z.strictObject({
  playerId: idField,
  name: z.string().min(1).max(24),
  avatarId: z.string().min(1).max(32),
  isBot: z.boolean(),
  botLevel: botLevelSchema.nullable(),
  ready: z.boolean(),
  connected: z.boolean(),
});

export const roomViewSchema = z.strictObject({
  code: z.string().refine(isValidRoomCode, { message: 'invalid room code' }),
  status: z.enum(['lobby', 'playing', 'finished']),
  variant: variantSchema,
  rules: ruleConfigSchema,
  maxPlayers: z.number().int().min(2).max(6),
  isPrivate: z.boolean(),
  hostPlayerId: idField,
  seats: z.array(roomSeatSchema).min(1).max(6),
});
