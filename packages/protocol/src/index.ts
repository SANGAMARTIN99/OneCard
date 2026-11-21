/**
 * OneCard wire protocol (spec §6): zod schemas for every client/host message.
 * Validated on **both** ends; objects are strict (unknown fields rejected).
 *
 * Type parity with `@onecard/engine` is enforced at compile time by
 * `tests/compat.test.ts` and at runtime by round-trip tests, so the zod
 * schemas can never silently drift from the engine's types.
 */

import type { z } from 'zod';

import { actionSchema, gameEventSchema } from './actions';
import {
  botLevelSchema,
  cardSchema,
  directionSchema,
  pendingPenaltySchema,
  pendingQuestionSchema,
  profileSchema,
  PROTOCOL_VERSION,
  rankSchema,
  rejectReasonSchema,
  suitSchema,
  variantSchema,
} from './primitives';
import {
  ROOM_CODE_ALPHABET,
  ROOM_CODE_LENGTH,
  generateRoomCode,
  isValidRoomCode,
  normalizeRoomCode,
} from './roomCode';
import { ruleConfigSchema, switchRulesSchema } from './rules';
import { playerViewSchema, roomSeatSchema, roomViewSchema } from './views';
import { clientMessageSchema, serverMessageSchema } from './messages';

// --- schemas ---
export {
  PROTOCOL_VERSION,
  actionSchema,
  botLevelSchema,
  cardSchema,
  clientMessageSchema,
  directionSchema,
  gameEventSchema,
  pendingPenaltySchema,
  pendingQuestionSchema,
  playerViewSchema,
  profileSchema,
  rankSchema,
  rejectReasonSchema,
  roomSeatSchema,
  roomViewSchema,
  ruleConfigSchema,
  serverMessageSchema,
  suitSchema,
  switchRulesSchema,
  variantSchema,
};
export {
  ROOM_CODE_ALPHABET,
  ROOM_CODE_LENGTH,
  generateRoomCode,
  isValidRoomCode,
  normalizeRoomCode,
};

// --- inferred wire types (structurally identical to the engine's types) ---
export type Profile = z.infer<typeof profileSchema>;
export type Card = z.infer<typeof cardSchema>;
export type Variant = z.infer<typeof variantSchema>;
export type BotLevel = z.infer<typeof botLevelSchema>;
export type Direction = z.infer<typeof directionSchema>;
export type SwitchRules = z.infer<typeof switchRulesSchema>;
export type RuleConfig = z.infer<typeof ruleConfigSchema>;
export type Action = z.infer<typeof actionSchema>;
export type PendingPenalty = z.infer<typeof pendingPenaltySchema>;
export type PendingQuestion = z.infer<typeof pendingQuestionSchema>;
export type GameEvent = z.infer<typeof gameEventSchema>;
export type PlayerView = z.infer<typeof playerViewSchema>;
export type RoomSeat = z.infer<typeof roomSeatSchema>;
export type RoomView = z.infer<typeof roomViewSchema>;
export type RejectReason = z.infer<typeof rejectReasonSchema>;
export type ClientMessage = z.infer<typeof clientMessageSchema>;
export type ServerMessage = z.infer<typeof serverMessageSchema>;

/** Parses a client message; throws a `ZodError` on invalid input. */
export function parseClientMessage(raw: unknown): ClientMessage {
  return clientMessageSchema.parse(raw);
}

/** Parses a server message; throws a `ZodError` on invalid input. */
export function parseServerMessage(raw: unknown): ServerMessage {
  return serverMessageSchema.parse(raw);
}

/** Safe variants that never throw (for transport hot paths). */
export function safeParseClientMessage(raw: unknown): ClientMessage | null {
  const result = clientMessageSchema.safeParse(raw);
  return result.success ? result.data : null;
}

export function safeParseServerMessage(raw: unknown): ServerMessage | null {
  const result = serverMessageSchema.safeParse(raw);
  return result.success ? result.data : null;
}
