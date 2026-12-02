/**
 * GameClient store (spec §4, §10): zustand store fed by any Transport.
 * Deliberately free of react-native imports so the routing logic is unit
 * testable in node (tests/gameStore.test.ts).
 */

import { create } from 'zustand';
import type { Action, BotLevel, ClientMessage, GameEvent, PlayerView, RoomView, ServerMessage } from '@onecard/protocol';
import type { Transport, TransportStatus } from '../transport/Transport';

export interface EmoteBubble {
  from: string;
  emoteId: string;
  at: number;
}

export interface GameStoreState {
  transport: Transport | null;
  transportStatus: TransportStatus;
  playerId: string | null;
  seatToken: string | null;
  clientSeq: number;
  room: RoomView | null;
  view: PlayerView | null;
  /** Events pending animation playback (spec §10.1). */
  pendingEvents: GameEvent[];
  lastReject: { clientSeq: number; reason: string } | null;
  turnTimer: { seat: number; endsAt: number; serverNow: number } | null;
  playerStatuses: Record<string, 'connected' | 'disconnected' | 'bot'>;
  emotes: EmoteBubble[];
  error: { code: string; message: string } | null;
  /** Server clock offset (ms) from pong, for skew-safe timers (§11). */
  clockOffsetMs: number;

  // --- lifecycle ---
  attach(transport: Transport): void;
  detach(): void;
  send(msg: ClientMessage): void;

  // --- intents ---
  playCard(cardId: string, opts?: { chosenSuit?: Action extends never ? never : string; callLast?: boolean }): void;
  draw(): void;
  pass(): void;
  callLast(): void;
  catchLast(targetId: string): void;
  ready(ready: boolean): void;
  startGame(): void;
  addBot(level: BotLevel): void;
  emote(emoteId: string): void;
  leave(): void;
}

type MessageRouter = (state: GameStoreState, msg: ServerMessage) => Partial<GameStoreState>;

/** Pure message routing — exported for unit tests. */
export const routeMessage: MessageRouter = (state, msg) => {
  switch (msg.t) {
    case 'welcome':
      return { playerId: msg.playerId, seatToken: msg.seatToken };
    case 'roomState':
      return { room: msg.room };
    case 'snapshot':
      return { view: msg.view, pendingEvents: [] };
    case 'events':
      return {
        view: msg.view,
        // Events queue up for sequential animation; the view is final state.
        pendingEvents: [...state.pendingEvents, ...msg.events],
      };
    case 'rejected':
      return { lastReject: { clientSeq: msg.clientSeq, reason: msg.reason } };
    case 'turnTimer':
      return { turnTimer: { seat: msg.seat, endsAt: msg.endsAt, serverNow: msg.serverNow } };
    case 'emote':
      return {
        emotes: [...state.emotes.slice(-8), { from: msg.from, emoteId: msg.emoteId, at: Date.now() }],
      };
    case 'playerStatus': {
      const statuses = { ...state.playerStatuses, [msg.playerId]: msg.status };
      return { playerStatuses: statuses };
    }
    case 'error':
      return { error: { code: msg.code, message: msg.message } };
    case 'pong': {
      const offset = msg.serverNow - Date.now();
      return { clockOffsetMs: state.clockOffsetMs === 0 ? offset : Math.round((state.clockOffsetMs + offset) / 2) };
    }
    default:
      return {};
  }
};

export const useGameStore = create<GameStoreState>((set, get) => ({
  transport: null,
  transportStatus: 'closed',
  playerId: null,
  seatToken: null,
  clientSeq: 0,
  room: null,
  view: null,
  pendingEvents: [],
  lastReject: null,
  turnTimer: null,
  playerStatuses: {},
  emotes: [],
  error: null,
  clockOffsetMs: 0,

  attach(transport) {
    get().detach();
    transport.onMessage((msg) => {
      set((state) => routeMessage(state, msg));
    });
    transport.onStatus((status) => set({ transportStatus: status }));
    set({ transport, transportStatus: 'connecting', error: null });
  },

  detach() {
    const { transport } = get();
    if (transport) transport.disconnect();
    set({ transport: null, transportStatus: 'closed' });
  },

  send(msg) {
    const { transport, clientSeq } = get();
    if (!transport) return;
    const payload: ClientMessage =
      msg.t === 'intent' ? { ...msg, clientSeq: clientSeq + 1 } : msg;
    if (msg.t === 'intent') set({ clientSeq: clientSeq + 1 });
    transport.send(payload);
  },

  playCard(cardId, opts) {
    get().send({
      t: 'intent',
      clientSeq: 0,
      action: {
        type: 'play',
        cardId,
        ...(opts?.chosenSuit ? { chosenSuit: opts.chosenSuit as never } : {}),
        ...(opts?.callLast !== undefined ? { callLast: opts.callLast } : {}),
      },
    });
  },

  draw() {
    get().send({ t: 'intent', clientSeq: 0, action: { type: 'draw' } });
  },

  pass() {
    get().send({ t: 'intent', clientSeq: 0, action: { type: 'pass' } });
  },

  callLast() {
    get().send({ t: 'intent', clientSeq: 0, action: { type: 'callLast' } });
  },

  catchLast(targetId) {
    get().send({ t: 'intent', clientSeq: 0, action: { type: 'catchLast', targetId } });
  },

  ready(ready) {
    get().send({ t: 'ready', ready });
  },

  startGame() {
    get().send({ t: 'startGame' });
  },

  addBot(level) {
    get().send({ t: 'addBot', level });
  },

  emote(emoteId) {
    get().send({ t: 'emote', emoteId });
  },

  leave() {
    get().send({ t: 'leave' });
    get().detach();
  },
}));

/** Server-time-aware "now" for turn timers (spec §11 clock skew). */
export function serverNow(state: GameStoreState): number {
  return Date.now() + state.clockOffsetMs;
}

/** Dismiss a reject toast / clear an error. */
export function clearTransient(): void {
  useGameStore.setState({ lastReject: null, error: null });
}
