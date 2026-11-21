/** Client → Host and Host → Client messages (spec §6). */

import { z } from 'zod';

import {
  PROTOCOL_VERSION,
  idField,
  profileSchema,
  rejectReasonSchema,
  seqField,
} from './primitives';
import { actionSchema, gameEventSchema } from './actions';
import { botLevelSchema } from './primitives';
import { ruleConfigSchema } from './rules';
import { playerViewSchema, roomViewSchema } from './views';

export const clientMessageSchema = z.discriminatedUnion('t', [
  z.strictObject({
    t: z.literal('hello'),
    v: z.literal(PROTOCOL_VERSION),
    seatToken: z.string().min(8).optional(),
    profile: profileSchema,
  }),
  z.strictObject({
    t: z.literal('createRoom'),
    rules: ruleConfigSchema,
    maxPlayers: z.number().int().min(2).max(6),
    isPrivate: z.boolean(),
  }),
  z.strictObject({ t: z.literal('joinRoom'), code: z.string().length(4) }),
  z.strictObject({ t: z.literal('ready'), ready: z.boolean() }),
  z.strictObject({ t: z.literal('addBot'), level: botLevelSchema }),
  z.strictObject({ t: z.literal('removePlayer'), playerId: idField }),
  z.strictObject({ t: z.literal('startGame') }),
  z.strictObject({ t: z.literal('intent'), clientSeq: z.number().int().min(0), action: actionSchema }),
  z.strictObject({ t: z.literal('emote'), emoteId: z.string().min(1).max(32) }),
  z.strictObject({ t: z.literal('requestSnapshot') }),
  z.strictObject({ t: z.literal('leave') }),
  z.strictObject({ t: z.literal('ping'), ts: z.number().int().min(0) }),
]);

export const serverMessageSchema = z.discriminatedUnion('t', [
  z.strictObject({
    t: z.literal('welcome'),
    v: z.literal(PROTOCOL_VERSION),
    playerId: idField,
    seatToken: z.string().min(8),
  }),
  z.strictObject({ t: z.literal('roomState'), room: roomViewSchema }),
  z.strictObject({ t: z.literal('snapshot'), seq: seqField, view: playerViewSchema }),
  z.strictObject({
    t: z.literal('events'),
    seq: seqField,
    events: z.array(gameEventSchema),
    view: playerViewSchema,
  }),
  z.strictObject({ t: z.literal('rejected'), clientSeq: z.number().int(), reason: rejectReasonSchema }),
  z.strictObject({
    t: z.literal('turnTimer'),
    seat: z.number().int().min(0),
    endsAt: z.number().int().min(0),
    serverNow: z.number().int().min(0),
  }),
  z.strictObject({ t: z.literal('emote'), from: idField, emoteId: z.string().min(1).max(32) }),
  z.strictObject({
    t: z.literal('playerStatus'),
    playerId: idField,
    status: z.enum(['connected', 'disconnected', 'bot']),
  }),
  z.strictObject({ t: z.literal('error'), code: z.string().min(1).max(48), message: z.string().max(200) }),
  z.strictObject({ t: z.literal('pong'), ts: z.number().int().min(0), serverNow: z.number().int().min(0) }),
]);
