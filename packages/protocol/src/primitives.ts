/**
 * Wire-protocol primitives shared by every schema. All objects are strict
 * (unknown fields rejected) per the spec §7 security checklist.
 */

import { z } from 'zod';

export const PROTOCOL_VERSION = 1;

export const seqField = z.number().int().min(0);
export const idField = z.string().min(1).max(64);

export const suitSchema = z.enum(['S', 'H', 'D', 'C']);
export const rankSchema = z.enum([
  'A', '2', '3', '4', '5', '6', '7', '8', '9', '10', 'J', 'Q', 'K',
]);

export const cardSchema = z.strictObject({
  id: idField,
  suit: suitSchema,
  rank: rankSchema,
});

export const variantSchema = z.enum(['crazy8', 'switch']);
export const botLevelSchema = z.enum(['easy', 'normal', 'hard']);
export const directionSchema = z.union([z.literal(1), z.literal(-1)]);

export const profileSchema = z.strictObject({
  name: z.string().min(1).max(24),
  avatarId: z.string().min(1).max(32),
});

/** Reasons a client message can be rejected (engine §5.2 + host-level codes). */
export const rejectReasonSchema = z.enum([
  // engine codes
  'NOT_YOUR_TURN',
  'ILLEGAL_CARD',
  'MUST_ANSWER_QUESTION',
  'PENALTY_PENDING',
  'WILD_NEEDS_SUIT',
  'HAS_PLAYABLE_CARD',
  'CANNOT_DRAW',
  'CANNOT_PASS',
  'CANNOT_FINISH_ON_POWER_CARD',
  'NOT_AT_ONE_CARD',
  'ALREADY_CALLED',
  'CALL_NOT_REQUIRED',
  'NOT_CATCHABLE',
  'PLAYER_NOT_FOUND',
  'GAME_OVER',
  'INVALID_SUIT',
  // host codes
  'NOT_IN_ROOM',
  'NOT_HOST',
  'ROOM_FULL',
  'GAME_STARTED',
  'ROOM_NOT_FOUND',
  'ROOM_CLOSED',
  'NOT_ENOUGH_PLAYERS',
  'NOT_READY',
  'ALREADY_JOINED',
  'BAD_SEAT_TOKEN',
  'OUT_OF_CATCH_WINDOW',
  'RATE_LIMITED',
  'STALE_SEQ',
  'NAME_TAKEN',
  'INVALID_MESSAGE',
]);

export const pendingPenaltySchema = z.strictObject({
  count: z.number().int().min(1),
  kind: z.enum(['two', 'three', 'ace', 'mixed']),
});

export const pendingQuestionSchema = z.strictObject({ suit: suitSchema });
