/**
 * Host package types: the room controller's injected dependencies and
 * outward-facing callbacks. Everything here is runtime-agnostic — the same
 * code runs on Node (online server), on a host phone (Nearby), and in-app
 * (vs bots). No node:crypto import: the server injects crypto-backed RNG.
 */

import type { Rng, Variant } from '@onecard/engine';
import type { Profile, RejectReason, RuleConfig, ServerMessage } from '@onecard/protocol';

/** Opaque timer handle (whatever the clock's `setTimeout` returns). */
export type HostTimer = ReturnType<typeof setTimeout>;

/** Injectable clock so tests can use fake timers (spec §7 backend tests). */
export interface HostClock {
  now(): number;
  setTimeout(fn: () => void, ms: number): HostTimer;
  clearTimeout(handle: HostTimer): void;
}

export const systemClock: HostClock = {
  now: () => Date.now(),
  setTimeout: (fn, ms) => setTimeout(fn, ms),
  clearTimeout: (handle) => clearTimeout(handle),
};

export interface HostDeps {
  clock: HostClock;
  /** RNG for shuffles and first seat (the server injects a crypto RNG). */
  rng: Rng;
  /** Seat token generator (the server injects a crypto-backed one). */
  randomToken(): string;
}

/**
 * Default deps. Tokens are 128-bit random hex — fine for a phone host;
 * the online server overrides both rng and randomToken with `node:crypto`.
 */
export function defaultHostDeps(): HostDeps {
  const hex = (n: number): string => {
    let out = '';
    for (let i = 0; i < n; i++) out += Math.floor(Math.random() * 16).toString(16);
    return out;
  };
  return {
    clock: systemClock,
    rng: Math.random,
    randomToken: () => hex(32),
  };
}

/** Result of joining a room. */
export type JoinResult =
  | { ok: true; playerId: string; seatToken: string; resumed: boolean }
  | { ok: false; reason: RejectReason };

export interface RoomOptions {
  code: string;
  variant: Variant;
  rules: RuleConfig;
  maxPlayers: number;
  isPrivate: boolean;
  hostPlayerId: string;
  /** Display profile for the host seat. */
  hostProfile: Profile;
  /** Disconnect grace before a bot takes over the seat (default 20s, §4.3). */
  disconnectTimeoutMs?: number;
  /** "One Card!" catch window (default 3s, §5.5). */
  catchWindowMs?: number;
  /** Bot thinking delay in ms (default random 700–1600, §5.6). */
  botDelay?: () => number;
  /** Minimum interval between emotes per player (default 1500ms). */
  emoteIntervalMs?: number;
}

/** How the room talks to the outside world (per-seat sends: views differ). */
export interface RoomSink {
  send(playerId: string, msg: ServerMessage): void;
  /** The game ended (server persists GameResult + grants XP). */
  onGameFinished?(summary: GameSummary): void;
  /** The room became empty / was closed and can be deleted. */
  onRoomClosed(code: string): void;
}

export interface GameSummaryPlayer {
  playerId: string;
  isBot: boolean;
  connected: boolean;
  /** Left intentionally (XP forfeited); false when merely disconnected. */
  left: boolean;
  won: boolean;
  finalHandCount: number;
}

export interface GameSummary {
  code: string;
  variant: Variant;
  rulesPresetId: string;
  startedAt: number;
  endedAt: number;
  actionsApplied: number;
  winners: string[];
  players: GameSummaryPlayer[];
}
