/** Shared test utilities: a capturing sink, a room factory, and a state rig. */

import {
  createGame,
  createRng,
  switchClassic,
  type Card,
  type GameState,
  type RuleConfig,
  type Suit,
  type Rank,
  type Rng,
} from '@onecard/engine';
import { Room } from '../src/room.js';
import type { HostDeps, RoomOptions, RoomSink } from '../src/types.js';
import type { ServerMessage } from '@onecard/protocol';

export interface CapturingSink extends RoomSink {
  sent: Map<string, ServerMessage[]>;
  messagesTo(playerId: string): ServerMessage[];
  lastTo(playerId: string): ServerMessage | undefined;
}

export function makeSink(finished?: (summary: unknown) => void): CapturingSink {
  const sent = new Map<string, ServerMessage[]>();
  const record = (playerId: string, msg: ServerMessage) => {
    const arr = sent.get(playerId);
    if (arr) arr.push(msg);
    else sent.set(playerId, [msg]);
  };
  return {
    sent,
    send: record,
    onGameFinished: finished,
    onRoomClosed: () => undefined,
    messagesTo: (playerId) => sent.get(playerId) ?? [],
    lastTo: (playerId) => {
      const arr = sent.get(playerId);
      return arr?.[arr.length - 1];
    },
  };
}

export function makeDeps(seed = 'host-test'): HostDeps {
  let tokenCounter = 0;
  return {
    clock: {
      now: () => Date.now(),
      setTimeout: (fn, ms) => setTimeout(fn, ms),
      clearTimeout: (handle) => clearTimeout(handle),
    },
    rng: createRng(seed),
    randomToken: () => `tok${(tokenCounter += 1).toString().padStart(4, '0')}`,
  };
}

export interface MakeRoomOptions {
  rules?: RuleConfig;
  maxPlayers?: number;
  humans?: number;
  bots?: number;
  ready?: boolean;
  start?: boolean;
  deps?: HostDeps;
  roomOptions?: Partial<Omit<RoomOptions, 'code' | 'variant' | 'rules' | 'maxPlayers' | 'isPrivate' | 'hostPlayerId' | 'hostProfile'>>;
  sink?: CapturingSink;
}

export interface TestPlayer {
  playerId: string;
  seatToken: string;
}

export interface MakeRoomResult {
  room: Room;
  sink: CapturingSink;
  humans: TestPlayer[];
}

export function makeRoom(opts: MakeRoomOptions = {}): MakeRoomResult {
  const sink = opts.sink ?? makeSink();
  const deps = opts.deps ?? makeDeps();
  const humans: TestPlayer[] = [];
  const room = new Room(
    {
      code: 'KD4X',
      variant: 'switch',
      rules: opts.rules ?? switchClassic(4),
      maxPlayers: opts.maxPlayers ?? 6,
      isPrivate: false,
      hostPlayerId: 'host-1',
      hostProfile: { name: 'Amina', avatarId: 'av1' },
      ...opts.roomOptions,
    },
    sink,
    deps,
  );
  humans.push({ playerId: 'host-1', seatToken: room.seatTokenOf('host-1')! });
  for (let i = 2; i <= (opts.humans ?? 1); i++) {
    const joined = room.join({ name: `Player ${i}`, avatarId: `av${i}` });
    if (joined.ok) humans.push({ playerId: joined.playerId, seatToken: joined.seatToken });
  }
  for (let i = 0; i < (opts.bots ?? 0); i++) {
    room.handleMessage('host-1', { t: 'addBot', level: 'normal' });
  }
  if (opts.ready) {
    for (const { playerId } of humans) room.handleMessage(playerId, { t: 'ready', ready: true });
  }
  if (opts.start) room.startGame('host-1');
  return { room, sink, humans };
}

/** A card with a test-only id that can never collide with a real deal's `d0-*`. */
export function C(suit: Suit, rank: Rank, tag = 'test'): Card {
  return { id: `${tag}-${suit}-${rank}`, suit, rank };
}

export interface RigOptions {
  hands?: Card[][];
  drawPile?: Card[];
  topCard?: Card;
  currentSeat?: number;
  activeSuit?: Suit;
  rules?: RuleConfig;
  calledLast?: number[];
  phase?: 'playing' | 'finished';
  winners?: string[];
}

/** Replaces the room's engine state with a deterministic scenario. */
export function rig(room: Room, opts: RigOptions = {}): GameState {
  const ids = room.roomView().seats.map((s) => s.playerId);
  const rules = opts.rules ?? room.rules;
  const top = opts.topCard ?? C('H', '7');
  const state: GameState = {
    variant: room.variant,
    rules,
    players: ids.map((id, i) => ({
      id,
      hand: opts.hands?.[i] ?? [],
      calledLast: opts.calledLast?.includes(i) ?? false,
    })),
    drawPile: opts.drawPile ?? [C('S', '2'), C('S', '3'), C('S', '4'), C('S', '5'), C('D', '2')],
    discardPile: [top],
    currentSeat: opts.currentSeat ?? 0,
    direction: 1,
    activeSuit: opts.activeSuit ?? top.suit,
    pendingPenalty: null,
    pendingQuestion: null,
    phase: opts.phase ?? 'playing',
    winners: opts.winners ?? [],
    seq: 0,
    consecutivePasses: 0,
    reshuffles: 0,
    turn: { draws: 0 },
  };
  room.state = state;
  room.status = 'playing';
  room.reschedule();
  return state;
}

/** Creates a fresh deterministic engine state (no rigging). */
export function freshState(rules: RuleConfig, players: number, seed: string): GameState {
  const rng: Rng = createRng(seed);
  return createGame(
    {
      variant: rules.presetId.startsWith('crazy8') ? 'crazy8' : 'switch',
      rules,
      players: Array.from({ length: players }, (_, i) => ({ id: `p${i}` })),
      rngSeed: seed,
    },
    rng,
  );
}
