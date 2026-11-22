/** View schemas + client/server message schemas (spec §4.2, §6). */

import { switchClassic } from '@onecard/engine';
import {
  clientMessageSchema,
  playerViewSchema,
  roomViewSchema,
  serverMessageSchema,
  type Card,
  type PlayerView,
  type RoomView,
} from '../src/index.js';

const rules = switchClassic(4);
const card = (id: string, suit: Card['suit'], rank: Card['rank']): Card => ({ id, suit, rank });

const sampleView: PlayerView = {
  seq: 3,
  variant: 'switch',
  phase: 'playing',
  winners: [],
  activeSuit: 'H',
  direction: 1,
  currentSeat: 1,
  questionPendingForSeat: null,
  pendingQuestion: null,
  pendingPenalty: { count: 2, kind: 'two' },
  topCard: card('d0-H-7', 'H', '7'),
  recentDiscards: [card('d0-H-7', 'H', '7')],
  drawPileCount: 30,
  you: {
    id: 'p1',
    seat: 0,
    hand: [card('d0-H-2', 'H', '2'), card('d0-S-K', 'S', 'K')],
    calledLast: false,
    playableCardIds: ['d0-H-2'],
    wildCardIds: [],
  },
  players: [
    { id: 'p1', seat: 0, handCount: 2, calledLast: false, finished: false },
    { id: 'p2', seat: 1, handCount: 5, calledLast: false, finished: false },
  ],
  catchablePlayerIds: [],
  yourTurn: { canPlay: false, canDraw: true, canPass: false },
};

const sampleRoom: RoomView = {
  code: 'KD4X',
  status: 'lobby',
  variant: 'switch',
  rules,
  maxPlayers: 4,
  isPrivate: false,
  hostPlayerId: 'p1',
  seats: [
    { playerId: 'p1', name: 'Amina', avatarId: 'av1', isBot: false, botLevel: null, ready: true, connected: true },
    { playerId: 'bot-1', name: 'Zawadi', avatarId: 'av2', isBot: true, botLevel: 'normal', ready: true, connected: true },
  ],
};

describe('playerViewSchema', () => {
  it('accepts a full view', () => {
    expect(playerViewSchema.parse(sampleView)).toEqual(sampleView);
  });

  it('rejects malformed or unknown fields', () => {
    expect(playerViewSchema.safeParse({ ...sampleView, you: { id: 'p1' } }).success).toBe(false);
    expect(playerViewSchema.safeParse({ ...sampleView, drawPile: [] }).success).toBe(false);
    // A view must never carry another player's hand.
    expect(
      playerViewSchema.safeParse({
        ...sampleView,
        players: [{ id: 'p2', seat: 1, hand: [card('d0-C-9', 'C', '9')] }],
      }).success,
    ).toBe(false);
  });
});

describe('roomViewSchema', () => {
  it('accepts a lobby view', () => {
    expect(roomViewSchema.parse(sampleRoom)).toEqual(sampleRoom);
  });

  it('rejects invalid codes and unknown fields', () => {
    expect(roomViewSchema.safeParse({ ...sampleRoom, code: 'KIO1' }).success).toBe(false);
    expect(roomViewSchema.safeParse({ ...sampleRoom, maxPlayers: 7 }).success).toBe(false);
    expect(roomViewSchema.safeParse({ ...sampleRoom, seats: [] }).success).toBe(false);
  });
});

describe('clientMessageSchema', () => {
  it('accepts every client message shape', () => {
    const messages = [
      { t: 'hello', v: 1, profile: { name: 'Amina', avatarId: 'av1' } },
      { t: 'hello', v: 1, seatToken: 'token-123456', profile: { name: 'Amina', avatarId: 'av1' } },
      { t: 'createRoom', rules, maxPlayers: 4, isPrivate: false },
      { t: 'joinRoom', code: 'KD4X' },
      { t: 'ready', ready: true },
      { t: 'addBot', level: 'hard' },
      { t: 'removePlayer', playerId: 'bot-1' },
      { t: 'startGame' },
      { t: 'intent', clientSeq: 5, action: { type: 'play', cardId: 'd0-H-2' } },
      { t: 'emote', emoteId: 'clap' },
      { t: 'requestSnapshot' },
      { t: 'leave' },
      { t: 'ping', ts: 1712345678901 },
    ] as const;
    for (const message of messages) {
      expect(clientMessageSchema.parse(message)).toEqual(message);
    }
  });

  it('rejects unknown fields, wrong versions, and malformed intents', () => {
    expect(
      clientMessageSchema.safeParse({ t: 'hello', v: 2, profile: { name: 'A', avatarId: 'av1' } }).success,
    ).toBe(false);
    expect(clientMessageSchema.safeParse({ t: 'hello', v: 1, profile: { name: 'A' } }).success).toBe(false);
    expect(
      clientMessageSchema.safeParse({ t: 'intent', clientSeq: -1, action: { type: 'draw' } }).success,
    ).toBe(false);
    expect(
      clientMessageSchema.safeParse({ t: 'intent', clientSeq: 1, action: { type: 'play' } }).success,
    ).toBe(false);
    expect(clientMessageSchema.safeParse({ t: 'joinRoom', code: 'KD4', extra: 1 }).success).toBe(false);
    expect(clientMessageSchema.safeParse({ t: 'surprise' }).success).toBe(false);
  });
});

describe('serverMessageSchema', () => {
  it('accepts every server message shape', () => {
    const messages = [
      { t: 'welcome', v: 1, playerId: 'p1', seatToken: 'token-123456' },
      { t: 'roomState', room: sampleRoom },
      { t: 'snapshot', seq: 3, view: sampleView },
      {
        t: 'events',
        seq: 4,
        events: [{ type: 'played', seq: 4, playerId: 'p2', card: card('d0-D-5', 'D', '5') }],
        view: sampleView,
      },
      { t: 'rejected', clientSeq: 5, reason: 'NOT_YOUR_TURN' },
      { t: 'turnTimer', seat: 1, endsAt: 1712345678901, serverNow: 1712345648901 },
      { t: 'emote', from: 'p2', emoteId: 'fire' },
      { t: 'playerStatus', playerId: 'p2', status: 'bot' },
      { t: 'error', code: 'ROOM_NOT_FOUND', message: 'That table has closed.' },
      { t: 'pong', ts: 1712345678901, serverNow: 1712345678901 },
    ] as const;
    for (const message of messages) {
      expect(serverMessageSchema.parse(message)).toEqual(message);
    }
  });

  it('rejects unknown reasons and malformed messages', () => {
    expect(serverMessageSchema.safeParse({ t: 'rejected', clientSeq: 1, reason: 'NOPE' }).success).toBe(false);
    expect(
      serverMessageSchema.safeParse({ t: 'events', seq: 1, events: [], view: sampleView, secret: 1 }).success,
    ).toBe(false);
    expect(serverMessageSchema.safeParse({ t: 'welcome', playerId: 'p1', seatToken: 'x' }).success).toBe(false);
  });
});
