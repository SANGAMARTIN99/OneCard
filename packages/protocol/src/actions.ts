/** Engine actions and broadcast-safe game events (spec §5.2). */

import { z } from 'zod';

import {
  cardSchema,
  idField,
  seqField,
  suitSchema,
} from './primitives';

export const actionSchema = z.discriminatedUnion('type', [
  z.strictObject({
    type: z.literal('play'),
    cardId: z.string().min(1),
    chosenSuit: suitSchema.optional(),
    callLast: z.boolean().optional(),
  }),
  z.strictObject({ type: z.literal('draw') }),
  z.strictObject({ type: z.literal('pass') }),
  z.strictObject({ type: z.literal('callLast') }),
  z.strictObject({ type: z.literal('catchLast'), targetId: idField }),
]);

export const gameEventSchema = z.discriminatedUnion('type', [
  z.strictObject({
    type: z.literal('dealt'),
    seq: seqField,
    playerId: idField,
    cardIds: z.array(z.string()),
  }),
  z.strictObject({
    type: z.literal('played'),
    seq: seqField,
    playerId: idField,
    card: cardSchema,
    chosenSuit: suitSchema.optional(),
  }),
  z.strictObject({
    type: z.literal('drawn'),
    seq: seqField,
    playerId: idField,
    count: z.number().int().min(0),
  }),
  z.strictObject({
    type: z.literal('penaltyApplied'),
    seq: seqField,
    toPlayerId: idField,
    count: z.number().int().min(1),
    kind: z.enum(['two', 'three', 'ace', 'mixed']),
  }),
  z.strictObject({
    type: z.literal('suitChanged'),
    seq: seqField,
    suit: suitSchema,
    viaWild: z.boolean(),
  }),
  z.strictObject({ type: z.literal('directionReversed'), seq: seqField }),
  z.strictObject({ type: z.literal('skipped'), seq: seqField, seat: z.number().int().min(0) }),
  z.strictObject({
    type: z.literal('reshuffled'),
    seq: seqField,
    newDrawCount: z.number().int().min(0),
  }),
  z.strictObject({
    type: z.literal('questionAsked'),
    seq: seqField,
    playerId: idField,
    suit: suitSchema,
  }),
  z.strictObject({
    type: z.literal('questionFailed'),
    seq: seqField,
    playerId: idField,
    drawn: z.number().int().min(0),
  }),
  z.strictObject({ type: z.literal('lastCalled'), seq: seqField, playerId: idField }),
  z.strictObject({
    type: z.literal('caught'),
    seq: seqField,
    byPlayerId: idField,
    targetPlayerId: idField,
    drawn: z.number().int().min(0),
  }),
  z.strictObject({ type: z.literal('passed'), seq: seqField, playerId: idField }),
  z.strictObject({ type: z.literal('turnPassed'), seq: seqField, seat: z.number().int().min(0) }),
  z.strictObject({ type: z.literal('finished'), seq: seqField, winners: z.array(idField) }),
]);
